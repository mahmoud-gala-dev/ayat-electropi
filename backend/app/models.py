"""ORM models for Ayat ElectroPi."""
from __future__ import annotations

import datetime as dt
import uuid

from sqlalchemy import (
    JSON,
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    LargeBinary,
    String,
    Text,
)

from .db import Base


def uid() -> str:
    return uuid.uuid4().hex


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.timezone.utc)


class TimestampMixin:
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)


class User(Base, TimestampMixin):
    __tablename__ = "users"
    id = Column(String(32), primary_key=True, default=uid)
    email = Column(String(255), unique=True, nullable=False, index=True)
    full_name = Column(String(200), default="")
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default="analyst", nullable=False)  # admin | analyst | viewer
    locale = Column(String(5), default="ar")
    theme = Column(String(10), default="dark")
    is_active = Column(Boolean, default=True, nullable=False)
    last_login_at = Column(DateTime(timezone=True))


class AppSetting(Base):
    __tablename__ = "app_settings"
    key = Column(String(80), primary_key=True)
    value = Column(Text, default="")
    is_secret = Column(Boolean, default=False, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow)


class Company(Base, TimestampMixin):
    __tablename__ = "companies"
    id = Column(String(32), primary_key=True, default=uid)
    name = Column(String(300), nullable=False, index=True)
    canonical_name = Column(String(300), default="")
    country = Column(String(120), default="")
    website = Column(String(500), default="")
    domain = Column(String(255), default="", index=True)
    industry = Column(String(200), default="")
    city = Column(String(120), default="")
    identity_status = Column(String(30), default="unresolved")  # confirmed|probable|ambiguous|unresolved
    identity_notes = Column(Text, default="")
    created_by = Column(String(32), ForeignKey("users.id"))


class ResearchRun(Base, TimestampMixin):
    __tablename__ = "research_runs"
    id = Column(String(32), primary_key=True, default=uid)
    company_id = Column(String(32), ForeignKey("companies.id"), nullable=False, index=True)
    depth = Column(String(12), default="quick", nullable=False)
    status = Column(String(40), default="queued", nullable=False, index=True)  # queued|running|completed|completed_with_warnings|failed|blocked|canceled
    # queued | running | completed | completed_with_warnings | failed | canceled | blocked
    progress = Column(Integer, default=0)
    current_stage = Column(String(40), default="")
    cancel_requested = Column(Boolean, default=False, nullable=False)
    simulated = Column(Boolean, default=False, nullable=False)
    grounding_used = Column(Boolean, default=False, nullable=False)
    # Which service supplied the sources for this run: tavily, google, or empty on older runs.
    search_provider = Column(String(20), default="")
    # Set when Google grounding was refused and the run continued on Tavily.
    search_fallback = Column(String(40), default="")
    model = Column(String(80), default="")
    profile = Column(JSON, default=dict)
    summary = Column(Text, default="")
    score = Column(Float)
    tokens_in = Column(Integer, default=0)
    tokens_out = Column(Integer, default=0)
    cost_usd = Column(Float, default=0.0)
    error = Column(Text, default="")
    started_at = Column(DateTime(timezone=True))
    finished_at = Column(DateTime(timezone=True))
    created_by = Column(String(32), ForeignKey("users.id"))


class ResearchStage(Base):
    __tablename__ = "research_stages"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    name = Column(String(40), nullable=False)
    position = Column(Integer, default=0)
    status = Column(String(20), default="pending")  # pending|running|done|warning|failed|skipped|blocked
    detail = Column(Text, default="")
    # The same stage detail in Arabic, so the run page reads naturally in either language.
    detail_ar = Column(Text, default="")
    attempts = Column(Integer, default=0)
    items = Column(Integer, default=0)
    started_at = Column(DateTime(timezone=True))
    finished_at = Column(DateTime(timezone=True))


class Source(Base):
    __tablename__ = "sources"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    url = Column(String(1000), nullable=False)
    normalized_url = Column(String(1000), nullable=False, index=True)
    title = Column(String(500), default="")
    domain = Column(String(255), default="", index=True)
    retrieved_at = Column(DateTime(timezone=True), default=utcnow)
    validation_status = Column(String(20), default="unvalidated")  # validated|unvalidated|simulated|rejected
    grounded = Column(Boolean, default=False)
    snippet = Column(Text, default="")
    http_status = Column(Integer)


