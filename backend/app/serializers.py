"""API serialisation helpers (plain dicts, JSON safe)."""
from __future__ import annotations

import datetime as dt
from typing import Any, Iterable, Optional


def iso(value: Optional[dt.datetime]) -> Optional[str]:
    return value.isoformat() if value else None


def user(row) -> dict:
    return {
        "id": row.id,
        "email": row.email,
        "full_name": row.full_name,
        "role": row.role,
        "locale": row.locale,
        "theme": row.theme,
        "is_active": row.is_active,
        "last_login_at": iso(row.last_login_at),
    }


def company(row) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "canonical_name": row.canonical_name or row.name,
        "country": row.country,
        "website": row.website,
        "domain": row.domain,
        "industry": row.industry,
        "city": getattr(row, "city", "") or "",
        "identity_status": row.identity_status,
        "identity_notes": row.identity_notes,
        "created_at": iso(row.created_at),
        "updated_at": iso(row.updated_at),
    }


def run(row, *, company_row=None, stages: Optional[Iterable] = None, include_profile: bool = True) -> dict:
    payload = {
        "id": row.id,
        "company_id": row.company_id,
        "depth": row.depth,
        "status": row.status,
        "progress": row.progress,
        "current_stage": row.current_stage,
        "cancel_requested": row.cancel_requested,
        "simulated": row.simulated,
        "grounding_used": row.grounding_used,
        "search_provider": getattr(row, "search_provider", "") or "",
        "search_fallback": getattr(row, "search_fallback", "") or "",
        "model": row.model,
        "summary": row.summary,
        "score": row.score,
        "tokens_in": row.tokens_in or 0,
        "tokens_out": row.tokens_out or 0,
        "cost_usd": round(row.cost_usd or 0.0, 6),
        "error": row.error,
        "started_at": iso(row.started_at),
        "finished_at": iso(row.finished_at),
        "created_at": iso(row.created_at),
        "created_by": row.created_by,
    }
    if company_row is not None:
        payload["company"] = company(company_row)
    if include_profile:
        payload["profile"] = row.profile or {}
    if stages is not None:
        payload["stages"] = [stage(s) for s in stages]
    return payload


def stage(row) -> dict:
    return {
        "id": row.id,
        "name": row.name,
        "position": row.position,
        "status": row.status,
        "detail": row.detail,
        "detail_ar": getattr(row, "detail_ar", "") or "",
        "attempts": row.attempts,
        "items": row.items,
        "started_at": iso(row.started_at),
        "finished_at": iso(row.finished_at),
    }


def source(row) -> dict:
    return {
        "id": row.id,
        "url": row.url,
        "title": row.title,
        "domain": row.domain,
        "retrieved_at": iso(row.retrieved_at),
        "validation_status": row.validation_status,
        "grounded": row.grounded,
        "snippet": row.snippet,
    }


def claim(row) -> dict:
    return {
        "id": row.id,
        "category": row.category,
        "statement": row.statement,
        "statement_ar": getattr(row, "statement_ar", "") or "",
        "claim_type": row.claim_type,
        "confidence": row.confidence,
        "source_url": row.source_url,
        "source_id": row.source_id,
        "retrieved_at": iso(row.retrieved_at),
        "validation_status": row.validation_status,
    }


def match(row) -> dict:
    return {
        "id": row.id,
        "service": row.service,
        "document_id": row.document_id,
        "score": row.score,
        "breakdown": row.breakdown or {},
        "evidence": row.evidence or [],
        "kb_refs": row.kb_refs or [],
        "department": row.department,
        "priority": row.priority,
        "rationale": row.rationale,
        "rationale_ar": getattr(row, "rationale_ar", "") or "",
        "risks": row.risks or [],
        "missing_info": row.missing_info or [],
        "created_at": iso(row.created_at),
    }


def decision_maker(row, contacts: Optional[Iterable] = None) -> dict:
    payload = {
        "id": row.id,
        "full_name": row.full_name,
        "role_title": row.role_title,
        "role_title_ar": getattr(row, "role_title_ar", "") or "",
        "department": row.department,
        "seniority": row.seniority,
        "company_page_url": row.company_page_url,
        "profile_url": row.profile_url,
        "source": row.source,
        "verification_status": row.verification_status,
        "relevance_score": row.relevance_score,
        "relevance_notes": row.relevance_notes,
        "relevance_notes_ar": getattr(row, "relevance_notes_ar", "") or "",
        "created_at": iso(row.created_at),
    }
    if contacts is not None:
        payload["contacts"] = [contact(c) for c in contacts]
    return payload


