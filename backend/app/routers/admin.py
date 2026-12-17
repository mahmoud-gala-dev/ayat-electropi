"""Dashboard, settings, integration status, usage, audit and metadata."""
from __future__ import annotations

import datetime as dt
from collections import Counter

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from sqlalchemy import func
from sqlalchemy.orm import Session

from ..audit import log
from ..config import settings
from ..db import get_db
from ..models import (
    AuditLog,
    Claim,
    Company,
    Contact,
    DecisionMaker,
    KbChunk,
    KbDocument,
    Match,
    ResearchRun,
    Strategy,
    UsageEvent,
    User,
)
from ..schemas import KeyUpdate, SettingsUpdate
from ..security import get_current_user, require_admin, require_writer, require_write_access
from ..serializers import audit as serialize_audit
from ..serializers import usage as serialize_usage
from ..services import gemini as gemini_service
from ..services import matching as matching_service
from ..services import settings_service
from ..services import signalhire as signalhire_service
from ..services import tavily as tavily_service
from ..services.taxonomy import (
    CATEGORY_LABELS,
    DEPTHS,
    KB_CATEGORIES,
    KB_CATEGORY_LABELS,
    STAGE_LABELS,
    STAGES,
)
from ..worker import status as worker_status

router = APIRouter(prefix="/api", tags=["admin"])


@router.get("/health")
def health(db: Session = Depends(get_db)):
    try:
        db.execute(func.now().select()) if not settings.is_sqlite else db.execute(func.current_timestamp().select())
        database_ok = True
    except Exception:  # noqa: BLE001
        database_ok = False
    return {
        "status": "ok" if database_ok else "degraded",
        "app": settings.app_name,
        "version": settings.app_version,
        "database": "ok" if database_ok else "error",
        "worker": worker_status(),
        "time": dt.datetime.now(dt.timezone.utc).isoformat(),
    }


@router.get("/meta")
def meta(user: User = Depends(get_current_user)):
    return {
        "app": settings.app_name,
        "version": settings.app_version,
        "tagline": "From Company Intelligence to Sales Opportunities",
        "locales": ["ar", "en"],
        "stages": [{"key": s, "label": STAGE_LABELS[s]} for s in STAGES],
        "depths": [{"key": k, "label": v["label"], "calls": v["calls"]} for k, v in DEPTHS.items()],
        "claim_categories": [{"key": k, "label": CATEGORY_LABELS[k]} for k in CATEGORY_LABELS],
        "kb_categories": [{"key": k, "label": KB_CATEGORY_LABELS[k]} for k in KB_CATEGORIES],
        "export_formats": ["html", "pdf", "xlsx", "json"],
        "scoring": {"weights": matching_service.WEIGHTS, "criteria": matching_service.CRITERIA},
        "roles": ["admin", "analyst", "viewer"],
    }


