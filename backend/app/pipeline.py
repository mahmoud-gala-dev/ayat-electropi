"""Persistent, resumable research pipeline."""
from __future__ import annotations

import datetime as dt

from .config import settings
import logging
from typing import Optional

from sqlalchemy.orm import Session

from .models import (
    Claim,
    Company,
    DecisionMaker,
    ResearchRun,
    ResearchStage,
    Source,
    UsageEvent,
)
from .services import identity as identity_service
from .services import kb as kb_service
from .services import matching as matching_service
from .services import sources as sources_service
from .services import tavily as tavily_service
from .services import strategist as strategist_service
from .services.gemini import ProviderError, build_client, estimate_cost
from .services.settings_service import get, get_float, get_int
from .services.taxonomy import CLAIM_CATEGORIES, DEPTHS, STAGES

logger = logging.getLogger("ayat.pipeline")

STAGE_WEIGHT = round(100 / len(STAGES), 2)


class ResearchPipeline:
    def __init__(self, db: Session, run_id: str, *, from_stage: Optional[str] = None):
        self.db = db
        self.run = db.get(ResearchRun, run_id)
        if self.run is None:
            raise ValueError(f"Research run {run_id} not found")
        self.company = db.get(Company, self.run.company_id)
        self.from_stage = from_stage
        self.warnings: list[str] = []

    # ------------------------------------------------------------------ helpers
    def _stage_row(self, name: str) -> ResearchStage:
        row = (
            self.db.query(ResearchStage)
            .filter(ResearchStage.run_id == self.run.id, ResearchStage.name == name)
            .first()
        )
        if row is None:
            row = ResearchStage(
                run_id=self.run.id,
                name=name,
                position=STAGES.index(name),
                status="pending",
            )
            self.db.add(row)
            self.db.commit()
            self.db.refresh(row)
        return row

    def _begin(self, name: str) -> ResearchStage:
        row = self._stage_row(name)
        row.status = "running"
        row.started_at = dt.datetime.now(dt.timezone.utc)
        row.attempts = (row.attempts or 0) + 1
        self.run.current_stage = name
        index = STAGES.index(name)
        self.run.progress = int(min(99, index * STAGE_WEIGHT))
        self.db.commit()
        return row

    def _finish(self, row: ResearchStage, status: str = "done", detail: str = "",
                items: int = 0, detail_ar: str = "") -> None:
        row.status = status
        row.detail = detail
        row.detail_ar = detail_ar
        row.items = items
        row.finished_at = dt.datetime.now(dt.timezone.utc)
        self.db.commit()

    def _cancel_requested(self) -> bool:
        self.db.refresh(self.run)
        return bool(self.run.cancel_requested)

    def _record_usage(self, provider: str, operation: str, *, tokens_in: int = 0, tokens_out: int = 0,
                      cost: float = 0.0, credits: int = 0, model: str = "", simulated: bool = False,
                      meta: Optional[dict] = None) -> None:
        self.db.add(UsageEvent(
            provider=provider,
            operation=operation,
            model=model,
            tokens_in=tokens_in,
            tokens_out=tokens_out,
            cost_usd=cost,
            credits=credits,
            run_id=self.run.id,
            user_id=self.run.created_by,
            simulated=simulated,
            meta=meta or {},
        ))
        self.db.commit()

    # ------------------------------------------------------------------- stages
    def execute(self) -> ResearchRun:
        self.run.status = "running"
        self.run.started_at = self.run.started_at or dt.datetime.now(dt.timezone.utc)
        self.db.commit()
        start_index = STAGES.index(self.from_stage) if self.from_stage in STAGES else 0
        if self.from_stage:
            for name in STAGES[start_index:]:
                row = self._stage_row(name)
                row.status = "pending"
                row.detail = ""
                row.finished_at = None
            self.db.commit()

        for name in STAGES[start_index:]:
            if self._cancel_requested():
                self.run.status = "canceled"
                self.run.finished_at = dt.datetime.now(dt.timezone.utc)
                self.db.commit()
                return self.run
            handler = getattr(self, f"stage_{name}")
            try:
                handler()
            except ProviderError as exc:
                row = self._stage_row(name)
                self._finish(row, "failed", f"{exc.code}: {exc}",
                             detail_ar=f"فشل: {exc}"[:400])
                self.run.error = str(exc)
                self.warnings.append(f"{name}: {exc}")
                if name in {"grounding"}:
                    self.run.status = "blocked"
                    self.run.finished_at = dt.datetime.now(dt.timezone.utc)
                    self.db.commit()
                    return self.run
            except Exception as exc:  # noqa: BLE001 - a stage failure must not lose partial results
                logger.exception("stage %s failed", name)
                row = self._stage_row(name)
                self._finish(row, "failed", f"{type(exc).__name__}: {exc}",
                             detail_ar=f"فشل: {exc}"[:400])
                self.run.error = str(exc)
                self.warnings.append(f"{name}: {exc}")

        finalize_run(self.db, self.run, warnings=self.warnings)
        return self.run

    # 1 ------------------------------------------------------------------------
    def stage_identification(self) -> None:
        row = self._begin("identification")
        self.company.canonical_name = self.company.canonical_name or self.company.name
        if self.company.website:
            self.company.domain = sources_service.domain_of(self.company.website)
        self.company.identity_status = self.company.identity_status or "unresolved"
        self.db.commit()
        self._finish(row, "done", f"target: {self.company.name} ({self.company.country or 'country not given'})",
                     detail_ar=f"الهدف: {self.company.name} ({self.company.country or 'الدولة غير محددة'})")

    # 2 ------------------------------------------------------------------------
    def stage_planning(self) -> None:
        row = self._begin("planning")
        depth = self.run.depth if self.run.depth in DEPTHS else "quick"
        plan = {
            "depth": depth,
            "categories": CLAIM_CATEGORIES,
            "batches": DEPTHS[depth]["calls"],
            "preferences": get(self.db, "research_preferences"),
            "grounding": True,
        }
        profile = dict(self.run.profile or {})
        profile["plan"] = plan
        self.run.profile = profile
        self.db.commit()
        self._finish(row, "done", f"{depth} plan: {len(CLAIM_CATEGORIES)} categories in {plan['batches']} grounded call(s)",
                     detail_ar=f"خطة بحث {DEPTH_LABELS_AR.get(depth, '')}: {len(CLAIM_CATEGORIES)} محوراً في {plan['batches']} نداء بحث")

    # 3 ------------------------------------------------------------------------
    def stage_grounding(self) -> None:
        row = self._begin("grounding")
        client = build_client(self.db)
        # Record the model before the call so a run that fails still says which model it tried.
        self.run.model = getattr(client, "model", "") or ""
        self.db.commit()
        from .services import search_chain

        preferred = (get(self.db, "research_search_provider", "google") or "google").strip().lower()
        chain = search_chain.chain_for(preferred)
        self.search_provider = chain[0]
        self.run.search_provider = chain[0]
        self.run.search_fallback = ""
        self.db.commit()
        tavily_key = tavily_service.pick_key(self.db) or ""
        result = None
        google_error: Optional[Exception] = None
        for attempt, provider in enumerate(chain):
            try:
                result = client.research(
                    self.company.name,
                    self.company.country,
                    self.company.website,
                    self.run.depth,
                    get(self.db, "research_preferences"),
                    search_provider=provider,
                    tavily_key=tavily_key,
                    tavily_max_results=int(get(self.db, "tavily_max_results", "8") or 8),
                )
            except ProviderError as exc:
                last_error = exc
                if provider == "google" and search_chain.google_step_failed(exc, client):
                    # The Google step produced nothing usable: continue the same run on Tavily.
                    google_error = exc
                    self.run.search_fallback = (
                        search_chain.GOOGLE_NOT_ENABLED
                        if search_chain.refusal_is_about_grounding(exc, client)
                        else search_chain.GOOGLE_UNUSABLE)
                    self.warnings.append(
                        f"grounding: the Google step failed ({exc}); continuing with Tavily")
                    self.db.commit()
                    continue
                if provider == "tavily" and google_error is not None:
                    raise ProviderError(
                        search_chain.exhausted_message(google_error, exc),
                        code=search_chain.CHAIN_EXHAUSTED) from exc
                raise
            self.search_provider = provider
            self.run.search_provider = provider
            self.db.commit()
            break
        if result is None:
            raise ProviderError("No search provider produced a result", code=search_chain.CHAIN_EXHAUSTED)
        self.run.simulated = bool(result.get("simulated"))
        self.run.model = result.get("model") or getattr(client, "model", "")
        self.model_note = result.get("model_note") or ""
        # Only Google's own grounding metadata counts as grounding. Tavily sources are real pages
        # too, but they are a search result set, not a grounded answer.
        self.run.grounding_used = self.search_provider != "tavily" and bool(result.get("grounding_chunks"))
        usage = result.get("usage") or {}
        tokens_in = int(usage.get("tokens_in") or 0)
        tokens_out = int(usage.get("tokens_out") or 0)
        price_in = get_float(self.db, "gemini_price_in_per_mtok", 0.30)
        price_out = get_float(self.db, "gemini_price_out_per_mtok", 2.50)
        cost = estimate_cost(tokens_in, tokens_out, price_in, price_out) if not result.get("simulated") else 0.0
        self.run.tokens_in = (self.run.tokens_in or 0) + tokens_in
        self.run.tokens_out = (self.run.tokens_out or 0) + tokens_out
        self.run.cost_usd = round((self.run.cost_usd or 0.0) + cost, 6)

        # Keep the provider's own company block on the run: the profile stage and the dashboard both
        # read industry and the canonical name from here, and nothing else persists it.
        provider_company = result.get("company")
        if isinstance(provider_company, dict) and provider_company:
            profile = dict(self.run.profile or {})
            merged = dict(profile.get("company") or {})
            merged.update({key: value for key, value in provider_company.items() if value})
            profile["company"] = merged
            self.run.profile = profile
            if merged.get("industry"):
                self.company.industry = merged["industry"]
            if merged.get("canonical_name"):
                self.company.canonical_name = merged["canonical_name"]
            if merged.get("city"):
                self.company.city = str(merged["city"])[:120]
            self.db.commit()

        grounded = sources_service.dedupe_sources(
            [{**chunk, "grounded": True, "validation_status": "validated"} for chunk in result.get("grounding_chunks", [])]
        )
        source_rows: dict[str, Source] = {}
        for item in grounded:
            source = Source(
                run_id=self.run.id,
                url=item["url"],
                normalized_url=item["normalized_url"],
                title=item.get("title", ""),
                domain=item["domain"],
                grounded=True,
                validation_status="simulated" if self.run.simulated else "validated",
            )
            self.db.add(source)
            source_rows[item["normalized_url"]] = source
        self.db.commit()

        grounded_urls = set(source_rows.keys())
        seen: set[str] = set()
        count = 0
        for item in result.get("claims", []):
            key = sources_service.claim_key(item["statement"], item.get("source_url", ""))
            if key in seen:
                continue
            seen.add(key)
            normalized = sources_service.normalize_url(item.get("source_url", ""))
            status = "simulated" if self.run.simulated else sources_service.validate_claim_url(
                item.get("source_url", ""), grounded_urls
            )
            source = source_rows.get(normalized)
            if source is None and item.get("source_url"):
                source = Source(
                    run_id=self.run.id,
                    url=item["source_url"],
                    normalized_url=normalized,
                    title=item.get("source_title", ""),
                    domain=sources_service.domain_of(item["source_url"]),
                    grounded=False,
                    validation_status=status,
                )
                self.db.add(source)
                self.db.flush()
            self.db.add(Claim(
                run_id=self.run.id,
                company_id=self.company.id,
                category=item["category"],
                statement=item["statement"],
                statement_ar=item.get("statement_ar", "") or "",
                claim_type=item["claim_type"] if "claim_type" in item else item.get("type", "inference"),
                confidence=float(item.get("confidence") or 0.5),
                source_id=source.id if source else None,
                source_url=item.get("source_url", ""),
                validation_status=status,
                dedupe_key=key,
            ))
            count += 1
        self.db.commit()

        for role in result.get("decision_maker_roles", []):
            exists = (
                self.db.query(DecisionMaker)
                .filter(DecisionMaker.run_id == self.run.id, DecisionMaker.role_title == role.get("role_title"))
                .first()
            )
            if exists:
                continue
            self.db.add(DecisionMaker(
                run_id=self.run.id,
                company_id=self.company.id,
                role_title=role.get("role_title", ""),
                role_title_ar=role.get("role_title_ar", "") or "",
                department=role.get("department", ""),
                seniority=role.get("seniority", ""),
                company_page_url=role.get("source_url", ""),
                source="public_web",
                verification_status="simulated" if self.run.simulated else "unverified",
                relevance_notes=role.get("why_relevant", ""),
                relevance_notes_ar=role.get("why_relevant_ar", "") or "",
                relevance_score=_role_relevance(role),
            ))
        self.db.commit()

        self._record_usage(
            "gemini", "research", tokens_in=tokens_in, tokens_out=tokens_out, cost=cost,
            model=self.run.model, simulated=self.run.simulated,
            meta={"queries": result.get("queries", [])[:10], "depth": self.run.depth},
        )
        detail = (
            f"{count} claims from {len(grounded)} grounded sources"
            + (" (simulated provider)" if self.run.simulated else "")
        )
        if self.model_note:
            detail = f"{detail}. {self.model_note}"
        self._finish(row, "warning" if self.run.simulated else "done", detail, items=count,
                     detail_ar=(f"{count} معلومة من {len(grounded)} مصدراً"
                                + (" (مزوّد محاكاة)" if self.run.simulated else "")))
        if self.run.simulated:
            self.warnings.append("Simulated provider used: no Gemini API key configured, data is not live.")

    # 4 ------------------------------------------------------------------------
    def stage_source_validation(self) -> None:
        row = self._begin("source_validation")
        claims = self.db.query(Claim).filter(Claim.run_id == self.run.id).all()
        validated = sum(1 for c in claims if c.validation_status == "validated")
        simulated = sum(1 for c in claims if c.validation_status == "simulated")
        unverified = sum(1 for c in claims if c.validation_status == "unverified")
        rejected = [c for c in claims if c.validation_status == "rejected"]
        for claim in rejected:
            self.db.delete(claim)
        profile = dict(self.run.profile or {})
        profile["validation"] = {
            "validated": validated,
            "simulated": simulated,
            "unverified": unverified,
            "rejected": len(rejected),
            "total": len(claims),
        }
        self.run.profile = profile
        self.db.commit()
        status = "done" if validated or simulated else "warning"
        self._finish(row, status, f"validated {validated}, simulated {simulated}, unverified {unverified}, rejected {len(rejected)}",
                     detail_ar=f"تم التحقق من {validated}، محاكاة {simulated}، غير مؤكد {unverified}، مرفوض {len(rejected)}")

    # 5 ------------------------------------------------------------------------
    def stage_profile(self) -> None:
        row = self._begin("profile")
        claims = self.db.query(Claim).filter(Claim.run_id == self.run.id).all()
        sources = self.db.query(Source).filter(Source.run_id == self.run.id).all()
        result_identity = identity_service.assess_identity(
            self.company.name,
            self.company.country,
            self.company.website,
            [s.url for s in sources if s.grounded],
            claimed_canonical=(self.run.profile or {}).get("company", {}).get("canonical_name") if isinstance(self.run.profile, dict) else None,
        )
        self.company.identity_status = result_identity["status"]
        self.company.identity_notes = result_identity["notes"]
        profile_company = (self.run.profile or {}).get("company", {}) if isinstance(self.run.profile, dict) else {}
        canonical = profile_company.get("canonical_name") or self.company.name
        self.company.canonical_name = canonical
        self.company.industry = profile_company.get("industry") or self.company.industry
        self.company.city = str(profile_company.get("city") or self.company.city or "")[:120]
        by_category: dict[str, int] = {}
        by_type: dict[str, int] = {}
        for claim in claims:
            by_category[claim.category] = by_category.get(claim.category, 0) + 1
            by_type[claim.claim_type] = by_type.get(claim.claim_type, 0) + 1
        profile = dict(self.run.profile or {})
        profile.update({
            "company": profile_company,
            "counts": {"by_category": by_category, "by_type": by_type, "claims": len(claims), "sources": len(sources)},
            "identity": result_identity,
        })
        self.run.profile = profile
        self.run.summary = profile_company.get("summary") or ""
        self.db.commit()
        self._finish(row, "done", f"identity {result_identity['status']}; {len(claims)} claims across {len(by_category)} categories",
                     detail_ar=f"هوية الشركة: {IDENTITY_LABELS_AR.get(result_identity['status'], result_identity['status'])}؛ "
                                f"{len(claims)} معلومة في {len(by_category)} محاور")

    # 6 ------------------------------------------------------------------------
    def stage_knowledge_retrieval(self) -> None:
        row = self._begin("knowledge_retrieval")
        claims = self.db.query(Claim).filter(Claim.run_id == self.run.id).all()
        query = " ".join(c.statement for c in claims if c.category in
                         ("challenges", "technology", "expansion", "projects", "products_services"))[:2000]
        search_meta: dict = {}
        results = (kb_service.search(self.db, query or self.company.name, top_k=8, meta=search_meta)
                   if query else [])
        profile = dict(self.run.profile or {})
        profile["kb_context"] = [
            {"document_id": r["document_id"], "document_title": r["document_title"], "score": r["score"]}
            for r in results
        ]
        self.run.profile = profile
        self.db.commit()
        status = "done" if results else "warning"
        detail = f"{len(results)} knowledge chunks retrieved" if results else "knowledge base is empty or has no matching content"
        if search_meta.get("embedder") == "local":
            # Say it out loud: the local hasher is not the configured model, and a search answered
            # by it is a weaker answer, not a normal one.
            detail += " (the embedding model failed, so this used local embeddings)"
            status = "warning"
            self.warnings.append(
                f"knowledge_retrieval: the embedding call failed ({search_meta.get('embedder_error')}), "
                "so retrieval used local embeddings")
        elif search_meta.get("ranked_by"):
            detail += f" ({search_meta['ranked_by']})"
        self._finish(row, status, detail, items=len(results),
                     detail_ar=(f"تم استرجاع {len(results)} مقطعاً من القاعدة المعرفية"
                                if results else "القاعدة المعرفية فارغة أو لا يوجد محتوى مطابق"))
        if not results:
            self.warnings.append("No knowledge base documents matched this company; matching will be limited.")

    # 7 ------------------------------------------------------------------------
    def stage_matching(self) -> None:
        row = self._begin("matching")
        claims = self.db.query(Claim).filter(Claim.run_id == self.run.id).all()
        matches = matching_service.build_matches(
            self.db,
            run_id=self.run.id,
            company_id=self.company.id,
            company_industry=self.company.industry or "",
            claims=claims,
        )
        if matches:
            self.run.score = round(sum(m.score for m in matches) / len(matches), 1)
        self.db.commit()
        status = "done" if matches else "warning"
        detail = f"{len(matches)} service matches scored" if matches else "no knowledge base offerings to match against"
        self._finish(row, status, detail, items=len(matches),
                     detail_ar=(f"تم تقييم {len(matches)} خدمة" if matches else "لا توجد خدمات في القاعدة المعرفية للمطابقة"))

    # 8 ------------------------------------------------------------------------
    def stage_decision_makers(self) -> None:
        row = self._begin("decision_makers")
        makers = self.db.query(DecisionMaker).filter(DecisionMaker.run_id == self.run.id).all()
        for maker in makers:
            maker.relevance_score = maker.relevance_score or _role_relevance({
                "role_title": maker.role_title, "department": maker.department, "why_relevant": maker.relevance_notes
            })
        self.db.commit()
        status = "done" if makers else "warning"
        detail = f"{len(makers)} roles identified from public sources" if makers else "no roles could be derived from public evidence"
        self._finish(row, status, detail, items=len(makers),
                     detail_ar=(f"تم تحديد {len(makers)} جهة من مصادر عامة" if makers else "لم يتم تحديد جهات اتخاذ قرار"))

    # 9 ------------------------------------------------------------------------
    def stage_enrichment(self) -> None:
        row = self._begin("enrichment")
        pending = (
            self.db.query(DecisionMaker)
            .filter(DecisionMaker.run_id == self.run.id)
            .count()
        )
        detail = (
            f"{pending} roles available for enrichment. Paid enrichment requires explicit user approval "
            "in Professional Contact Intelligence before any SignalHire credits are spent."
        )
        self._finish(row, "skipped", detail,
                     detail_ar=(f"{pending} جهة جاهزة للإثراء. الإثراء المدفوع يحتاج موافقة صريحة في "
                                "Professional Contact Intelligence قبل خصم أي رصيد من SignalHire."))

    # 10 -----------------------------------------------------------------------
    def stage_strategy(self) -> None:
        row = self._begin("strategy")
        from .models import Match, Strategy

        claims = self.db.query(Claim).filter(Claim.run_id == self.run.id).all()
        matches = self.db.query(Match).filter(Match.run_id == self.run.id).order_by(Match.score.desc()).all()
        makers = self.db.query(DecisionMaker).filter(DecisionMaker.run_id == self.run.id).all()
        existing = self.db.query(Strategy).filter(Strategy.run_id == self.run.id).first()
        if existing is not None:
            self.db.delete(existing)
            self.db.commit()
        strategy, warning = strategist_service.generate_strategy(
            self.db, run=self.run, company=self.company, claims=claims, matches=matches, decision_makers=makers
        )
        if warning:
            self.warnings.append(warning)
            self._finish(row, "warning", warning, detail_ar=f"تم استخدام البديل المحلي: {warning}"[:300])
        else:
            self._finish(row, "done", f"strategy generated by {strategy.generated_by}",
                         detail_ar=f"تم توليد الاستراتيجية بواسطة {strategy.generated_by}")

    # 11 -----------------------------------------------------------------------
    def stage_report(self) -> None:
        row = self._begin("report")
        from .services import exports

        report = exports.generate(self.db, run=self.run, fmt="html", locale="en", user_id=self.run.created_by or "")
        self._finish(row, "done", f"HTML report generated ({report.size_bytes} bytes)", items=1,
                     detail_ar=f"تم توليد تقرير HTML ({report.size_bytes} بايت)")


