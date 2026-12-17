"""A re-upload of a file whose stored text was lost must restore that document, not skip it."""
from __future__ import annotations


def _upload(client, headers, name: str, body: bytes):
    return client.post(
        "/api/kb/upload-batch",
        headers=headers,
        files={"files": (name, body, "text/markdown")},
        data={"category": "company_profile"},
    )


def test_reupload_restores_a_document_whose_text_was_lost(client, admin_headers, db_session):
    from app.models import KbDocument, KbVersion

    body = (b"Recovery fixture paragraph one about preventive maintenance planning.\n\n"
            b"Recovery fixture paragraph two about spare parts strategy and vibration analysis.\n")
    name = "recovery-fixture-2027.md"

    first = _upload(client, admin_headers, name, body)
    assert first.status_code == 201, first.text
    result = first.json()["results"][0]
    assert result["status"] == "imported"
    document_id = result["document_id"]

    # Simulate the loss the ephemeral uploads folder caused: the text is gone, the row remains.
    version = db_session.query(KbVersion).filter(KbVersion.document_id == document_id).first()
    version.text = ""
    version.text_path = ""
    document = db_session.get(KbDocument, document_id)
    document.chunk_count = 0
    db_session.commit()

    again = _upload(client, admin_headers, name, body)
    assert again.status_code == 201, again.text
    restored = again.json()["results"][0]
    assert restored["status"] == "imported", restored
    assert restored["document_id"] == document_id
    assert "restored" in restored["reason"]
    assert restored["chunks"] >= 1

    db_session.expire_all()
    assert (db_session.get(KbDocument, document_id).chunk_count or 0) >= 1
    assert (db_session.query(KbVersion).filter(KbVersion.document_id == document_id).first().text or "").strip()


def test_reupload_of_a_healthy_document_is_still_skipped(client, admin_headers):
    body = b"Healthy fixture paragraph about thermography and oil analysis in the field.\n"
    name = "healthy-fixture-2027.md"
    first = _upload(client, admin_headers, name, body)
    assert first.status_code == 201, first.text
    again = _upload(client, admin_headers, name, body)
    assert again.status_code == 201, again.text
    assert again.json()["results"][0]["status"] == "skipped"
