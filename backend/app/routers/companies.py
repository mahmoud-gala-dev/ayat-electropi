"""Company profiles, history and comparison."""
from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy.orm import Session

from ..audit import log
from ..db import get_db
from ..models import Claim, Company, Contact, DecisionMaker, Match, ResearchRun, User
from ..security import get_current_user, require_admin
from ..serializers import claim as serialize_claim
from ..serializers import company as serialize_company
from ..serializers import run as serialize_run
from ..services.taxonomy import CATEGORY_LABELS

router = APIRouter(prefix="/api/companies", tags=["companies"])


def _latest_run(db: Session, company_id: str):
    return (
        db.query(ResearchRun)
        .filter(ResearchRun.company_id == company_id)
        .order_by(ResearchRun.created_at.desc())
        .first()
    )


@router.get("")
def list_companies(
    q: str = Query(default="", max_length=200),
    industry: str = Query(default="", max_length=200),
    limit: int = Query(default=50, ge=1, le=200),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(Company)
    if q:
        query = query.filter(Company.name.ilike(f"%{q.lower()}%"))
    if industry:
        query = query.filter(Company.industry == industry)
    rows = query.order_by(Company.created_at.desc()).limit(limit).all()
    result = []
    for company in rows:
        latest = _latest_run(db, company.id)
        payload = serialize_company(company)
        payload["latest_run"] = serialize_run(latest, include_profile=False) if latest else None
        payload["run_count"] = db.query(ResearchRun).filter(ResearchRun.company_id == company.id).count()
        result.append(payload)
    return {"companies": result}


@router.get("/{company_id}")
def get_company(company_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=404, detail="Company not found")
    runs = (
        db.query(ResearchRun)
        .filter(ResearchRun.company_id == company.id)
        .order_by(ResearchRun.created_at.desc())
        .all()
    )
    payload = serialize_company(company)
    payload["runs"] = [serialize_run(r, include_profile=False) for r in runs]
    payload["latest_run"] = serialize_run(runs[0], include_profile=True) if runs else None
    payload["match_count"] = db.query(Match).filter(Match.company_id == company.id).count()
    payload["contact_count"] = (
        db.query(Contact).filter(Contact.run_id.in_([r.id for r in runs]), Contact.deleted_at.is_(None)).count()
        if runs else 0
    )
    return payload


@router.get("/{company_id}/profile")
def get_profile(company_id: str, run_id: str = "", user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=404, detail="Company not found")
    run = db.get(ResearchRun, run_id) if run_id else _latest_run(db, company.id)
    if run is None:
        return {"company": serialize_company(company), "run": None, "categories": []}
    claims = db.query(Claim).filter(Claim.run_id == run.id).all()
    categories = []
    for key, label in CATEGORY_LABELS.items():
        items = [serialize_claim(c) for c in claims if c.category == key]
        categories.append({"category": key, "label": label, "claims": items})
    return {
        "company": serialize_company(company),
        "run": serialize_run(run, include_profile=True),
        "categories": categories,
    }


@router.delete("/{company_id}")
def delete_company(company_id: str, request: Request, admin: User = Depends(require_admin),
                   db: Session = Depends(get_db)):
    company = db.get(Company, company_id)
    if company is None:
        raise HTTPException(status_code=404, detail="Company not found")
    run_ids = [r.id for r in db.query(ResearchRun).filter(ResearchRun.company_id == company.id).all()]
    for model in (Claim, Match, DecisionMaker, Contact):
        db.query(model).filter(model.run_id.in_(run_ids)).delete(synchronize_session=False) if run_ids else None
    db.query(ResearchRun).filter(ResearchRun.company_id == company.id).delete(synchronize_session=False)
    db.delete(company)
    db.commit()
    log(db, "company.deleted", user=admin, request=request, entity_type="company", entity_id=company_id,
        meta={"runs": len(run_ids)})
    return {"ok": True}


@router.post("/compare")
def compare(payload: dict, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ids = payload.get("company_ids") or []
    if not isinstance(ids, list) or len(ids) < 2:
        raise HTTPException(status_code=422, detail="Select at least two companies to compare")
    rows = []
    for company_id in ids[:5]:
        company = db.get(Company, company_id)
        if company is None:
            continue
        latest = _latest_run(db, company.id)
        matches = db.query(Match).filter(Match.run_id == latest.id).order_by(Match.score.desc()).all() if latest else []
        makers = db.query(DecisionMaker).filter(DecisionMaker.run_id == latest.id).count() if latest else 0
        contacts = db.query(Contact).filter(
            Contact.run_id == latest.id, Contact.deleted_at.is_(None)
        ).count() if latest else 0
        claims = db.query(Claim).filter(Claim.run_id == latest.id).count() if latest else 0
        rows.append({
            "company": serialize_company(company),
            "run": serialize_run(latest, include_profile=False) if latest else None,
            "score": latest.score if latest else None,
            "claims": claims,
            "decision_makers": makers,
            "contacts": contacts,
            "top_service": matches[0].service if matches else "",
            "top_score": matches[0].score if matches else None,
            "opportunities": [{"service": m.service, "score": m.score, "priority": m.priority} for m in matches[:5]],
        })
    if len(rows) < 2:
        raise HTTPException(status_code=404, detail="Not enough companies found for the comparison")
    best = max((r["score"] or 0) for r in rows)
    for row in rows:
        row["is_best"] = (row["score"] or 0) == best
    return {"comparison": rows}
