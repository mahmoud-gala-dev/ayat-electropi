"""Tavily as the research search provider: results in, sourced claims out, nothing invented."""
from __future__ import annotations

import json

from app.services import gemini as gemini_service
from app.services import tavily as tavily_service


HITS = [
    {"url": "https://www.lipton.com/about", "title": "About Lipton", "snippet": "Lipton is a tea brand owned by ekaterra."},
    {"url": "https://example.org/lipton-factory", "title": "Lipton factory", "snippet": "The factory runs three packaging lines."},
]


def test_search_parses_results_and_keeps_only_http_urls(monkeypatch):
    class Response:
        status_code = 200

        @staticmethod
        def json():
            return {"results": [
                {"url": "https://a.example/page", "title": "A", "content": "snippet a", "score": 0.9},
                {"url": "javascript:alert(1)", "title": "bad", "content": "x"},
                {"url": "", "title": "empty", "content": "y"},
            ]}

    monkeypatch.setattr(tavily_service.httpx, "post", lambda *a, **k: Response())
    hits = tavily_service.search("lipton tea", "key")
    assert [hit["url"] for hit in hits] == ["https://a.example/page"]
    assert hits[0]["snippet"] == "snippet a"


def test_search_without_a_key_says_what_to_do():
    try:
        tavily_service.search("anything", "")
    except tavily_service.TavilyError as exc:
        assert "Settings" in str(exc)
    else:
        raise AssertionError("a missing key must raise")


def test_search_maps_a_rejected_key_to_a_plain_sentence(monkeypatch):
    class Response:
        status_code = 401
        text = '{"detail":"Invalid API key"}'

        @staticmethod
        def json():
            return {}

    monkeypatch.setattr(tavily_service.httpx, "post", lambda *a, **k: Response())
    try:
        tavily_service.search("anything", "bad-key")
    except tavily_service.TavilyError as exc:
        assert "rejected the API key" in str(exc)
        assert "401" not in str(exc)
    else:
        raise AssertionError("a rejected key must raise")


def test_a_tavily_run_drops_claims_that_cite_a_url_the_search_never_returned(monkeypatch):
    payload = {
        "company": {"canonical_name": "Lipton Tea Company", "industry": "Beverages"},
        "sections": {
            "identity": [
                {"statement": "Lipton is a tea brand.", "source_url": "https://www.lipton.com/about",
                 "source_title": "About Lipton", "confidence": 0.9, "type": "verified"},
                {"statement": "Lipton has 400 factories.", "source_url": "https://invented.example/claim",
                 "source_title": "Nowhere", "confidence": 0.4, "type": "estimate"},
            ]
        },
        "decision_maker_roles": [{"role_title": "Plant manager", "department": "Operations", "seniority": "senior",
                                  "why_relevant": "Runs the lines", "source_url": ""}],
        "unavailable": [],
    }

    class Client(gemini_service.GeminiClient):
        def __init__(self):
            self.model = "gemini-flash-latest"
            self.grounding = False
            self.model_note = ""

        def generate(self, prompt, *, tools=True, temperature=0.2, max_tokens=6000):
            assert tools is False, "a searched run must not hand the model a search tool"
            assert "https://www.lipton.com/about" in prompt
            return {"text": json.dumps(payload), "grounding_chunks": [], "queries": [],
                    "tokens_in": 10, "tokens_out": 10, "finish_reason": "STOP"}

    monkeypatch.setattr(tavily_service, "search", lambda query, key, max_results=8: HITS)
    result = Client().research("Lipton Tea Company", "Egypt", "", "quick", "",
                               search_provider="tavily", tavily_key="key")
    urls = [claim["source_url"] for claim in result["claims"]]
    assert urls == ["https://www.lipton.com/about"]
    assert any(item.get("reason") == "no retrieved source supported this claim" for item in result["unavailable"])
    assert {chunk["url"] for chunk in result["grounding_chunks"]} == {hit["url"] for hit in HITS}


def test_a_tavily_run_with_no_results_says_so_instead_of_guessing(monkeypatch):
    class Client(gemini_service.GeminiClient):
        def __init__(self):
            self.model = "gemini-flash-latest"
            self.grounding = False
            self.model_note = ""

        def generate(self, *args, **kwargs):  # pragma: no cover - must never be reached
            raise AssertionError("no results means no model call")

    monkeypatch.setattr(tavily_service, "search", lambda query, key, max_results=8: [])
    result = Client().research("Nowhere Ltd", "", "", "quick", "", search_provider="tavily", tavily_key="key")
    assert result["claims"] == []
    assert result["unavailable"] and "no results" in result["unavailable"][0]["reason"]
