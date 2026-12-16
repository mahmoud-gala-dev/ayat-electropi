"""API contract and integration tests (simulated providers, real database)."""
from __future__ import annotations

import io
import json
import time

import pytest
from tests.helpers import wait_for_run


def test_health_and_root(client):
    health = client.get("/api/health").json()
    assert health["status"] == "ok"
    assert health["database"] == "ok"
    root = client.get("/").json()
    assert root["app"] == "Ayat ElectroPi"


def test_login_required(client):
    assert client.get("/api/companies").status_code == 401
    assert client.get("/api/companies", headers={"Authorization": "Bearer nope"}).status_code == 401


def test_login_rejects_bad_password(client):
    response = client.post("/api/auth/login", json={"email": "admin@ayat.local", "password": "wrong-password"})
    assert response.status_code == 401


def test_me_returns_profile(client, admin_headers):
    payload = client.get("/api/auth/me", headers=admin_headers).json()
    assert payload["email"] == "admin@ayat.local"
    assert payload["role"] == "admin"


def test_role_based_permissions(client, admin_headers):
    created = client.post(
        "/api/auth/users",
        json={"email": "viewer@ayat.local", "password": "ViewerPass!2026", "role": "viewer", "full_name": "Viewer"},
        headers=admin_headers,
    )
    assert created.status_code == 201, created.text
    token = client.post("/api/auth/login", json={"email": "viewer@ayat.local", "password": "ViewerPass!2026"}).json()["token"]
    viewer_headers = {"Authorization": f"Bearer {token}"}
    assert client.get("/api/companies", headers=viewer_headers).status_code == 200
    denied = client.post("/api/research", json={"company_name": "Blocked Co"}, headers=viewer_headers)
    assert denied.status_code == 403
    assert client.get("/api/settings", headers=viewer_headers).status_code == 403


def test_research_run_completes_with_evidence(client, completed_run):
    assert completed_run["status"] in {"completed", "completed_with_warnings"}
    assert completed_run["simulated"] is True
    assert completed_run["progress"] == 100
    statuses = {stage["name"]: stage["status"] for stage in completed_run["stages"]}
    assert statuses["grounding"] == "warning"  # simulated provider flagged, never silently "done"
    assert statuses["matching"] == "done"
    assert completed_run["counts"]["claims"] > 0
    assert completed_run["counts"]["sources"] > 0


def test_every_claim_has_source_date_and_confidence(client, admin_headers, completed_run):
    claims = client.get(f"/api/research/runs/{completed_run['id']}/claims", headers=admin_headers).json()["claims"]
    assert claims
    for claim in claims:
        assert claim["statement"]
        assert claim["claim_type"] in {"verified", "estimate", "inference", "unavailable"}
        assert 0 <= claim["confidence"] <= 1
        assert claim["retrieved_at"]
        assert claim["validation_status"] in {"validated", "unverified", "simulated", "rejected"}
        if claim["claim_type"] == "verified":
            assert claim["source_url"], "verified claims must carry a source URL"


def test_claim_filter_by_category(client, admin_headers, completed_run):
    payload = client.get(
        f"/api/research/runs/{completed_run['id']}/claims", params={"category": "challenges"}, headers=admin_headers
    ).json()
    assert all(claim["category"] == "challenges" for claim in payload["claims"])


def test_sources_endpoint(client, admin_headers, completed_run):
    sources = client.get(f"/api/research/runs/{completed_run['id']}/sources", headers=admin_headers).json()["sources"]
    assert sources
    assert all(source["validation_status"] in {"validated", "simulated", "unverified"} for source in sources)


def test_retry_rejects_unknown_stage(client, admin_headers, completed_run):
    response = client.post(
        f"/api/research/runs/{completed_run['id']}/retry", json={"stage": "not_a_stage"}, headers=admin_headers
    )
    assert response.status_code == 422


def test_matching_weights_and_scores(client, admin_headers, completed_run):
    criteria = client.get("/api/matching/criteria", headers=admin_headers).json()
    assert pytest.approx(sum(criteria["weights"].values()), rel=1e-6) == 1.0
    matches = client.get(f"/api/runs/{completed_run['id']}/matches", headers=admin_headers).json()["matches"]
    assert matches, "simulated run must produce knowledge base matches"
    for match in matches:
        assert 0 <= match["score"] <= 100
        assert set(match["breakdown"]) == set(criteria["weights"])
        assert match["evidence"], "every recommendation cites external evidence"
        assert match["kb_refs"], "every recommendation cites internal documents"
        assert match["priority"] in {"high", "medium", "low"}


def test_decision_makers_ranked(client, admin_headers, completed_run):
    payload = client.get(f"/api/runs/{completed_run['id']}/decision-makers", headers=admin_headers).json()
    makers = payload["decision_makers"]
    assert makers
    scores = [maker["relevance_score"] for maker in makers]
    assert scores == sorted(scores, reverse=True)
    assert payload["contact_policy"]["requires_approval"] is True