def contact(row) -> dict:
    return {
        "id": row.id,
        "kind": row.kind,
        "value": row.value,
        "provider": row.provider,
        "verification_status": row.verification_status,
        "source_url": row.source_url,
        "retention_until": iso(row.retention_until),
        "opted_out": row.opted_out,
        "created_at": iso(row.created_at),
    }


def enrichment(row) -> dict:
    return {
        "id": row.id,
        "run_id": row.run_id,
        "decision_maker_ids": row.decision_maker_ids or [],
        "provider": row.provider,
        "status": row.status,
        "estimated_credits": row.estimated_credits,
        "credits_spent": row.credits_spent,
        "error": row.error,
        "requested_by": row.requested_by,
        "approved_by": row.approved_by,
        "approved_at": iso(row.approved_at),
        "created_at": iso(row.created_at),
        "response_meta": row.response_meta or {},
    }


def strategy(row, drafts: Optional[Iterable] = None) -> dict:
    payload = {
        "id": row.id,
        "run_id": row.run_id,
        "content": row.content or {},
        "generated_by": row.generated_by,
        "model": row.model,
        "created_at": iso(row.created_at),
    }
    if drafts is not None:
        payload["email_drafts"] = [email_draft(d) for d in drafts]
    return payload


def email_draft(row) -> dict:
    return {
        "id": row.id,
        "to_role": row.to_role,
        "subject": row.subject,
        "body": row.body,
        "language": row.language,
        "status": row.status,
        "approved_by": row.approved_by,
        "approved_at": iso(row.approved_at),
        "created_at": iso(row.created_at),
    }


def report(row) -> dict:
    return {
        "id": row.id,
        "run_id": row.run_id,
        "company_id": row.company_id,
        "format": row.format,
        "locale": row.locale,
        "filename": row.filename,
        "size_bytes": row.size_bytes,
        "created_at": iso(row.created_at),
        "download_url": f"/api/reports/{row.id}/download",
    }


def usage(row) -> dict:
    return {
        "id": row.id,
        "ts": iso(row.ts),
        "provider": row.provider,
        "operation": row.operation,
        "model": row.model,
        "tokens_in": row.tokens_in,
        "tokens_out": row.tokens_out,
        "credits": row.credits,
        "cost_usd": row.cost_usd,
        "run_id": row.run_id,
        "simulated": row.simulated,
        "meta": row.meta or {},
    }


def audit(row) -> dict:
    return {
        "id": row.id,
        "ts": iso(row.ts),
        "user_id": row.user_id,
        "user_email": row.user_email,
        "action": row.action,
        "entity_type": row.entity_type,
        "entity_id": row.entity_id,
        "ip": row.ip,
        "status": row.status,
        "meta": row.meta or {},
    }


def document(row, *, versions: Optional[Iterable] = None, has_text: Optional[bool] = None) -> dict:
    payload = {
        "id": row.id,
        "title": row.title,
        "category": row.category,
        "description": row.description,
        "tags": row.tags or [],
        "language": row.language,
        "source_type": row.source_type,
        "source_ref": row.source_ref,
        "current_version": row.current_version,
        "status": row.status,
        "chunk_count": row.chunk_count,
        "embedding_model": row.embedding_model,
        "created_at": iso(row.created_at),
        "updated_at": iso(row.updated_at),
    }
    if has_text is not None:
        # A document whose stored text is gone can never be re-indexed; say so on its own row
        # instead of leaving a ready-looking document that returns nothing.
        payload["has_text"] = has_text
        if not (row.chunk_count or 0):
            # No vectors means no embedder produced anything for this document, whatever an older
            # row recorded. Naming a model here is the mislabel that hid the stale index.
            payload["embedding_model"] = ""
        payload["text_state"] = "missing_text" if not has_text else (
            "indexed" if (row.chunk_count or 0) > 0 else "needs_index")
    if versions is not None:
        payload["versions"] = [
            {
                "version": v.version,
                "filename": v.filename,
                "checksum": v.checksum,
                "change_note": v.change_note,
                "created_at": iso(v.created_at),
            }
            for v in versions
        ]
    return payload


def ensure_jsonable(value: Any) -> Any:
    if isinstance(value, dict):
        return {k: ensure_jsonable(v) for k, v in value.items()}
    if isinstance(value, (list, tuple)):
        return [ensure_jsonable(v) for v in value]
    if isinstance(value, dt.datetime):
        return value.isoformat()
    return value