@router.get("/dashboard")
def dashboard(days: int = Query(default=30, ge=1, le=365), user: User = Depends(get_current_user),
              db: Session = Depends(get_db)):
    since = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days)
    runs = db.query(ResearchRun).all()
    companies = db.query(Company).all()
    matches = db.query(Match).all()
    contacts = db.query(Contact).filter(Contact.deleted_at.is_(None)).all()
    usage = db.query(UsageEvent).filter(UsageEvent.ts >= since).all()
    qualified = [m for m in matches if (m.score or 0) >= 55]

    industry_by_company = {c.id: (c.industry or "unclassified") for c in companies}
    by_industry: Counter = Counter()
    for match in qualified:
        by_industry[industry_by_company.get(match.company_id, "unclassified")] += 1
    by_service = Counter(match.service for match in qualified)

    scored = [r for r in runs if r.score is not None]
    top = sorted(companies, key=lambda c: next((r.score or 0 for r in runs if r.company_id == c.id), 0), reverse=True)
    top_companies = []
    for company in top[:5]:
        company_runs = [r for r in runs if r.company_id == company.id]
        if not company_runs:
            continue
        latest = max(company_runs, key=lambda r: r.created_at)
        if latest.score is None:
            continue
        top_companies.append({
            "id": company.id,
            "name": company.canonical_name or company.name,
            "industry": company.industry,
            "score": latest.score,
            "run_id": latest.id,
            "finished_at": latest.finished_at.isoformat() if latest.finished_at else None,
        })

    recent = sorted(runs, key=lambda r: r.created_at, reverse=True)[:8]
    recent_activity = []
    for run in recent:
        company = next((c for c in companies if c.id == run.company_id), None)
        recent_activity.append({
            "run_id": run.id,
            "company": (company.canonical_name or company.name) if company else "",
            "company_id": run.company_id,
            "status": run.status,
            "depth": run.depth,
            "score": run.score,
            "simulated": run.simulated,
            "created_at": run.created_at.isoformat() if run.created_at else None,
        })

    completed = sum(1 for r in runs if r.status in {"completed", "completed_with_warnings"})
    failed = sum(1 for r in runs if r.status in {"failed", "blocked"})
    gemini_events = [u for u in usage if u.provider == "gemini"]
    signalhire_events = [u for u in usage if u.provider == "signalhire"]

    return {
        "window_days": days,
        "totals": {
            "companies_researched": len(companies),
            "runs": len(runs),
            "runs_completed": completed,
            "runs_failed": failed,
            "runs_active": sum(1 for r in runs if r.status in {"queued", "running"}),
            "contacts_discovered": len(contacts),
            "qualified_opportunities": len(qualified),
            "avg_match_score": round(sum(r.score for r in scored) / len(scored), 1) if scored else 0,
            "knowledge_documents": db.query(KbDocument).count(),
            "knowledge_chunks": db.query(KbChunk).count(),
            "decision_makers": db.query(DecisionMaker).count(),
            "strategies": db.query(Strategy).count(),
        },
        "completion_rate": round((completed / len(runs)) * 100, 1) if runs else 0,
        "error_rate": round((failed / len(runs)) * 100, 1) if runs else 0,
        "opportunities_by_industry": [{"industry": k, "count": v} for k, v in by_industry.most_common(8)],
        "opportunities_by_service": [{"service": k, "count": v} for k, v in by_service.most_common(8)],
        "top_companies": top_companies,
        "recent_activity": recent_activity,
        "costs": {
            "total_usd": round(sum(u.cost_usd or 0 for u in usage), 4),
            "gemini_usd": round(sum(u.cost_usd or 0 for u in gemini_events), 4),
            "tokens_in": sum(u.tokens_in or 0 for u in gemini_events),
            "tokens_out": sum(u.tokens_out or 0 for u in gemini_events),
            "signalhire_credits": sum(u.credits or 0 for u in signalhire_events),
            "simulated_events": sum(1 for u in usage if u.simulated),
        },
        "integrations": {
            "gemini": gemini_service.status(db),
            "signalhire": signalhire_service.status(db),
            "tavily": tavily_service.status(db),
            "search_provider": (settings_service.get(db, "research_search_provider", "tavily") or "tavily"),
        },
        "has_data": bool(runs),
    }


