"""Delete every document safely, and keep the duplicate rule working after a wipe."""
from __future__ import annotations


def _upload(client, headers, name: str, body: bytes, category: str = "company_profile"):
    return client.post("/api/kb/upload-batch", headers=headers,
                       files={"files": (name, body, "text/markdown")},
                       data={"category": category})


def test_delete_all_needs_admin_and_the_word(client, analyst_headers, admin_headers):
    # An analyst may write documents but may not wipe the base.
    assert client.post("/api/kb/delete-all", json={"confirm": "DELETE"},
                       headers=analyst_headers).status_code == 403

    # Without the word, nothing is removed and the response says what would go.
    preview = client.post("/api/kb/delete-all", json={}, headers=admin_headers)
    assert preview.status_code == 200, preview.text
    payload = preview.json()
    assert payload["deleted"] is False
    assert payload["requires_confirmation"] is True
    assert payload["word"] == "DELETE"
    assert payload["will_remove"]["documents"] >= 1


def test_delete_all_empties_the_base_and_importing_again_works_once(client, admin_headers):
    body = b"Wipe fixture paragraph about preventive maintenance and spare parts.\n"
    _upload(client, admin_headers, "wipe-fixture-a.md", body)
    _upload(client, admin_headers, "wipe-fixture-b.md", body + b"second copy\n")

    wiped = client.post("/api/kb/delete-all", json={"confirm": "DELETE"}, headers=admin_headers)
    assert wiped.status_code == 200, wiped.text
    result = wiped.json()
    assert result["deleted"] is True
    assert result["remaining"] == {"documents": 0, "versions": 0, "chunks": 0}

    listed = client.get("/api/kb/documents", headers=admin_headers).json()["documents"]
    assert listed == []

    # The same content imports again after a wipe, and only once.
    first = _upload(client, admin_headers, "wipe-fixture-a.md", body).json()["results"][0]
    assert first["status"] == "imported"
    second = _upload(client, admin_headers, "wipe-fixture-a.md", body).json()["results"][0]
    assert second["status"] == "skipped"
    assert second["reason"].startswith("already in the knowledge base")

    listed = client.get("/api/kb/documents", headers=admin_headers).json()["documents"]
    assert [d["title"] for d in listed] == ["wipe-fixture-a.md"]
