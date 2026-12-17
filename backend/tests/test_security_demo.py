"""The public demo login is read-only: it is printed on the login screen for anyone to use."""
from __future__ import annotations

from app.security import enforce_demo_read_only, hash_password
from app.models import User
from app.services import settings_service


def _demo_headers(client, db_session):
    user = db_session.query(User).filter(User.email == "demo@ayat.local").first()
    if user is None:
        user = User(email="demo@ayat.local", full_name="Demo Viewer", role="viewer", is_active=True,
                    password_hash=hash_password("demo-pass-123456"))
        db_session.add(user)
        db_session.commit()
    settings_service.set_value(db_session, "demo_login_email", "demo@ayat.local")
    settings_service.set_value(db_session, "demo_login_password", "demo-pass-123456")
    db_session.commit()
    token = client.post("/api/auth/login", json={"email": "demo@ayat.local", "password": "demo-pass-123456"}).json()["token"]
    return {"Authorization": f"Bearer {token}"}


def test_demo_account_cannot_upload_to_the_knowledge_base(client, admin_headers, db_session):
    headers = _demo_headers(client, db_session)
    response = client.post(
        "/api/kb/upload-batch",
        files=[("files", ("demo-note.txt", b"a document a visitor tried to add to the shared knowledge base", "text/plain"))],
        data={"category": "company_profile"},
        headers=headers,
    )
    assert response.status_code == 403
    assert "read-only" in response.json()["detail"]


def test_demo_account_cannot_start_research_or_delete_a_document(client, admin_headers, db_session):
    headers = _demo_headers(client, db_session)
    research = client.post("/api/research", json={"company_name": "Demo Co", "country": "Egypt", "depth": "quick"}, headers=headers)
    assert research.status_code == 403
    documents = client.get("/api/kb/documents", headers=admin_headers).json()["documents"]
    if documents:
        removed = client.delete(f"/api/kb/documents/{documents[0]['id']}", headers=headers)
        assert removed.status_code == 403


def test_demo_account_cannot_change_its_password_or_profile(client, db_session):
    headers = _demo_headers(client, db_session)
    assert client.post("/api/auth/change-password", json={"current_password": "demo-pass-123456",
                                                          "new_password": "another-pass-123456"},
                       headers=headers).status_code == 403
    assert client.patch("/api/auth/me", json={"full_name": "Someone Else"}, headers=headers).status_code == 403


def test_a_demo_account_left_writable_is_forced_back_to_viewer(db_session):
    user = db_session.query(User).filter(User.email == "demo@ayat.local").first()
    if user is None:
        user = User(email="demo@ayat.local", full_name="Demo Viewer", role="analyst", is_active=True,
                    password_hash=hash_password("demo-pass-123456"))
        db_session.add(user)
    else:
        user.role = "analyst"
    settings_service.set_value(db_session, "demo_login_email", "demo@ayat.local")
    db_session.commit()
    assert enforce_demo_read_only(db_session) is True
    db_session.refresh(user)
    assert user.role == "viewer"
    assert enforce_demo_read_only(db_session) is False
