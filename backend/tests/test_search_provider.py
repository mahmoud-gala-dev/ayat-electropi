"""The app says which service searched, and the settings screen can read Tavily's own state."""
from __future__ import annotations


def test_integrations_status_includes_tavily(client, admin_headers):
    response = client.get("/api/integrations/status", headers=admin_headers)
    assert response.status_code == 200, response.text
    payload = response.json()
    assert {"gemini", "signalhire", "tavily"} <= set(payload)
    tavily = payload["tavily"]
    assert tavily["provider"] == "tavily"
    assert tavily["configured"] is False
    assert tavily["blocked_reason"], "an unconfigured provider must explain itself"
    assert "Tavily API key" in tavily["blocked_reason"]


def test_run_records_the_search_provider(client, admin_headers, completed_run):
    detail = client.get(f"/api/research/runs/{completed_run['id']}", headers=admin_headers)
    assert detail.status_code == 200, detail.text
    payload = detail.json()
    assert "search_provider" in payload
    assert payload["search_provider"] in {"tavily", "google", ""}
