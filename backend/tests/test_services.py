"""Unit tests for services: sources, identity, knowledge base, matching, security, error recovery."""
from __future__ import annotations

import io
import json

import pytest

from app.services import identity, kb, matching, sources, strategist
from app.services.gemini import (
    GeminiClient,
    ProviderError,
    ProviderUnavailable,
    SimulatedGemini,
    cosine,
    estimate_cost,
    local_embed,
)
from app.services.simulated import research as simulated_research


# ------------------------------------------------------------------ sources
def test_normalize_url_strips_tracking_and_case():
    normalized = sources.normalize_url("HTTPS://WWW.Example.COM/Path/?utm_source=x&b=2#frag")
    assert normalized == "https://example.com/Path?b=2"


def test_dedupe_sources_keeps_first_title():
    items = [
        {"url": "https://example.com/a", "title": ""},
        {"url": "https://example.com/a/", "title": "Title A"},
        {"url": "https://example.com/b", "title": "B"},
    ]
    result = sources.dedupe_sources(items)
    assert len(result) == 2
    assert result[0]["title"] == "Title A"


def test_claim_url_validation_rejects_ungrounded_urls():
    grounded = {sources.normalize_url("https://example.com/report")}
    assert sources.validate_claim_url("https://example.com/report", grounded) == "validated"
    assert sources.validate_claim_url("https://example.com/other", grounded) == "unverified"
    assert sources.validate_claim_url("javascript:alert(1)", grounded) == "rejected"
    assert sources.validate_claim_url("", grounded) == "unverified"


def test_claim_key_is_stable_for_case_and_spacing():
    assert sources.claim_key("Hello   World", "https://a.com") == sources.claim_key("hello world", "https://a.com/")


# ------------------------------------------------------------------ identity
def test_identity_confirmed_when_website_domain_is_grounded():
    result = identity.assess_identity("Lipton", "Egypt", "https://www.lipton.com",
                                     ["https://lipton.com/about", "https://lipton.com/products"])
    assert result["status"] == "confirmed"
    assert result["confidence"] > 0.9


def test_identity_probable_from_repeated_domain():
    result = identity.assess_identity("Vezeeta", "Egypt", "",
                                     ["https://vezeeta.com/a", "https://vezeeta.com/b"])
    assert result["status"] == "probable"


def test_identity_ambiguous_with_many_unrelated_domains():
    result = identity.assess_identity("Delta", "Egypt", "",
                                     ["https://a-one.com", "https://b-two.com", "https://c-three.com", "https://d-four.com"])
    assert result["status"] == "ambiguous"


def test_identity_unresolved_without_sources():
    result = identity.assess_identity("Unknown", "Egypt", "", [])
    assert result["status"] == "unresolved"


# ------------------------------------------------------------------ knowledge base
def test_chunk_text_splits_long_paragraphs():
    text = "A" * 2500
    chunks = kb.chunk_text(text, size=900, overlap=100)
    assert len(chunks) >= 3
    assert all(len(chunk) <= 900 for chunk in chunks)


