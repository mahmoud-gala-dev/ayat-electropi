"""Matching, decision makers, contact intelligence, enrichment approval and strategy."""
from __future__ import annotations

import datetime as dt
import hashlib

from fastapi import APIRouter, Depends, HTTPException, Request
from sqlalchemy.orm import Session

from ..audit import log
from ..db import get_db
from ..models import (
    Claim,
    Company,
    Contact,
    DecisionMaker,
    EmailDraft,
    EnrichmentRequest,
    Match,
    ResearchRun,
    Strategy,
    UsageEvent,
    User,
)
from ..schemas import EnrichmentCreate
from ..security import get_current_user, require_writer, require_write_access
from ..serializers import (
    contact as serialize_contact,
    decision_maker as serialize_decision_maker,
    email_draft as serialize_email_draft,
    enrichment as serialize_enrichment,
    match as serialize_match,
    strategy as serialize_strategy,
)
from ..services import matching as matching_service
from ..services import strategist as strategist_service
from ..services.gemini import build_client
from ..services.signalhire import SignalHireError, build_client as build_signalhire
from ..services.settings_service import get_int

router = APIRouter(prefix="/api", tags=["insights"])


def _run_or_404(db: Session, run_id: str) -> ResearchRun:
    run = db.get(ResearchRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Research run not found")
    return run


@router.get("/matching/criteria")
def criteria(user: User = Depends(get_current_user)):
    return {"weights": matching_service.WEIGHTS, "criteria": matching_service.CRITERIA}


@router.get("/runs/{run_id}/matches")
def list_matches(run_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _run_or_404(db, run_id)
    rows = db.query(Match).filter(Match.run_id == run_id).order_by(Match.score.desc()).all()
    return {"matches": [serialize_match(m) for m in rows], "weights": matching_service.WEIGHTS}


@router.post("/runs/{run_id}/matching/rerun")
def rerun_matching(run_id: str, request: Request, user: User = Depends(require_write_access),
                   db: Session = Depends(get_db)):
    run = _run_or_404(db, run_id)
    company = db.get(Company, run.company_id)
    claims = db.query(Claim).filter(Claim.run_id == run.id).all()
    db.query(Match).filter(Match.run_id == run.id).delete(synchronize_session=False)
    db.commit()
    matches = matching_service.build_matches(
        db, run_id=run.id, company_id=run.company_id, company_industry=company.industry or "", claims=claims
    )
    if matches:
        run.score = round(sum(m.score for m in matches) / len(matches), 1)
        db.commit()
    log(db, "matching.rerun", user=user, request=request, entity_type="research_run", entity_id=run.id,
        meta={"matches": len(matches)})
    return {"matches": [serialize_match(m) for m in matches]}


@router.get("/runs/{run_id}/decision-makers")
def list_decision_makers(run_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _run_or_404(db, run_id)
    makers = (
        db.query(DecisionMaker)
        .filter(DecisionMaker.run_id == run_id)
        .order_by(DecisionMaker.relevance_score.desc())
        .all()
    )
    contacts = db.query(Contact).filter(Contact.run_id == run_id, Contact.deleted_at.is_(None)).all()
    by_maker: dict[str, list[Contact]] = {}
    for contact in contacts:
        by_maker.setdefault(contact.decision_maker_id, []).append(contact)
    return {
        "decision_makers": [serialize_decision_maker(m, contacts=by_maker.get(m.id, [])) for m in makers],
        "contact_policy": {
            "requires_approval": True,
            "note": "Contact details are only requested after explicit approval and never mass-collected.",
        },
    }


@router.get("/runs/{run_id}/contacts")
def list_contacts(run_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _run_or_404(db, run_id)
    rows = db.query(Contact).filter(Contact.run_id == run_id, Contact.deleted_at.is_(None)).all()
    return {"contacts": [serialize_contact(c) for c in rows]}


@router.post("/runs/{run_id}/enrichment", status_code=201)
def request_enrichment(run_id: str, payload: EnrichmentCreate, request: Request,
                       user: User = Depends(require_write_access), db: Session = Depends(get_db)):
    run = _run_or_404(db, run_id)
    maker_ids = payload.decision_maker_ids
    if not maker_ids:
        maker_ids = [
            m.id for m in db.query(DecisionMaker)
            .filter(DecisionMaker.run_id == run.id)
            .order_by(DecisionMaker.relevance_score.desc())
            .limit(5)
            .all()
        ]
    if not maker_ids:
        raise HTTPException(status_code=422, detail="No decision makers selected for enrichment")
    client = build_signalhire(db)
    estimate = len(maker_ids)
    enrichment = EnrichmentRequest(
        run_id=run.id,
        decision_maker_ids=maker_ids,
        provider="signalhire",
        status="pending_approval",
        estimated_credits=estimate,
        requested_by=user.id,
        response_meta={"simulated": bool(getattr(client, "simulated", False))},
    )
    db.add(enrichment)
    db.commit()
    db.refresh(enrichment)
    log(db, "enrichment.requested", user=user, request=request, entity_type="enrichment", entity_id=enrichment.id,
        meta={"items": len(maker_ids), "estimated_credits": estimate})
    return serialize_enrichment(enrichment)


@router.get("/enrichment")
def list_enrichment(run_id: str = "", user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(EnrichmentRequest)
    if run_id:
        query = query.filter(EnrichmentRequest.run_id == run_id)
    rows = query.order_by(EnrichmentRequest.created_at.desc()).limit(50).all()
    return {"requests": [serialize_enrichment(r) for r in rows]}


@router.post("/enrichment/{enrichment_id}/approve")
def approve_enrichment(enrichment_id: str, request: Request, user: User = Depends(require_write_access),
                       db: Session = Depends(get_db)):
    enrichment = db.get(EnrichmentRequest, enrichment_id)
    if enrichment is None:
        raise HTTPException(status_code=404, detail="Enrichment request not found")
    if enrichment.status != "pending_approval":
        raise HTTPException(status_code=409, detail=f"Request already {enrichment.status}")
    enrichment.status = "approved"
    enrichment.approved_by = user.id
    enrichment.approved_at = dt.datetime.now(dt.timezone.utc)
    db.commit()
    log(db, "enrichment.approved", user=user, request=request, entity_type="enrichment", entity_id=enrichment.id)

    client = build_signalhire(db)
    makers = [
        db.get(DecisionMaker, maker_id) for maker_id in (enrichment.decision_maker_ids or [])
    ]
    makers = [m for m in makers if m is not None]
    identifiers = [m.profile_url or m.company_page_url for m in makers if (m.profile_url or m.company_page_url)]
    if not identifiers:
        identifiers = [m.id for m in makers]

    try:
        result = client.enrich(identifiers)
    except SignalHireError as exc:
        enrichment.status = "blocked" if exc.code == "signalhire_not_configured" else "failed"
        enrichment.error = str(exc)
        db.commit()
        log(db, "enrichment.failed", user=user, request=request, entity_type="enrichment",
            entity_id=enrichment.id, status="failed", meta={"code": exc.code})
        return serialize_enrichment(enrichment)

    retention_days = get_int(db, "contact_retention_days", 365)
    retention_until = dt.datetime.now(dt.timezone.utc) + dt.timedelta(days=retention_days)
    created = 0
    for index, candidate in enumerate(result.get("candidates") or []):
        maker = makers[index] if index < len(makers) else (makers[0] if makers else None)
        if maker is None:
            continue
        for email in candidate.get("emails") or []:
            value = (email.get("email") if isinstance(email, dict) else str(email)) or ""
            created += _store_contact(db, enrichment.run_id, maker, "email", value,
                                     "simulated" if candidate.get("simulated") else (email.get("status") or "unverified")
                                     if isinstance(email, dict) else "unverified", retention_until)
        for phone in candidate.get("phones") or []:
            value = (phone.get("phone") if isinstance(phone, dict) else str(phone)) or ""
            created += _store_contact(db, enrichment.run_id, maker, "phone", value,
                                     "simulated" if candidate.get("simulated") else "unverified", retention_until)
    db.flush()
    db.query(Contact).filter(Contact.run_id == enrichment.run_id, Contact.retention_until.is_(None)).update(
        {Contact.retention_until: retention_until}, synchronize_session=False,
    )
    enrichment.status = "completed"
    enrichment.credits_spent = 0 if result.get("simulated") else len(identifiers)
    enrichment.response_meta = {
        "simulated": bool(result.get("simulated")),
        "candidates": len(result.get("candidates") or []),
        "contacts_created": created,
        "credits_left": result.get("credits_left"),
    }
    db.add(UsageEvent(
        provider="signalhire",
        operation="enrichment",
        credits=enrichment.credits_spent or 0,
        run_id=enrichment.run_id,
        user_id=user.id,
        simulated=bool(result.get("simulated")),
        meta={"items": len(identifiers), "contacts": created},
    ))
    db.commit()
    log(db, "enrichment.completed", user=user, request=request, entity_type="enrichment", entity_id=enrichment.id,
        meta={"contacts": created, "simulated": bool(result.get("simulated"))})
    return serialize_enrichment(enrichment)


def _store_contact(db: Session, run_id: str, maker: DecisionMaker, kind: str, value: str, status: str,
                   retention_until: dt.datetime | None = None) -> int:
    value = (value or "").strip()
    if not value:
        return 0
    key = hashlib.sha256(f"{kind}:{value.lower()}".encode("utf-8")).hexdigest()[:40]
    if db.query(Contact).filter(Contact.dedupe_key == key, Contact.run_id == run_id).first():
        return 0
    db.add(Contact(
        run_id=run_id,
        decision_maker_id=maker.id,
        kind=kind,
        value=value,
        dedupe_key=key,
        provider="signalhire",
        verification_status=status,
        source_url=maker.profile_url or maker.company_page_url,
        retention_until=retention_until,
    ))
    return 1


@router.post("/enrichment/{enrichment_id}/reject")
def reject_enrichment(enrichment_id: str, request: Request, user: User = Depends(require_write_access),
                      db: Session = Depends(get_db)):
    enrichment = db.get(EnrichmentRequest, enrichment_id)
    if enrichment is None:
        raise HTTPException(status_code=404, detail="Enrichment request not found")
    if enrichment.status != "pending_approval":
        raise HTTPException(status_code=409, detail=f"Request already {enrichment.status}")
    enrichment.status = "rejected"
    db.commit()
    log(db, "enrichment.rejected", user=user, request=request, entity_type="enrichment", entity_id=enrichment.id)
    return serialize_enrichment(enrichment)


@router.delete("/contacts/{contact_id}")
def delete_contact(contact_id: str, request: Request, user: User = Depends(require_write_access),
                   db: Session = Depends(get_db)):
    contact = db.get(Contact, contact_id)
    if contact is None:
        raise HTTPException(status_code=404, detail="Contact not found")
    contact.value = "[deleted]"
    contact.deleted_at = dt.datetime.now(dt.timezone.utc)
    db.commit()
    log(db, "contact.deleted", user=user, request=request, entity_type="contact", entity_id=contact.id)
    return {"ok": True}


@router.post("/contacts/{contact_id}/opt-out")
def opt_out_contact(contact_id: str, request: Request, user: User = Depends(require_write_access),
                    db: Session = Depends(get_db)):
    contact = db.get(Contact, contact_id)
    if contact is None:
        raise HTTPException(status_code=404, detail="Contact not found")
    contact.opted_out = True
    db.commit()
    log(db, "contact.opted_out", user=user, request=request, entity_type="contact", entity_id=contact.id)
    return serialize_contact(contact)


@router.get("/runs/{run_id}/strategy")
def get_strategy(run_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    _run_or_404(db, run_id)
    strategy = (
        db.query(Strategy).filter(Strategy.run_id == run_id).order_by(Strategy.created_at.desc()).first()
    )
    if strategy is None:
        return {"strategy": None}
    drafts = db.query(EmailDraft).filter(EmailDraft.run_id == run_id).all()
    return {"strategy": serialize_strategy(strategy, drafts=drafts)}


@router.post("/runs/{run_id}/strategy/generate")
def generate_strategy(run_id: str, request: Request, user: User = Depends(require_write_access),
                      db: Session = Depends(get_db)):
    run = _run_or_404(db, run_id)
    company = db.get(Company, run.company_id)
    claims = db.query(Claim).filter(Claim.run_id == run.id).all()
    matches = db.query(Match).filter(Match.run_id == run.id).order_by(Match.score.desc()).all()
    makers = db.query(DecisionMaker).filter(DecisionMaker.run_id == run.id).all()
    existing = db.query(Strategy).filter(Strategy.run_id == run.id).first()
    if existing:
        db.query(EmailDraft).filter(EmailDraft.run_id == run.id).delete(synchronize_session=False)
        db.delete(existing)
        db.commit()
    strategy, warning = strategist_service.generate_strategy(
        db, run=run, company=company, claims=claims, matches=matches, decision_makers=makers
    )
    drafts = db.query(EmailDraft).filter(EmailDraft.run_id == run.id).all()
    log(db, "strategy.generated", user=user, request=request, entity_type="strategy", entity_id=strategy.id,
        meta={"generated_by": strategy.generated_by, "warning": warning or ""})
    return {"strategy": serialize_strategy(strategy, drafts=drafts), "warning": warning}


@router.post("/email-drafts/{draft_id}/approve")
def approve_email_draft(draft_id: str, request: Request, user: User = Depends(require_write_access),
                        db: Session = Depends(get_db)):
    draft = db.get(EmailDraft, draft_id)
    if draft is None:
        raise HTTPException(status_code=404, detail="Email draft not found")
    draft.status = "approved"
    draft.approved_by = user.id
    draft.approved_at = dt.datetime.now(dt.timezone.utc)
    db.commit()
    log(db, "email_draft.approved", user=user, request=request, entity_type="email_draft", entity_id=draft.id,
        meta={"note": "approval recorded; no message was sent by the application"})
    return serialize_email_draft(draft)


@router.post("/email-drafts/{draft_id}/reject")
def reject_email_draft(draft_id: str, request: Request, user: User = Depends(require_write_access),
                       db: Session = Depends(get_db)):
    draft = db.get(EmailDraft, draft_id)
    if draft is None:
        raise HTTPException(status_code=404, detail="Email draft not found")
    draft.status = "rejected"
    db.commit()
    log(db, "email_draft.rejected", user=user, request=request, entity_type="email_draft", entity_id=draft.id)
    return serialize_email_draft(draft)
