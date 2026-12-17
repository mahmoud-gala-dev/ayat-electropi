"""A run whose Google grounding is refused continues on Tavily instead of blocking."""
from __future__ import annotations

import pytest

from app.services.gemini import ProviderError, ProviderQuotaError


class RefusingGoogleThenTavily:
    """Stands in for the Gemini client: grounding refused, the Tavily path answers."""

    model = "fake-model"
    model_note = ""

    def __init__(self):
        self.calls: list[str] = []

    def research(self, name, country, website, depth="quick", preferences="", *,
                 search_provider="google", tavily_key="", tavily_max_results=8):
        self.calls.append(search_provider)
        if search_provider == "google":
            raise ProviderQuotaError("Gemini quota or rate limit reached (model fake-model)")
        return {
            "company": {"canonical_name": name, "industry": "Beverages"},
            "claims": [{"statement": f"{name} operates in Egypt.",
                        "source_url": "https://example.com/a", "source_title": "Example",
                        "confidence": 0.7, "type": "verified", "category": "company_overview"}],
            "sections": {"company_overview": []},
            "decision_maker_roles": [],
            "unavailable": [],
            "grounding_chunks": [{"url": "https://example.com/a", "title": "Example"}],
            "queries": ["tavily query"],
            "usage": {"tokens_in": 10, "tokens_out": 10},
            "simulated": False,
            "model": self.model,
            "model_note": "",
        }


class RefusingBoth:
    model = "fake-model"
    model_note = ""

    def research(self, name, country, website, depth="quick", preferences="", *,
                 search_provider="google", tavily_key="", tavily_max_results=8):
        if search_provider == "google":
            raise ProviderQuotaError("Gemini quota or rate limit reached")
        raise ProviderError(
            "No Tavily API key is stored. Add it in Settings, then run the research again.",
            code="missing_tavily_key")


@pytest.fixture()
def chain_client(monkeypatch):
    fake = RefusingGoogleThenTavily()
    monkeypatch.setattr("app.pipeline.build_client", lambda db: fake)
    return fake


def test_run_continues_on_tavily_when_google_grounding_is_refused(client, admin_headers, chain_client):
    from tests.helpers import wait_for_run

    created = client.post("/api/research",
                          json={"company_name": "Fallback Beverages", "country": "Egypt",
                                "website": "https://example.com", "depth": "quick"},
                          headers=admin_headers)
    assert created.status_code == 201, created.text
    run = wait_for_run(client, admin_headers, created.json()["run"]["id"])
    assert chain_client.calls[0] == "google"
    assert chain_client.calls[1] == "tavily"
    assert run["search_provider"] == "tavily"
    assert run["search_fallback"] == "google_not_enabled"


def test_both_refused_blocks_the_run_and_names_the_fix(client, admin_headers, monkeypatch):
    from tests.helpers import wait_for_run

    monkeypatch.setattr("app.pipeline.build_client", lambda db: RefusingBoth())
    created = client.post("/api/research",
                          json={"company_name": "Both Refused Ltd", "country": "Egypt",
                                "website": "https://example.com", "depth": "quick"},
                          headers=admin_headers)
    assert created.status_code == 201, created.text
    run = wait_for_run(client, admin_headers, created.json()["run"]["id"])
    assert run["status"] == "blocked"
    assert "not enabled" in (run["error"] or "")
    assert "Tavily API key" in (run["error"] or "")