class Claim(Base):
    __tablename__ = "claims"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    company_id = Column(String(32), ForeignKey("companies.id"), nullable=False, index=True)
    category = Column(String(40), nullable=False, index=True)
    statement = Column(Text, nullable=False)
    # The same claim in Arabic, written as Arabic for an Arabic reader. Facts, numbers and the
    # source URL are identical to the English line; only the wording differs.
    statement_ar = Column(Text, default="")
    claim_type = Column(String(20), default="verified")  # verified|estimate|inference|unavailable
    confidence = Column(Float, default=0.5)
    source_id = Column(String(32), ForeignKey("sources.id"))
    source_url = Column(String(1000), default="")
    retrieved_at = Column(DateTime(timezone=True), default=utcnow)
    validation_status = Column(String(20), default="unvalidated")
    dedupe_key = Column(String(64), index=True)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class KbDocument(Base, TimestampMixin):
    __tablename__ = "kb_documents"
    id = Column(String(32), primary_key=True, default=uid)
    title = Column(String(300), nullable=False)
    category = Column(String(40), default="company_profile", nullable=False, index=True)
    description = Column(Text, default="")
    tags = Column(JSON, default=list)
    language = Column(String(5), default="en")
    source_type = Column(String(20), default="upload")  # upload|url|text
    source_ref = Column(String(1000), default="")
    current_version = Column(Integer, default=1)
    status = Column(String(20), default="ready")  # ready|processing|failed
    chunk_count = Column(Integer, default=0)
    embedding_model = Column(String(80), default="")
    created_by = Column(String(32), ForeignKey("users.id"))


class KbVersion(Base):
    __tablename__ = "kb_versions"
    id = Column(String(32), primary_key=True, default=uid)
    document_id = Column(String(32), ForeignKey("kb_documents.id"), nullable=False, index=True)
    version = Column(Integer, default=1)
    filename = Column(String(300), default="")
    checksum = Column(String(64), default="")
    text_path = Column(String(500), default="")
    # The extracted text itself. The uploads directory is on the container's ephemeral disk, so a
    # restart used to leave every document with no text to re-index from.
    text = Column(Text, default="")
    change_note = Column(String(500), default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)
    created_by = Column(String(32), ForeignKey("users.id"))


class KbChunk(Base):
    __tablename__ = "kb_chunks"
    id = Column(String(32), primary_key=True, default=uid)
    document_id = Column(String(32), ForeignKey("kb_documents.id"), nullable=False, index=True)
    version = Column(Integer, default=1, index=True)
    ordinal = Column(Integer, default=0)
    text = Column(Text, nullable=False)
    tokens = Column(Integer, default=0)
    embedding = Column(JSON, default=list)
    embedding_model = Column(String(80), default="")


class Match(Base):
    __tablename__ = "matches"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    company_id = Column(String(32), ForeignKey("companies.id"), nullable=False, index=True)
    service = Column(String(200), nullable=False)
    document_id = Column(String(32), ForeignKey("kb_documents.id"))
    score = Column(Float, default=0.0)
    breakdown = Column(JSON, default=dict)
    evidence = Column(JSON, default=list)
    kb_refs = Column(JSON, default=list)
    department = Column(String(120), default="")
    priority = Column(String(20), default="medium")
    rationale = Column(Text, default="")
    rationale_ar = Column(Text, default="")
    risks = Column(JSON, default=list)
    missing_info = Column(JSON, default=list)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class DecisionMaker(Base):
    __tablename__ = "decision_makers"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    company_id = Column(String(32), ForeignKey("companies.id"), nullable=False, index=True)
    full_name = Column(String(200), default="")
    role_title = Column(String(200), default="")
    role_title_ar = Column(String(200), default="")
    department = Column(String(120), default="")
    seniority = Column(String(60), default="")
    company_page_url = Column(String(1000), default="")
    profile_url = Column(String(1000), default="")
    source = Column(String(40), default="public_web")
    verification_status = Column(String(30), default="unverified")  # verified|unverified|simulated
    relevance_score = Column(Float, default=0.0)
    relevance_notes = Column(Text, default="")
    relevance_notes_ar = Column(Text, default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Contact(Base):
    __tablename__ = "contacts"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    decision_maker_id = Column(String(32), ForeignKey("decision_makers.id"), nullable=False, index=True)
    kind = Column(String(10), default="email")  # email|phone
    value = Column(String(320), nullable=False)
    dedupe_key = Column(String(64), index=True)
    provider = Column(String(30), default="signalhire")
    verification_status = Column(String(30), default="unverified")
    source_url = Column(String(1000), default="")
    retention_until = Column(DateTime(timezone=True))
    opted_out = Column(Boolean, default=False, nullable=False)
    deleted_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), default=utcnow)