# Arabic wording for two values that are stored as machine names.
DEPTH_LABELS_AR = {"quick": "سريعة", "deep": "عميقة", "advanced": "متقدمة"}
IDENTITY_LABELS_AR = {"resolved": "مؤكدة", "ambiguous": "غير مؤكدة", "unresolved": "غير محددة"}


def _role_relevance(role: dict) -> float:
    department = (role.get("department") or "").lower()
    title = (role.get("role_title") or "").lower()
    score = 0.4
    if department in {"operations", "maintenance", "engineering", "digital_transformation", "technology"}:
        score += 0.25
    if department in {"executive", "procurement", "quality", "finance"}:
        score += 0.15
    for keyword in ("director", "head", "vp", "chief", "manager"):
        if keyword in title:
            score += 0.1
            break
    return round(min(1.0, score), 2)


TERMINAL_STAGE_STATUSES = ("done", "warning", "skipped", "failed", "blocked")


def finalize_run(db: Session, run: ResearchRun, *, warnings: Optional[list[str]] = None) -> str:
    """Set a run's terminal status from its own stage rows.

    Called after the stage loop and again whenever a run is read or the app boots, so a run whose
    worker thread was lost (container restart, deploy) still ends up telling the truth instead of
    sitting at "running" forever. Idempotent: a run with any pending or running stage is left alone.
    """
    stages = db.query(ResearchStage).filter(ResearchStage.run_id == run.id).all()
    if not stages:
        return run.status
    if any(stage.status not in TERMINAL_STAGE_STATUSES for stage in stages):
        return run.status
    failed = sum(1 for stage in stages if stage.status in ("failed", "blocked"))
    stage_warnings = [stage.detail for stage in stages if stage.status == "warning" and stage.detail]
    has_warnings = bool(failed or stage_warnings or warnings)
    run.status = "completed_with_warnings" if has_warnings else "completed"
    run.progress = 100
    run.current_stage = STAGES[-1]
    run.finished_at = run.finished_at or dt.datetime.now(dt.timezone.utc)
    db.commit()
    return run.status


