"""State that used to live only on the container's ephemeral disk must survive without it."""
from __future__ import annotations

import json


def test_reindex_status_reports_an_empty_index(client, admin_headers, db_session):
    from app.models import KbChunk

    # The session database is shared with the other tests, so the chunks come back afterwards.
    saved = [
        {"id": row.id, "document_id": row.document_id, "version": row.version, "ordinal": row.ordinal,
         "text": row.text, "tokens": row.tokens, "embedding": row.embedding,
         "embedding_model": row.embedding_model}
        for row in db_session.query(KbChunk).all()
    ]
    try:
        # No vectors in the knowledge base is not the same as "matches the current embedder".
        db_session.query(KbChunk).delete()
        db_session.commit()

        status = client.get("/api/kb/reindex-status", headers=admin_headers)
        assert status.status_code == 200, status.text
        payload = status.json()
        assert payload["documents"] >= 1
        assert payload["stored_dimension"] is None
        assert payload["needs_reindex"] is True
        assert "no stored vectors" in payload["message"].lower()
    finally:
        for row in saved:
            db_session.add(KbChunk(**row))
        db_session.commit()


def test_report_download_survives_a_lost_file(client, admin_headers, completed_run):
    created = client.post(
        f"/api/runs/{completed_run['id']}/exports",
        json={"format": "json", "locale": "en", "include_contacts": False},
        headers=admin_headers,
    )
    assert created.status_code == 201, created.text
    report_id = created.json()["id"]

    # A redeploy wipes the exports folder, and older rows carry no bytes of their own.
    from app.db import SessionLocal
    from app.models import Report

    session = SessionLocal()
    try:
        report = session.get(Report, report_id)
        report.data = None
        report.path = "/nonexistent/exports/gone.json"
        session.commit()
    finally:
        session.close()

    download = client.get(f"/api/reports/{report_id}/download", headers=admin_headers)
    assert download.status_code == 200, download.text
    payload = json.loads(download.content)
    assert payload["meta"]["run_id"] == completed_run["id"]
    assert payload["sources"]