class EnrichmentRequest(Base):
    __tablename__ = "enrichment_requests"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    decision_maker_ids = Column(JSON, default=list)
    provider = Column(String(30), default="signalhire")
    status = Column(String(20), default="pending_approval")  # pending_approval|approved|rejected|running|completed|failed|blocked
    estimated_credits = Column(Integer, default=0)
    credits_spent = Column(Integer, default=0)
    requested_by = Column(String(32), ForeignKey("users.id"))
    approved_by = Column(String(32), ForeignKey("users.id"))
    approved_at = Column(DateTime(timezone=True))
    error = Column(Text, default="")
    response_meta = Column(JSON, default=dict)
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Strategy(Base):
    __tablename__ = "strategies"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    company_id = Column(String(32), ForeignKey("companies.id"), nullable=False, index=True)
    content = Column(JSON, default=dict)
    generated_by = Column(String(30), default="template")  # gemini|template|simulated
    model = Column(String(80), default="")
    created_at = Column(DateTime(timezone=True), default=utcnow)


class EmailDraft(Base):
    __tablename__ = "email_drafts"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    strategy_id = Column(String(32), ForeignKey("strategies.id"))
    to_role = Column(String(200), default="")
    subject = Column(String(400), default="")
    body = Column(Text, default="")
    language = Column(String(5), default="en")
    status = Column(String(20), default="draft")  # draft|approved|rejected
    approved_by = Column(String(32), ForeignKey("users.id"))
    approved_at = Column(DateTime(timezone=True))
    created_at = Column(DateTime(timezone=True), default=utcnow)


class Report(Base):
    __tablename__ = "reports"
    id = Column(String(32), primary_key=True, default=uid)
    run_id = Column(String(32), ForeignKey("research_runs.id"), nullable=False, index=True)
    company_id = Column(String(32), ForeignKey("companies.id"), nullable=False, index=True)
    format = Column(String(10), nullable=False)  # html|pdf|xlsx|json
    locale = Column(String(5), default="en")
    filename = Column(String(300), default="")
    path = Column(String(600), default="")
    # The file itself. The exports folder is on the container's ephemeral disk, so a redeploy used
    # to leave every earlier report with a download that answered "no longer available".
    data = Column(LargeBinary)
    size_bytes = Column(Integer, default=0)
    created_by = Column(String(32), ForeignKey("users.id"))
    created_at = Column(DateTime(timezone=True), default=utcnow)


class UsageEvent(Base):
    __tablename__ = "usage_events"
    id = Column(String(32), primary_key=True, default=uid)
    ts = Column(DateTime(timezone=True), default=utcnow, index=True)
    provider = Column(String(30), nullable=False, index=True)  # gemini|signalhire
    operation = Column(String(60), default="")
    model = Column(String(80), default="")
    tokens_in = Column(Integer, default=0)
    tokens_out = Column(Integer, default=0)
    credits = Column(Integer, default=0)
    cost_usd = Column(Float, default=0.0)
    run_id = Column(String(32), index=True)
    user_id = Column(String(32))
    meta = Column(JSON, default=dict)
    simulated = Column(Boolean, default=False)


class AuditLog(Base):
    __tablename__ = "audit_logs"
    id = Column(String(32), primary_key=True, default=uid)
    ts = Column(DateTime(timezone=True), default=utcnow, index=True)
    user_id = Column(String(32), index=True)
    user_email = Column(String(255), default="")
    action = Column(String(80), nullable=False, index=True)
    entity_type = Column(String(60), default="")
    entity_id = Column(String(64), default="")
    ip = Column(String(64), default="")
    status = Column(String(20), default="ok")
    meta = Column(JSON, default=dict)


Index("ix_claims_run_category", Claim.run_id, Claim.category)
Index("ix_stages_run_pos", ResearchStage.run_id, ResearchStage.position)
Index("ix_chunks_doc_version", KbChunk.document_id, KbChunk.version)