@router.get("/settings")
def get_settings(user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return settings_service.public_snapshot(db)


@router.put("/settings")
def update_settings(payload: SettingsUpdate, request: Request, user: User = Depends(require_admin),
                    db: Session = Depends(get_db)):
    applied = {}
    for key, value in payload.values.items():
        if key in settings_service.SECRET_KEYS:
            raise HTTPException(status_code=422, detail=f"{key} must be set through the key endpoint")
        if key not in settings_service.DEFAULTS:
            raise HTTPException(status_code=422, detail=f"Unknown setting: {key}")
        settings_service.set_value(db, key, str(value))
        applied[key] = str(value)
    log(db, "settings.updated", user=user, request=request, entity_type="settings", meta={"keys": sorted(applied)})
    return settings_service.public_snapshot(db)


@router.post("/settings/keys/{provider}")
def set_provider_key(provider: str, payload: KeyUpdate, request: Request, user: User = Depends(require_admin),
                     db: Session = Depends(get_db)):
    if provider not in {"gemini", "signalhire", "tavily"}:
        raise HTTPException(status_code=404, detail="Unknown provider")
    key_name = f"{provider}_api_key"
    settings_service.set_value(db, key_name, payload.api_key.strip(), secret=True)
    log(db, "settings.key_set", user=user, request=request, entity_type="settings", entity_id=key_name,
        meta={"provider": provider, "length": len(payload.api_key)})
    return {"ok": True, "provider": provider, "configured": True}


@router.delete("/settings/keys/{provider}")
def delete_provider_key(provider: str, request: Request, user: User = Depends(require_admin),
                        db: Session = Depends(get_db)):
    if provider not in {"gemini", "signalhire", "tavily"}:
        raise HTTPException(status_code=404, detail="Unknown provider")
    key_name = f"{provider}_api_key"
    settings_service.set_value(db, key_name, "")
    log(db, "settings.key_cleared", user=user, request=request, entity_type="settings", entity_id=key_name)
    return {"ok": True, "provider": provider, "configured": False}


@router.get("/integrations/status")
def integrations_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return {
        "gemini": gemini_service.status(db),
        "signalhire": signalhire_service.status(db),
        "tavily": tavily_service.status(db),
    }


@router.post("/integrations/search/test")
def test_search_chain(request: Request, admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Try Google Search grounding for real, then say what the fallback would do.

    One tiny grounded call answers the only question this screen raises: does my Google project allow
    grounding, and if not, will Tavily carry the run.
    """
    from ..services import search_chain

    client = gemini_service.build_client(db)
    google: dict = {"provider": "google", "ok": False, "code": "", "message": "", "fallback_worthy": False}
    try:
        probe = client.grounding_probe()
        chunks = int(probe.get("chunks", 0) or 0)
        google.update({"ok": True, "chunks": chunks, "ungrounded": chunks == 0,
                       "fallback_worthy": chunks == 0,
                       "message": "" if chunks else
                       "Google answered but returned no sources, so a run continues on Tavily"})
    except gemini_service.ProviderError as exc:
        google.update({"code": exc.code, "message": str(exc),
                       "fallback_worthy": search_chain.refusal_is_about_grounding(exc, client)})
    tavily_key = tavily_service.pick_key(db)
    tavily = {"provider": "tavily", "configured": bool(tavily_key),
              "message": "Tavily is ready as the fallback" if tavily_key
              else "No Tavily API key is stored, so the fallback cannot run yet"}
    log(db, "integrations.search_tested", user=admin, request=request, entity_type="settings",
        meta={"google_ok": google["ok"], "google_code": google["code"], "tavily": bool(tavily_key)})
    google["thinking_setting"] = getattr(client, "thinking_setting", "")
    google["thinking_note"] = getattr(client, "thinking_note", "")
    return {"chain": search_chain.chain_for(
                settings_service.get(db, "research_search_provider", "google") or "google"),
            "google": google, "tavily": tavily}


@router.post("/grounding-experiment")
def grounding_experiment(request: Request, admin: User = Depends(require_admin),
                         db: Session = Depends(get_db)):
    """Ask every model this key offers one question that needs a live search, and record what came back.

    The only honest answer to "can this project ground a claim with a URL" is the API's own reply per
    model: whether it answered, whether grounding metadata came with it, and how many pages it cited.
    """
    from ..services import settings_service

    client = gemini_service.build_client(db)
    question = ("Search the web for one recent news headline about the food company Domty in Egypt, "
                "then answer in one sentence with that headline and the page it came from.")
    try:
        models = [entry["name"] for entry in client.list_models(refresh=True)]
    except gemini_service.ProviderError as exc:
        return {"ok": False, "error": str(exc), "models": []}
    rows = []
    for name in models[:12]:
        probe = gemini_service.GeminiClient(
            settings_service.get(db, "gemini_api_key", "") or "", model=name)
        row = {"model": name, "answered": False, "sources": 0, "search_queries": 0, "code": "", "note": ""}
        try:
            result = probe.generate(question, tools=True, max_tokens=2048)
            row["answered"] = bool(result.get("text"))
            row["sources"] = len(result.get("grounding_chunks") or [])
            row["search_queries"] = len(result.get("queries") or [])
        except gemini_service.ProviderError as exc:
            row["code"] = exc.code
            row["note"] = str(exc)[:180]
        rows.append(row)
    grounded = [row for row in rows if row["sources"]]
    log(db, "integrations.grounding_experiment", user=admin, request=request, entity_type="settings",
        meta={"models": len(rows), "with_sources": len(grounded)})
    return {
        "ok": True,
        "question": question,
        "models_tried": len(rows),
        "with_sources": len(grounded),
        "models": rows,
        "verdict": (
            f"{len(grounded)} of {len(rows)} models returned source URLs on this key."
            if grounded else
            "No model on this key returned a single source URL for a question that needs a live "
            "search. Google grounding cannot back a claim here; the search step must run on Tavily."
        ),
    }


@router.post("/integrations/{provider}/test")
def test_integration(provider: str, request: Request, user: User = Depends(require_write_access),
                     db: Session = Depends(get_db)):
    if provider == "gemini":
        client = gemini_service.build_client(db)
        try:
            result = client.test_connection()
        except gemini_service.ProviderError as exc:
            result = {"ok": False, "provider": "gemini", "status": exc.code, "message": str(exc)}
    elif provider == "signalhire":
        client = signalhire_service.build_client(db)
        try:
            result = client.test_connection()
        except signalhire_service.SignalHireError as exc:
            result = {"ok": False, "provider": "signalhire", "status": exc.code, "message": str(exc)}
    elif provider == "tavily":
        client = None
        key = tavily_service.pick_key(db)
        if not key:
            result = {"ok": False, "provider": "tavily", "status": "missing_key",
                      "message": "No Tavily API key is stored. Add it here, then test again."}
        else:
            try:
                hits = tavily_service.search("ElectroPi industrial automation Egypt", key, max_results=3)
                result = {"ok": bool(hits), "provider": "tavily", "status": "ok" if hits else "empty",
                          "message": f"{len(hits)} results returned" if hits else "Tavily answered with no results",
                          "results": [{"title": hit["title"], "url": hit["url"]} for hit in hits[:3]]}
            except gemini_service.ProviderError as exc:
                result = {"ok": False, "provider": "tavily", "status": getattr(exc, "code", "provider_error"),
                          "message": str(exc)}
    else:
        raise HTTPException(status_code=404, detail="Unknown provider")
    result["tested_at"] = dt.datetime.now(dt.timezone.utc).isoformat()
    result["simulated"] = bool(getattr(client, "simulated", False))
    log(db, "integration.tested", user=user, request=request, entity_type="integration", entity_id=provider,
        status="ok" if result.get("ok") else "blocked",
        meta={"message": result.get("message", "")[:300], "ok": bool(result.get("ok"))})
    return result


@router.get("/integrations/gemini/models")
def gemini_models(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """The models this key's own account offers, so the picker never shows a retired name."""
    client = gemini_service.build_client(db)
    try:
        models = client.list_models(refresh=True)
    except gemini_service.ProviderError as exc:
        return {
            "ok": False,
            "configured": not getattr(client, "simulated", False),
            "models": [],
            "message": str(exc),
            "code": getattr(exc, "code", ""),
        }
    names = [entry["name"] for entry in models]
    return {
        "ok": True,
        "configured": True,
        "current": getattr(client, "model", ""),
        "default": gemini_service.preferred_default(names),
        "model_note": getattr(client, "model_note", ""),
        "models": models,
    }


@router.get("/integrations/signalhire/credits")
def signalhire_credits(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    client = signalhire_service.build_client(db)
    try:
        return client.credits()
    except signalhire_service.SignalHireError as exc:
        return {"ok": False, "error": str(exc), "code": exc.code, "credits": None}


@router.get("/usage/summary")
def usage_summary(days: int = Query(default=30, ge=1, le=365), user: User = Depends(get_current_user),
                  db: Session = Depends(get_db)):
    since = dt.datetime.now(dt.timezone.utc) - dt.timedelta(days=days)
    events = db.query(UsageEvent).filter(UsageEvent.ts >= since).all()
    by_provider: dict[str, dict] = {}
    for event in events:
        bucket = by_provider.setdefault(event.provider, {
            "events": 0, "tokens_in": 0, "tokens_out": 0, "credits": 0, "cost_usd": 0.0, "simulated": 0,
        })
        bucket["events"] += 1
        bucket["tokens_in"] += event.tokens_in or 0
        bucket["tokens_out"] += event.tokens_out or 0
        bucket["credits"] += event.credits or 0
        bucket["cost_usd"] = round(bucket["cost_usd"] + (event.cost_usd or 0), 6)
        bucket["simulated"] += 1 if event.simulated else 0
    daily: dict[str, float] = {}
    for event in events:
        day = (event.ts or dt.datetime.now(dt.timezone.utc)).date().isoformat()
        daily[day] = round(daily.get(day, 0.0) + (event.cost_usd or 0), 6)
    return {
        "window_days": days,
        "by_provider": by_provider,
        "daily_cost": [{"date": k, "cost_usd": v} for k, v in sorted(daily.items())],
        "total_cost_usd": round(sum(e.cost_usd or 0 for e in events), 6),
        "limits": {
            "per_run_usd": settings_service.get_float(db, "cost_limit_usd_per_run", 2.0),
            "per_month_usd": settings_service.get_float(db, "cost_limit_usd_per_month", 100.0),
        },
    }


@router.get("/usage/events")
def usage_events(limit: int = Query(default=100, ge=1, le=500), user: User = Depends(get_current_user),
                 db: Session = Depends(get_db)):
    rows = db.query(UsageEvent).order_by(UsageEvent.ts.desc()).limit(limit).all()
    return {"events": [serialize_usage(r) for r in rows]}


@router.get("/audit")
def audit_log(
    action: str = Query(default="", max_length=80),
    limit: int = Query(default=100, ge=1, le=500),
    user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    query = db.query(AuditLog)
    if action:
        query = query.filter(AuditLog.action.ilike(f"%{action}%"))
    rows = query.order_by(AuditLog.ts.desc()).limit(limit).all()
    return {"logs": [serialize_audit(r) for r in rows]}

@router.post("/cleanup/test-runs")
def cleanup_test_runs(request: Request, payload: dict | None = None, admin: User = Depends(require_admin),
                      db: Session = Depends(get_db)):
    """Remove runs that never represented real work, so the history shows only real research.

    A run counts as test debris when it is simulated, or when it never got past a provider refusal
    (blocked / failed). Nothing that completed is touched. Pass {"confirm": false} for a dry run: the
    response lists exactly what would go and nothing is deleted.
    """
    from ..models import (Claim, Contact, DecisionMaker, EnrichmentRequest, Match, Report,
                          ResearchRun, ResearchStage, Source)

    confirm = bool((payload or {}).get("confirm"))
    # scope="blocked_only" clears just the runs that never produced anything, and keeps every
    # completed run, simulated demos included: a demo a client may be shown is not debris.
    scope = str((payload or {}).get("scope") or "all").strip().lower()
    runs = db.query(ResearchRun).all()
    if scope == "blocked_only":
        doomed = [run for run in runs if (run.status or "").lower() in {"blocked", "failed"}]
    else:
        doomed = [run for run in runs if run.simulated or (run.status or "").lower() in {"blocked", "failed"}]
    preview = [{
        "id": run.id,
        "company": (run.profile or {}).get("company", {}).get("canonical_name", "") if isinstance(run.profile, dict) else "",
        "status": run.status,
        "simulated": bool(run.simulated),
        "created_at": run.created_at.isoformat() if run.created_at else None,
    } for run in doomed]
    if not confirm:
        return {"dry_run": True, "scope": scope, "would_delete": len(preview), "runs": preview,
                "kept": len(runs) - len(preview),
                "kept_completed": sum(1 for run in runs if run not in doomed
                                      and (run.status or "").startswith("completed"))}

    ids = [run.id for run in doomed]
    if ids:
        for model in (Claim, Match, DecisionMaker, Source, ResearchStage, Report):
            db.query(model).filter(model.run_id.in_(ids)).delete(synchronize_session=False)
        db.query(Contact).filter(Contact.run_id.in_(ids)).delete(synchronize_session=False)
        db.query(EnrichmentRequest).filter(EnrichmentRequest.run_id.in_(ids)).delete(synchronize_session=False)
        db.query(ResearchRun).filter(ResearchRun.id.in_(ids)).delete(synchronize_session=False)
        db.commit()
    # Simulated runs leave two kinds of residue outside their run rows: usage events marked
    # simulated, and contacts whose addresses came from the simulated enrichment provider.
    simulated_usage = db.query(UsageEvent).filter(UsageEvent.simulated.is_(True)).delete(synchronize_session=False)
    fake_contacts = db.query(Contact).filter(Contact.value.ilike("%simulation.local%")).delete(synchronize_session=False)
    db.commit()
    log(db, "research.test_runs_cleared", user=admin, request=request, entity_type="research_run",
        meta={"deleted": len(ids), "ids": ids[:40], "usage_events": simulated_usage, "contacts": fake_contacts})
    return {"dry_run": False, "deleted": len(ids), "kept": len(runs) - len(ids), "runs": preview,
            "usage_events_removed": simulated_usage, "contacts_removed": fake_contacts,
            "residue": _simulation_residue(db)}


def _simulation_residue(db) -> dict:
    """How many stored rows still carry a simulation.local address anywhere we can see it."""
    from sqlalchemy import or_

    from ..models import Claim, Contact, Source, UsageEvent

    return {
        "sources": db.query(Source).filter(Source.url.ilike("%simulation.local%")).count(),
        "claims": db.query(Claim).filter(Claim.source_url.ilike("%simulation.local%")).count(),
        "contacts": db.query(Contact).filter(Contact.value.ilike("%simulation.local%")).count(),
        "usage_events": db.query(UsageEvent).filter(UsageEvent.simulated.is_(True)).count(),
    }


@router.get("/cleanup/simulation-residue")
def simulation_residue(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Proof for the owner that no simulated provenance is left in stored data."""
    residue = _simulation_residue(db)
    return {"clean": sum(residue.values()) == 0, "residue": residue}


@router.get("/db/vector-plan")
def vector_plan(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    """The real query plan for a knowledge-base similarity search, on this database."""
    from sqlalchemy import text as sql_text

    dialect = db.bind.dialect.name if db.bind is not None else "unknown"
    if dialect != "postgresql":
        return {"database": dialect, "supported": False,
                "message": "This database is not Postgres, so there is no pgvector index to plan against."}
    probe = db.execute(sql_text("SELECT embedding_vec FROM kb_chunks WHERE embedding_vec IS NOT NULL LIMIT 1")).first()
    if probe is None:
        return {"database": dialect, "supported": True, "plan": [], "uses_index": False,
                "message": "No chunk has a vector yet, so a similarity search has nothing to scan."}
    vector = probe[0]
    statement = (
        "EXPLAIN (ANALYZE, BUFFERS, FORMAT TEXT) "
        "SELECT c.id, 1 - (c.embedding_vec <=> CAST(:vec AS vector)) AS score "
        "FROM kb_chunks c JOIN kb_documents d ON d.id = c.document_id "
        "WHERE c.version = d.current_version AND c.embedding_vec IS NOT NULL "
        "ORDER BY c.embedding_vec <=> CAST(:vec AS vector) LIMIT 8"
    )
    rows = db.execute(sql_text(statement), {"vec": vector}).all()
    plan = [row[0] for row in rows]
    joined = "\n".join(plan)
    # A second plan with the sequential scan disallowed: it shows the index can serve this query even
    # where the planner prefers to walk a small table.
    forced: list[str] = []
    try:
        db.execute(sql_text("SET enable_seqscan = off"))
        forced = [row[0] for row in db.execute(sql_text(statement), {"vec": vector}).all()]
    finally:
        db.execute(sql_text("SET enable_seqscan = on"))
    indexed_chunks = db.execute(sql_text(
        "SELECT count(*) FROM kb_chunks WHERE embedding_vec IS NOT NULL")).scalar() or 0
    return {
        "database": dialect,
        "supported": True,
        "plan": plan,
        "uses_index": "Index Scan" in joined or "Index Only Scan" in joined,
        "sequential_scan": "Seq Scan" in joined,
        "forced_plan": forced,
        "index_usable": any("Index Scan" in line for line in forced),
        "chunks_with_vector": indexed_chunks,
        "indexes": [row[0] for row in db.execute(sql_text(
            "SELECT indexname FROM pg_indexes WHERE tablename = 'kb_chunks' ORDER BY indexname")).all()],
    }