def test_extract_text_from_docx():
    import docx

    document = docx.Document()
    document.add_paragraph("ElectroPi maintenance transformation capability statement.")
    buffer = io.BytesIO()
    document.save(buffer)
    text = kb.extract_text("capability.docx", "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                           buffer.getvalue())
    assert "maintenance transformation" in text


def test_extract_text_from_xlsx():
    import openpyxl

    workbook = openpyxl.Workbook()
    sheet = workbook.active
    sheet.append(["service", "price"])
    sheet.append(["pilot assessment", "fixed fee"])
    buffer = io.BytesIO()
    workbook.save(buffer)
    text = kb.extract_text("pricing.xlsx", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                           buffer.getvalue())
    assert "pilot assessment" in text


def test_extract_text_from_pptx():
    from pptx import Presentation

    presentation = Presentation()
    slide = presentation.slides.add_slide(presentation.slide_layouts[5])
    slide.shapes.title.text = "Energy monitoring offer"
    buffer = io.BytesIO()
    presentation.save(buffer)
    text = kb.extract_text("offer.pptx",
                           "application/vnd.openxmlformats-officedocument.presentationml.presentation",
                           buffer.getvalue())
    assert "Energy monitoring" in text


def test_extract_text_rejects_unknown_type():
    with pytest.raises(kb.UnsupportedDocument):
        kb.extract_text("binary.exe", "application/octet-stream", b"MZ")


def test_kb_document_versioning_and_retrieval(db_session):
    from app.models import User

    user = db_session.query(User).first()
    document = kb.create_document(
        db_session, user_id=user.id, title="Maintenance offer", category="products_services",
        text="Preventive maintenance planning, spare parts strategy and CMMS implementation for plants.",
        tags=["maintenance"],
    )
    assert document.current_version == 1
    assert document.chunk_count >= 1
    version = kb.add_version(
        db_session, document, user_id=user.id,
        text="Preventive maintenance planning plus mobile work execution and asset criticality analysis.",
        change_note="expanded scope",
    )
    assert version.version == 2
    assert document.current_version == 2
    # the shared corpus now also holds every document the archive and batch tests import,
    # so the window has to be wide enough to include this one
    results = kb.search(db_session, "preventive maintenance CMMS for plants", top_k=50)
    assert results
    match = next((r for r in results if r["document_id"] == document.id), None)
    assert match is not None, "the re-indexed document must be retrievable"
    assert match["version"] == 2, "retrieval must use the latest version"
    assert match["score"] > 0


# ------------------------------------------------------------------ matching
def test_matching_weights_sum_to_one():
    assert pytest.approx(sum(matching.WEIGHTS.values()), rel=1e-9) == 1.0


def test_compute_score_bounds_and_priority():
    perfect = matching.score_components(
        requirement_matches=5, capability_similarity=1.0, department_coverage=1.0,
        commercial_signals=5, data_confidence=1.0, strategic_fit=1.0,
    )
    assert matching.compute_score(perfect) == 100.0
    assert matching.priority_for(100.0) == "high"
    empty = matching.score_components(
        requirement_matches=0, capability_similarity=0.0, department_coverage=0.0,
        commercial_signals=0, data_confidence=0.0, strategic_fit=0.0,
    )
    assert matching.compute_score(empty) == 0.0
    assert matching.priority_for(0.0) == "low"
    assert matching.priority_for(60) == "medium"


def test_scoring_is_deterministic():
    kwargs = dict(requirement_matches=2, capability_similarity=0.42, department_coverage=0.5,
                  commercial_signals=1, data_confidence=0.6, strategic_fit=0.3)
    first = matching.compute_score(matching.score_components(**kwargs))
    second = matching.compute_score(matching.score_components(**kwargs))
    assert first == second


# ------------------------------------------------------------------ strategy
def test_template_strategy_uses_stored_evidence():
    context = {
        "company": {"name": "Example Foods", "summary": "A food manufacturer."},
        "claims": [
            {"statement": "Example Foods opened a new plant.", "category": "expansion", "type": "verified",
             "confidence": 0.9, "source_url": "https://example.com/news", "validation_status": "validated"},
        ],
        "matches": [
            {"service": "Maintenance transformation", "score": 78.0, "priority": "high", "department": "maintenance",
             "rationale": "Strong fit", "breakdown": {}, "evidence": [], "kb_refs": [], "risks": [], "missing_info": []},
        ],
        "decision_makers": [],
        "sources": ["https://example.com/news"],
    }
    payload = strategist._template_strategy(context)
    assert payload["recommended_services"] == ["Maintenance transformation"]
    assert any("new plant" in item for item in payload["why_prospect"])
    assert payload["email_drafts"][0]["body"]
    assert payload["generated_by"] == "template"


# ------------------------------------------------------------------ providers
def test_gemini_client_requires_key():
    with pytest.raises(ProviderUnavailable):
        GeminiClient("")


def test_estimate_cost_is_proportional():
    assert estimate_cost(1_000_000, 1_000_000, 0.30, 2.50) == pytest.approx(2.8)
    assert estimate_cost(0, 0, 0.30, 2.50) == 0.0


def test_local_embeddings_are_deterministic_and_normalised():
    a = local_embed(["maintenance planning for plants"])[0]
    b = local_embed(["maintenance planning for plants"])[0]
    assert a == b
    assert cosine(a, b) == pytest.approx(1.0, rel=1e-6)
    other = local_embed(["completely unrelated marketing copy"])[0]
    assert cosine(a, other) < cosine(a, b)


def test_simulated_research_is_labelled_and_cites_simulation_hosts():
    payload = simulated_research("Lipton Tea Company", "Egypt", "")
    assert payload["simulated"] is True
    assert payload["claims"]
    for claim in payload["claims"]:
        assert claim["source_url"].startswith("https://simulation.local/")
        assert claim["type"] in {"verified", "estimate", "inference", "unavailable"}


def test_simulated_gemini_reports_blocked():
    client = SimulatedGemini()
    result = client.test_connection()
    assert result["ok"] is False
    assert "BLOCKED" in result["message"]


# ------------------------------------------------------------------ security
def test_password_hash_and_verify():
    from app.security import hash_password, verify_password

    hashed = hash_password("Str0ngPassw0rd!")
    assert hashed != "Str0ngPassw0rd!"
    assert verify_password(hashed, "Str0ngPassw0rd!")
    assert not verify_password(hashed, "wrong")


def test_secret_encryption_roundtrip():
    from app.security import decrypt_secret, encrypt_secret

    token = encrypt_secret("super-secret-value")
    assert token != "super-secret-value"
    assert decrypt_secret(token) == "super-secret-value"
    assert decrypt_secret("not-a-valid-token") == ""


# ------------------------------------------------------------------ pipeline recovery
def test_pipeline_marks_run_blocked_when_provider_fails(db_session, monkeypatch):
    from app.models import Company, ResearchRun, User
    from app.pipeline import ResearchPipeline
    from app.services.taxonomy import STAGES
    from app.models import ResearchStage

    class ExplodingClient:
        simulated = False
        model = "exploding"

        def research(self, *args, **kwargs):
            raise ProviderError("provider exploded", code="provider_bad_json")

        def embed(self, texts):
            return local_embed(texts)

    monkeypatch.setattr("app.pipeline.build_client", lambda db: ExplodingClient())
    user = db_session.query(User).first()
    company = Company(name="Failure Case Co", country="Egypt", created_by=user.id)
    db_session.add(company)
    db_session.flush()
    run = ResearchRun(company_id=company.id, depth="quick", status="queued", created_by=user.id)
    db_session.add(run)
    db_session.flush()
    for position, name in enumerate(STAGES):
        db_session.add(ResearchStage(run_id=run.id, name=name, position=position, status="pending"))
    db_session.commit()

    result = ResearchPipeline(db_session, run.id).execute()
    assert result.status == "blocked"
    assert "provider exploded" in (result.error or "")
    stage = db_session.query(ResearchStage).filter(
        ResearchStage.run_id == run.id, ResearchStage.name == "grounding"
    ).first()
    assert stage.status == "failed"
