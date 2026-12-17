"""Sales strategy synthesis: Gemini when configured, deterministic composition otherwise."""
from __future__ import annotations

from typing import Optional

from sqlalchemy.orm import Session

from ..models import Claim, Company, DecisionMaker, EmailDraft, Match, ResearchRun, Strategy
from .gemini import ProviderError, build_client

SERVICE_ORDER = ("high", "medium", "low")


def build_context(
    db: Session,
    run: ResearchRun,
    company: Company,
    claims: list[Claim],
    matches: list[Match],
    decision_makers: list[DecisionMaker],
) -> dict:
    def claim_payload(claim: Claim) -> dict:
        return {
            "statement": claim.statement,
            "category": claim.category,
            "type": claim.claim_type,
            "confidence": claim.confidence,
            "source_url": claim.source_url,
            "validation_status": claim.validation_status,
        }

    return {
        "company": {
            "name": company.name,
            "canonical_name": company.canonical_name or company.name,
            "country": company.country,
            "website": company.website,
            "industry": company.industry,
            "identity_status": company.identity_status,
            "summary": (run.profile or {}).get("summary", ""),
        },
        "claims": [claim_payload(c) for c in claims[:80]],
        "matches": [
            {
                "service": match.service,
                "score": match.score,
                "priority": match.priority,
                "department": match.department,
                "rationale": match.rationale,
                "breakdown": match.breakdown,
                "evidence": match.evidence,
                "kb_refs": match.kb_refs,
                "risks": match.risks,
                "missing_info": match.missing_info,
            }
            for match in matches[:8]
        ],
        "decision_makers": [
            {
                "role_title": dm.role_title,
                "department": dm.department,
                "seniority": dm.seniority,
                "verification_status": dm.verification_status,
                "profile_url": dm.profile_url,
            }
            for dm in decision_makers[:15]
        ],
        "sources": sorted({c.source_url for c in claims if c.source_url})[:40],
    }


def _template_strategy(context: dict) -> dict:
    company = context["company"]
    matches = sorted(context["matches"], key=lambda m: m.get("score") or 0, reverse=True)
    top = matches[:3]
    evidence_claims = [c for c in context["claims"] if c.get("validation_status") in {"validated", "simulated"}][:6]
    services = [m["service"] for m in top]
    departments = sorted({m.get("department") for m in top if m.get("department")})
    opportunities = [
        {
            "title": f"{m['service']} - opportunity score {m['score']}",
            "detail": m.get("rationale", ""),
            "department": m.get("department", ""),
            "priority": m.get("priority", "medium"),
        }
        for m in top
    ]
    conversation_starters = []
    for claim in evidence_claims[:3]:
        conversation_starters.append(f"Reference the public signal: {claim['statement']} (source: {claim['source_url']})")
    if not conversation_starters:
        conversation_starters.append("Ask how the team currently tracks operational performance and what is still manual.")
    drafts = []
    if services:
        drafts.append({
            "to_role": (top[0].get("department") or "operations").replace("_", " ").title() + " leadership",
            "subject": f"{company['name']}: improving {services[0]} outcomes",
            "body": (
                f"Hello,\n\nI am reaching out from ElectroPi. While reviewing public information about "
                f"{company['name']}, we noticed signals that usually point to measurable improvement potential in "
                f"{services[0]}.\n\nWe work with industrial teams on exactly that, and we would value a short "
                f"conversation to check whether it is relevant for you.\n\nWould a 20 minute call next week be useful?\n\n"
                f"Best regards,\nElectroPi"
            ),
            "language": "en",
        })
    return {
        "executive_overview": (company.get("summary") or f"{company['name']} research summary.")[:1200],
        "why_prospect": [c["statement"] for c in evidence_claims[:4]] or [
            "Not enough verified public evidence was collected to justify a strong prospect statement."
        ],
        "opportunities": opportunities,
        "recommended_services": services,
        "target_departments": departments or ["operations"],
        "conversation_starters": conversation_starters,
        "email_drafts": drafts,
        "meeting_prep": [
            "Confirm the company identity and site list with the contact.",
            "Validate which systems are already in place before proposing scope.",
        ],
        "objections": [
            {"objection": "We already have a system for this.",
             "response": "Ask which workflows are still manual and how reporting is produced today."},
            {"objection": "No budget this year.",
             "response": "Propose a small scoped assessment that fits the current budget cycle."},
        ],
        "follow_up": [
            "Send one relevant case study that matches the top opportunity.",
            "Agree a technical call with the department owner.",
        ],
        "next_actions": [
            "Validate decision-maker roles with the discovery call.",
            "Prepare a scoped pilot proposal for the top opportunity.",
        ],
        "confidence": {
            "level": "medium" if evidence_claims else "low",
            "notes": "Composed deterministically from stored evidence; no generative model was used.",
        },
        "generated_by": "template",
    }


def generate_strategy(
    db: Session,
    *,
    run: ResearchRun,
    company: Company,
    claims: list[Claim],
    matches: list[Match],
    decision_makers: list[DecisionMaker],
    client=None,
) -> tuple[Strategy, Optional[str]]:
    client = client or build_client(db)
    context = build_context(db, run, company, claims, matches, decision_makers)
    warning = None
    if getattr(client, "simulated", True):
        payload = _template_strategy(context)
        generated_by = "template"
        model = ""
    else:
        try:
            payload = client.strategist(context)
            generated_by = "gemini"
            model = getattr(client, "model", "")
            if payload.get("simulated"):
                generated_by = "simulated"
        except ProviderError as exc:
            payload = _template_strategy(context)
            generated_by = "template"
            model = ""
            warning = f"Gemini strategy generation failed ({exc.code}); deterministic fallback used."
    drafts = payload.pop("email_drafts", []) or []
    payload.pop("_usage", None)
    strategy = Strategy(
        run_id=run.id,
        company_id=company.id,
        content=payload,
        generated_by=generated_by,
        model=model,
    )
    db.add(strategy)
    db.flush()
    for draft in drafts:
        if not isinstance(draft, dict) or not draft.get("body"):
            continue
        # One draft per language, kept as separate rows so each can be reviewed and approved on its
        # own: the Arabic body is written as Arabic, never the English body relabelled.
        db.add(EmailDraft(
            run_id=run.id,
            strategy_id=strategy.id,
            to_role=str(draft.get("to_role") or ""),
            subject=str(draft.get("subject") or ""),
            body=str(draft.get("body") or ""),
            language="en",
            status="draft",
        ))
        if str(draft.get("body_ar") or "").strip():
            db.add(EmailDraft(
                run_id=run.id,
                strategy_id=strategy.id,
                to_role=str(draft.get("to_role") or ""),
                subject=str(draft.get("subject_ar") or ""),
                body=str(draft.get("body_ar") or ""),
                language="ar",
                status="draft",
            ))
    db.commit()
    db.refresh(strategy)
    return strategy, warning