def test_enrichment_requires_approval_then_completes(client, admin_headers, completed_run):
    request = client.post(f"/api/runs/{completed_run['id']}/enrichment", json={}, headers=admin_headers)
    assert request.status_code == 201
    body = request.json()
    assert body["status"] == "pending_approval"
    approved = client.post(f"/api/enrichment/{body['id']}/approve", headers=admin_headers)
    assert approved.status_code == 200
    assert approved.json()["status"] == "completed"
    contacts = client.get(f"/api/runs/{completed_run['id']}/contacts", headers=admin_headers).json()["contacts"]
    assert contacts, "approved enrichment should store contacts"
    first = contacts[0]
    assert first["retention_until"], "contacts must carry a retention date"
    opt_out = client.post(f"/api/contacts/{first['id']}/opt-out", headers=admin_headers)
    assert opt_out.json()["opted_out"] is True
    deleted = client.delete(f"/api/contacts/{first['id']}", headers=admin_headers)
    assert deleted.status_code == 200
    remaining = client.get(f"/api/runs/{completed_run['id']}/contacts", headers=admin_headers).json()["contacts"]
    assert all(contact["id"] != first["id"] for contact in remaining)


def test_enrichment_reject(client, admin_headers, completed_run):
    request = client.post(f"/api/runs/{completed_run['id']}/enrichment", json={}, headers=admin_headers).json()
    rejected = client.post(f"/api/enrichment/{request['id']}/reject", headers=admin_headers)
    assert rejected.json()["status"] == "rejected"
    again = client.post(f"/api/enrichment/{request['id']}/approve", headers=admin_headers)
    assert again.status_code == 409


def test_strategy_and_email_approval(client, admin_headers, completed_run):
    strategy = client.get(f"/api/runs/{completed_run['id']}/strategy", headers=admin_headers).json()["strategy"]
    assert strategy["generated_by"] in {"template", "gemini", "simulated"}
    content = strategy["content"]
    for key in ("executive_overview", "why_prospect", "recommended_services", "next_actions", "confidence"):
        assert key in content
    drafts = strategy["email_drafts"]
    assert drafts, "strategy must include email drafts"
    assert all(draft["status"] == "draft" for draft in drafts), "drafts must never be auto-sent"
    approved = client.post(f"/api/email-drafts/{drafts[0]['id']}/approve", headers=admin_headers)
    assert approved.json()["status"] == "approved"


def test_exports_are_real_files(client, admin_headers, completed_run):
    from openpyxl import load_workbook
    from pypdf import PdfReader

    created = {}
    for fmt in ("html", "pdf", "xlsx", "json"):
        response = client.post(
            f"/api/runs/{completed_run['id']}/exports",
            json={"format": fmt, "locale": "ar" if fmt == "pdf" else "en", "include_contacts": False},
            headers=admin_headers,
        )
        assert response.status_code == 201, response.text
        created[fmt] = response.json()
        assert created[fmt]["size_bytes"] > 1000

    for fmt, report in created.items():
        download = client.get(f"/api/reports/{report['id']}/download", headers=admin_headers)
        assert download.status_code == 200
        content = download.content
        if fmt == "html":
            text = content.decode("utf-8")
            assert "<html" in text and "Ayat ElectroPi" in text
            assert "Sources" in text and "http" in text
        elif fmt == "pdf":
            assert content[:4] == b"%PDF"
            assert len(PdfReader(io.BytesIO(content)).pages) >= 1
        elif fmt == "xlsx":
            workbook = load_workbook(io.BytesIO(content))
            assert {"Overview", "Claims", "Sources", "Matches"} <= set(workbook.sheetnames)
            assert workbook["Claims"].max_row > 1
        else:
            payload = json.loads(content)
            assert payload["meta"]["run_id"] == completed_run["id"]
            assert payload["sources"]


def test_settings_never_return_secrets(client, admin_headers):
    client.post("/api/settings/keys/gemini", json={"api_key": "AIzaTESTKEY-not-a-real-key-123456"}, headers=admin_headers)
    snapshot = client.get("/api/settings", headers=admin_headers).json()
    assert snapshot["gemini_api_key_set"] is True
    assert "gemini_api_key" not in snapshot
    assert "AIzaTESTKEY" not in json.dumps(snapshot)
    from app.db import SessionLocal
    from app.models import AppSetting

    db = SessionLocal()
    try:
        row = db.get(AppSetting, "gemini_api_key")
        assert row.value and "AIzaTESTKEY" not in row.value, "API key must be stored encrypted"
    finally:
        db.close()
    cleared = client.delete("/api/settings/keys/gemini", headers=admin_headers)
    assert cleared.json()["configured"] is False


def test_integration_status_and_blocked_test(client, admin_headers):
    status = client.get("/api/integrations/status", headers=admin_headers).json()
    assert status["gemini"]["configured"] is False
    assert status["gemini"]["live_verification"] == "blocked"
    result = client.post("/api/integrations/gemini/test", headers=admin_headers).json()
    assert result["ok"] is False
    assert result["simulated"] is True
    assert "BLOCKED" in result["message"]


