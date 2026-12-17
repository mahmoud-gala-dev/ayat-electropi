"""A run whose Google grounding is refused continues on Tavily instead of blocking."""
from __future__ import annotations

import pytest

from app.services.gemini import ProviderError, ProviderQuotaError


class RefusingGoogleThenTavily:
    """Stands in for the Gemini client: the grounded call is refused, the Tavily path answers."""

    model = "fake-model"
    model_note = ""

    def __init__(self):
        self.calls: list[str] = []
        self.probes = 0

    def model_answers_without_tools(self) -> bool:
        self.probes += 1
        return True

    def research(self, name, country, website, depth="quick", preferences="", *,
                 search_provider="google", tavily_key="", tavily_max_results=8, instructions=""):
        self.calls.append(search_provider)
        if search_provider == "google":
            raise ProviderQuotaError(
                "Gemini quota or rate limit reached: You exceeded your current quota, please check "
                "your plan and billing details. (model fake-model)")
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


class RateLimitedChatModel:
    """A plain model rate limit: the search provider must not change because of it."""

    model = "fake-model"
    model_note = ""

    def __init__(self):
        self.calls: list[str] = []
        self.probes = 0

    def model_answers_without_tools(self) -> bool:
        self.probes += 1
        raise ProviderQuotaError("Gemini quota or rate limit reached (model fake-model)")

    def research(self, name, country, website, depth="quick", preferences="", *,
                 search_provider="google", tavily_key="", tavily_max_results=8, instructions=""):
        self.calls.append(search_provider)
        raise ProviderQuotaError("Gemini quota or rate limit reached (model fake-model)")


class RefusingBoth:
    model = "fake-model"
    model_note = ""

    def model_answers_without_tools(self) -> bool:
        return True

    def research(self, name, country, website, depth="quick", preferences="", *,
                 search_provider="google", tavily_key="", tavily_max_results=8, instructions=""):
        if search_provider == "google":
            raise ProviderQuotaError(
                "Gemini quota or rate limit reached: Google Search grounding is not supported")
        raise ProviderError(
            "No Tavily API key is stored. Add it in Settings, then run the research again.",
            code="missing_tavily_key")


def _start_run(client, admin_headers, name):
    from tests.helpers import wait_for_run

    created = client.post("/api/research",
                          json={"company_name": name, "country": "Egypt",
                                "website": "https://example.com", "depth": "quick"},
                          headers=admin_headers)
    assert created.status_code == 201, created.text
    return wait_for_run(client, admin_headers, created.json()["run"]["id"])


def test_run_continues_on_tavily_when_the_grounding_call_is_refused(client, admin_headers, monkeypatch):
    fake = RefusingGoogleThenTavily()
    monkeypatch.setattr("app.pipeline.build_client", lambda db: fake)
    run = _start_run(client, admin_headers, "Fallback Beverages")
    assert fake.calls[0] == "google"
    assert fake.calls[1] == "tavily"
    assert run["search_provider"] == "tavily"
    assert run["search_fallback"] == "google_not_enabled"


def test_a_chat_model_rate_limit_does_not_switch_the_search_provider(client, admin_headers, monkeypatch):
    fake = RateLimitedChatModel()
    monkeypatch.setattr("app.pipeline.build_client", lambda db: fake)
    run = _start_run(client, admin_headers, "Rate Limited Foods")
    assert fake.calls == ["google"], "the fallback must not fire on a model rate limit"
    assert fake.probes == 1, "the model was asked once without the search tool"
    assert run["status"] == "blocked"
    assert run["search_fallback"] in ("", None)
    assert "quota" in (run["error"] or "").lower()


def test_both_refused_blocks_the_run_and_names_the_fix(client, admin_headers, monkeypatch):
    monkeypatch.setattr("app.pipeline.build_client", lambda db: RefusingBoth())
    run = _start_run(client, admin_headers, "Both Refused Ltd")
    assert run["status"] == "blocked"
    assert "not enabled" in (run["error"] or "")
    assert "Tavily API key" in (run["error"] or "")
