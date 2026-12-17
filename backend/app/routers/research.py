"""Research runs: creation, progress, cancellation, retry, claims and sources."""
from __future__ import annotations

import json
import time

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from ..audit import log
from ..db import SessionLocal, get_db
from ..models import Claim, Company, ResearchRun, ResearchStage, Source, User
from ..pipeline import ResearchPipeline
from ..schemas import ResearchCreate, RetryRequest
from ..security import get_current_user, require_writer, require_write_access
from ..serializers import claim as serialize_claim
from ..serializers import run as serialize_run
from ..serializers import source as serialize_source
from ..services.sources import domain_of
from ..services.taxonomy import STAGES
from ..pipeline import finalize_run, mark_abandoned
from ..worker import enqueue

router = APIRouter(prefix="/api/research", tags=["research"])


def _create_stage_rows(db: Session, run: ResearchRun) -> None:
    for position, name in enumerate(STAGES):
        db.add(ResearchStage(run_id=run.id, name=name, position=position, status="pending"))


@router.post("", status_code=201)
def create_research(payload: ResearchCreate, request: Request, user: User = Depends(require_write_access),
                    db: Session = Depends(get_db)):
    website = payload.website.strip()
    domain = domain_of(website) if website else ""
    company = db.query(Company).filter(Company.domain == domain).first() if domain else None
    if company is None:
        company = Company(
            name=payload.company_name.strip(),
            canonical_name=payload.company_name.strip(),
            country=payload.country.strip(),
            website=website,
            domain=domain,
            created_by=user.id,
        )
        db.add(company)
        db.flush()
    run = ResearchRun(company_id=company.id, depth=payload.depth, status="queued", created_by=user.id)
    db.add(run)
    db.flush()
    _create_stage_rows(db, run)
    db.commit()
    db.refresh(run)
    log(db, "research.created", user=user, request=request, entity_type="research_run", entity_id=run.id,
        meta={"company": company.name, "depth": run.depth})
    mode = enqueue(run.id)
    return {"run": serialize_run(run, company_row=company), "queue": mode}


@router.get("/runs")
def list_runs(
    q: str = Query(default="", max_length=200),
    status_filter: str = Query(default="", alias="status"),
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(ResearchRun, Company).join(Company, Company.id == ResearchRun.company_id)
    if status_filter:
        query = query.filter(ResearchRun.status == status_filter)
    if q:
        query = query.filter(Company.name.ilike(f"%{q.lower()}%"))
    rows = query.order_by(ResearchRun.created_at.desc()).limit(limit).all()
    for run, _company in rows:
        # A run whose worker died must not keep saying "running" in the list while its own page says
        # something else.
        if run.status in {"running", "queued"}:
            try:
                mark_abandoned(db, run)
            except Exception:  # noqa: BLE001 - a read must never fail because of the guard
                db.rollback()
    return {"runs": [serialize_run(run, company_row=company, include_profile=False) for run, company in rows]}


@router.get("/runs/{run_id}")
def get_run(run_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    run = db.get(ResearchRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Research run not found")
    if run.status in {"running", "queued"}:
        try:
            if not finalize_run(db, run):
                mark_abandoned(db, run)
        except Exception:  # noqa: BLE001 - a read must never fail because of the guard
            db.rollback()
    company = db.get(Company, run.company_id)
    stages = db.query(ResearchStage).filter(ResearchStage.run_id == run.id).order_by(ResearchStage.position).all()
    payload = serialize_run(run, company_row=company, stages=stages)
    payload["counts"] = {
        "claims": db.query(Claim).filter(Claim.run_id == run.id).count(),
        "sources": db.query(Source).filter(Source.run_id == run.id).count(),
    }
    return payload


@router.post("/runs/{run_id}/cancel")
def cancel_run(run_id: str, request: Request, user: User = Depends(require_write_access), db: Session = Depends(get_db)):
    run = db.get(ResearchRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Research run not found")
    if run.status in {"completed", "completed_with_warnings", "failed", "canceled"}:
        raise HTTPException(status_code=409, detail=f"Run already finished with status {run.status}")
    run.cancel_requested = True
    db.commit()
    log(db, "research.cancel_requested", user=user, request=request, entity_type="research_run", entity_id=run.id)
    return {"ok": True, "status": run.status}


@router.post("/runs/{run_id}/retry")
def retry_run(run_id: str, payload: RetryRequest, request: Request, user: User = Depends(require_write_access),
              db: Session = Depends(get_db)):
    run = db.get(ResearchRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Research run not found")
    if payload.stage and payload.stage not in STAGES:
        raise HTTPException(status_code=422, detail=f"Unknown stage. Valid stages: {', '.join(STAGES)}")
    run.cancel_requested = False
    run.error = ""
    run.status = "queued"
    db.commit()
    log(db, "research.retry", user=user, request=request, entity_type="research_run", entity_id=run.id,
        meta={"stage": payload.stage or "full"})
    if payload.stage:
        _run_from_stage(run.id, payload.stage)
    else:
        enqueue(run.id)
    return {"ok": True, "from_stage": payload.stage or STAGES[0]}


def _run_from_stage(run_id: str, from_stage: str) -> None:
    from ..worker import worker

    def _task():
        db = SessionLocal()
        try:
            ResearchPipeline(db, run_id, from_stage=from_stage).execute()
        finally:
            db.close()

    worker._executor.submit(_task)


@router.get("/runs/{run_id}/claims")
def list_claims(run_id: str, category: str = "", user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    query = db.query(Claim).filter(Claim.run_id == run_id)
    if category:
        query = query.filter(Claim.category == category)
    rows = query.order_by(Claim.category, Claim.confidence.desc()).all()
    return {"claims": [serialize_claim(c) for c in rows]}


@router.get("/runs/{run_id}/sources")
def list_sources(run_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.query(Source).filter(Source.run_id == run_id).all()
    return {"sources": [serialize_source(s) for s in rows]}


@router.get("/runs/{run_id}/events")
def stream_events(run_id: str, user: User = Depends(get_current_user)):
    """Server-sent progress stream for the research progress screen."""

    def generator():
        db = SessionLocal()
        try:
            last = ""
            deadline = time.time() + 900
            while time.time() < deadline:
                run = db.get(ResearchRun, run_id)
                if run is None:
                    yield 'event: error\ndata: {"detail":"run not found"}\n\n'
                    return
                db.refresh(run)
                stages = (
                    db.query(ResearchStage)
                    .filter(ResearchStage.run_id == run.id)
                    .order_by(ResearchStage.position)
                    .all()
                )
                payload = {
                    "status": run.status,
                    "progress": run.progress,
                    "current_stage": run.current_stage,
                    "error": run.error,
                    "simulated": run.simulated,
                    "stages": [
                        {"name": s.name, "status": s.status, "detail": s.detail, "items": s.items}
                        for s in stages
                    ],
                }
                encoded = json.dumps(payload)
                if encoded != last:
                    yield f"event: progress\ndata: {encoded}\n\n"
                    last = encoded
                if run.status in {"completed", "completed_with_warnings", "failed", "canceled", "blocked"}:
                    yield f"event: done\ndata: {json.dumps({'status': run.status})}\n\n"
                    return
                time.sleep(1.0)
        finally:
            db.close()

    return StreamingResponse(generator(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-cache", "X-Accel-Buffering": "no"})