def test_dashboard_uses_stored_records(client, admin_headers, completed_run):
    dashboard = client.get("/api/dashboard", headers=admin_headers).json()
    totals = dashboard["totals"]
    assert totals["companies_researched"] >= 1
    assert totals["runs"] >= 1
    assert totals["knowledge_documents"] >= 5
    assert dashboard["has_data"] is True
    assert dashboard["completion_rate"] > 0
    assert isinstance(dashboard["opportunities_by_service"], list)


def test_usage_and_audit(client, admin_headers, completed_run):
    usage = client.get("/api/usage/summary", headers=admin_headers).json()
    assert "gemini" in usage["by_provider"] or "signalhire" in usage["by_provider"]
    events = client.get("/api/usage/events", headers=admin_headers).json()["events"]
    assert events
    logs = client.get("/api/audit", headers=admin_headers).json()["logs"]
    actions = {entry["action"] for entry in logs}
    assert "auth.login" in actions
    assert "research.created" in actions
    assert "export.created" in actions


def test_company_profile_and_history(client, admin_headers, completed_run):
    company = client.get(f"/api/companies/{completed_run['company_id']}", headers=admin_headers).json()
    assert company["runs"]
    profile = client.get(f"/api/companies/{completed_run['company_id']}/profile", headers=admin_headers).json()
    assert profile["categories"]
    assert any(category["claims"] for category in profile["categories"])


def test_compare_requires_two_companies(client, admin_headers, completed_run):
    second = client.post(
        "/api/research",
        json={"company_name": "Nestle Egypt", "country": "Egypt", "website": "https://www.nestle.com", "depth": "quick"},
        headers=admin_headers,
    ).json()["run"]
    wait_for_run(client, admin_headers, second["id"])
    response = client.post(
        "/api/companies/compare",
        json={"company_ids": [completed_run["company_id"], second["company_id"]]},
        headers=admin_headers,
    )
    assert response.status_code == 200
    comparison = response.json()["comparison"]
    assert len(comparison) == 2
    assert all("score" in row for row in comparison)


def test_kb_document_lifecycle(client, admin_headers):
    created = client.post(
        "/api/kb/documents",
        json={
            "title": "Pilot pricing guidance",
            "category": "pricing",
            "description": "Internal pricing notes",
            "tags": ["pricing", "pilot"],
            "language": "en",
            "text": "Pilot pricing starts with a fixed-fee assessment followed by a per-site subscription. "
                    "Maintenance and quality modules are priced per site with a minimum term of six months.",
        },
        headers=admin_headers,
    )
    assert created.status_code == 201, created.text
    document_id = created.json()["id"]
    assert created.json()["chunk_count"] >= 1
    search = client.get("/api/kb/search", params={"q": "pilot pricing maintenance modules"}, headers=admin_headers).json()
    assert search["results"]
    assert search["results"][0]["document_id"] == document_id
    reindexed = client.post(f"/api/kb/documents/{document_id}/reindex", headers=admin_headers).json()
    assert reindexed["chunks"] >= 1
    chunks = client.get(f"/api/kb/documents/{document_id}/chunks", headers=admin_headers).json()["chunks"]
    assert chunks and chunks[0]["text"]
    deleted = client.delete(f"/api/kb/documents/{document_id}", headers=admin_headers)
    assert deleted.status_code == 200


def test_kb_upload_rejects_unsupported_type(client, admin_headers):
    response = client.post(
        "/api/kb/upload",
        files={"file": ("malware.exe", b"MZ....", "application/octet-stream")},
        data={"title": "bad", "category": "company_profile"},
        headers=admin_headers,
    )
    assert response.status_code == 422


def test_kb_upload_pdf(client, admin_headers):
    from reportlab.pdfgen import canvas

    buffer = io.BytesIO()
    pdf = canvas.Canvas(buffer)
    pdf.drawString(72, 720, "ElectroPi technical documentation: on-premise deployment for plant networks.")
    pdf.drawString(72, 700, "Offline-first mobile maintenance workflows and integration with ERP systems.")
    pdf.save()
    response = client.post(
        "/api/kb/upload",
        files={"file": ("technical.pdf", buffer.getvalue(), "application/pdf")},
        data={"title": "Technical documentation", "category": "technical_documentation", "tags": "deployment,offline"},
        headers=admin_headers,
    )
    assert response.status_code == 201, response.text
    assert response.json()["chunk_count"] >= 1


def test_run_progress_stream(client, admin_headers):
    created = client.post(
        "/api/research",
        json={"company_name": "Streaming Test Co", "country": "Egypt", "depth": "quick"},
        headers=admin_headers,
    ).json()["run"]
    with client.stream("GET", f"/api/research/runs/{created['id']}/events", headers=admin_headers) as response:
        assert response.status_code == 200
        first = next(response.iter_lines())
        assert "event:" in first or "data:" in first
    wait_for_run(client, admin_headers, created["id"])