STALE_RUN_MINUTES = 15


def mark_abandoned(db: Session, run: ResearchRun, *, force: bool = False) -> bool:
    """Stop a run with no worker from claiming it is still running.

    The inline worker lives in the web process, so a restart ends it silently. On boot the caller
    forces this; when a run is merely read, it only fires once its open stage has been untouched for
    STALE_RUN_MINUTES, which is longer than any single provider call can take.
    """
    if run.status not in ("running", "queued"):
        return False
    if settings.redis_url:
        # A Redis-backed worker outlives this process and may still pick the run up.
        return False
    stages = db.query(ResearchStage).filter(ResearchStage.run_id == run.id).all()
    open_stages = [stage for stage in stages if stage.status in ("pending", "running")]
    if not open_stages:
        return False
    if not force:
        newest = max((stage.started_at for stage in open_stages if stage.started_at), default=None)
        newest = newest or run.started_at
        if newest is None:
            return False
        now = dt.datetime.now(dt.timezone.utc)
        if now - newest < dt.timedelta(minutes=STALE_RUN_MINUTES):
            return False
    for stage in open_stages:
        stage.status = "skipped"
        stage.detail = stage.detail or "stopped before this stage finished"
    run.status = "blocked"
    run.error = ("The server restarted while this run was working, so it stopped. "
                 "Start it again from the research page.")
    run.finished_at = run.finished_at or dt.datetime.now(dt.timezone.utc)
    db.commit()
    return True


def reconcile_runs(db: Session) -> int:
    """Finalize runs whose stages all finished but whose status never landed."""
    stuck = db.query(ResearchRun).filter(ResearchRun.status.in_(("running", "queued"))).all()
    fixed = 0
    for run in stuck:
        before = run.status
        try:
            if finalize_run(db, run) != before:
                fixed += 1
                continue
            if mark_abandoned(db, run, force=True):
                fixed += 1
        except Exception:  # noqa: BLE001 - reconciliation must never stop the app from booting
            db.rollback()
            logger.exception("could not reconcile run %s", run.id)
    return fixed


def start_run(db: Session, run_id: str, *, from_stage: Optional[str] = None) -> ResearchRun:
    pipeline = ResearchPipeline(db, run_id, from_stage=from_stage)
    return pipeline.execute()
