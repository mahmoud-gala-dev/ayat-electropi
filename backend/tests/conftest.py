"""Test configuration: isolated SQLite database and a seeded TestClient."""
from __future__ import annotations

import os
import tempfile

TMPDIR = tempfile.mkdtemp(prefix="ayat-tests-")
os.environ["APP_SECRET_KEY"] = "test-secret-key-0123456789abcdef"
os.environ["DATABASE_URL"] = f"sqlite:///{TMPDIR}/test.db"
os.environ["DATA_DIR"] = f"{TMPDIR}/data"
os.environ["WORKER_INLINE"] = "1"
os.environ["RATE_LIMIT_PER_MINUTE"] = "10000"
os.environ.pop("GEMINI_API_KEY", None)
os.environ.pop("SIGNALHIRE_API_KEY", None)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.main import app  # noqa: E402


@pytest.fixture(scope="session")
def client():
    with TestClient(app) as test_client:
        yield test_client


@pytest.fixture(scope="session")
def admin_headers(client):
    response = client.post("/api/auth/login", json={"email": "admin@ayat.local", "password": "AyatAdmin!2026"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}


@pytest.fixture(scope="session")
def analyst_headers(client):
    response = client.post("/api/auth/login", json={"email": "analyst@ayat.local", "password": "AyatAnalyst!2026"})
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}


@pytest.fixture()
def db_session():
    from app.db import SessionLocal

    session = SessionLocal()
    try:
        yield session
    finally:
        session.close()


@pytest.fixture(scope="session")
def completed_run(client, admin_headers):
    from tests.helpers import wait_for_run

    response = client.post(
        "/api/research",
        json={"company_name": "Vezeeta Health", "country": "Egypt",
              "website": "https://www.vezeeta.com", "depth": "quick"},
        headers=admin_headers,
    )
    assert response.status_code == 201, response.text
    run_id = response.json()["run"]["id"]
    return wait_for_run(client, admin_headers, run_id)
