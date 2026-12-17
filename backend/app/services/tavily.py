"""Tavily web search as the research grounding source.

Google Search grounding needs a billed Google project; Tavily returns titled results with snippets on
a free tier, so the research pipeline can run without it. This module is only the search call: the
model still writes the claims, and every claim has to point at one of the URLs returned here.
"""
from __future__ import annotations

from typing import Optional
from urllib.parse import urlparse

import httpx

from .gemini import ProviderError, ProviderQuotaError

ENDPOINT = "https://api.tavily.com/search"
DEFAULT_RESULTS = 8


class TavilyError(ProviderError):
    """A search call that failed, with a message meant for the person reading the run."""


def _plain_error(status: int, body: str) -> str:
    text = (body or "").strip()
    lower = text.lower()
    if status == 401 or "invalid api key" in lower or "unauthorized" in lower:
        return "Tavily rejected the API key. Check the key in Settings."
    if status == 429 or "rate limit" in lower or "quota" in lower:
        return "Tavily is rate limiting this key. Wait a moment, or check the plan on Tavily."
    if status == 432 or "plan" in lower and "limit" in lower:
        return "The Tavily plan for this key has reached its limit."
    if status >= 500:
        return "Tavily returned a server error. Try the run again."
    if text:
        return f"Tavily search failed: {text[:300]}"
    return f"Tavily search failed with status {status}."


def search(query: str, api_key: str, *, max_results: int = DEFAULT_RESULTS, timeout: float = 30.0) -> list[dict]:
    """Return titled, URL-bearing results for one query. Raises TavilyError with a plain message."""
    if not (api_key or "").strip():
        raise TavilyError("No Tavily API key is stored. Add it in Settings, then run the research again.",
                          code="missing_tavily_key")
    if not (query or "").strip():
        return []
    payload = {
        "api_key": api_key.strip(),
        "query": query.strip(),
        "search_depth": "advanced",
        "max_results": max(1, min(int(max_results), 20)),
        "include_answer": False,
        "include_raw_content": False,
    }
    try:
        response = httpx.post(ENDPOINT, json=payload, timeout=timeout)
    except httpx.HTTPError as exc:
        raise TavilyError(f"Could not reach Tavily: {exc.__class__.__name__}", status=502) from exc
    if response.status_code == 429:
        raise ProviderQuotaError(_plain_error(response.status_code, response.text))
    if response.status_code >= 400:
        raise TavilyError(_plain_error(response.status_code, response.text), status=502)

    try:
        data = response.json()
    except ValueError as exc:
        raise TavilyError("Tavily returned a response that was not JSON.", status=502) from exc

    results: list[dict] = []
    for item in data.get("results") or []:
        url = str(item.get("url") or "").strip()
        if not url or urlparse(url).scheme not in {"http", "https"}:
            continue
        results.append({
            "url": url,
            "title": str(item.get("title") or "").strip(),
            "snippet": str(item.get("content") or "").strip(),
            "score": item.get("score"),
        })
    return results


def format_results_for_prompt(results: list[dict]) -> str:
    """The numbered source block the model is told to answer from, and to cite by URL."""
    lines = []
    for index, result in enumerate(results, start=1):
        lines.append(
            f"[{index}] {result['title'] or result['url']}\n"
            f"URL: {result['url']}\n"
            f"Snippet: {result['snippet'][:900]}"
        )
    return "\n\n".join(lines)


def allowed_urls(results: list[dict]) -> set[str]:
    return {result["url"].strip() for result in results if result.get("url")}


def pick_key(db) -> Optional[str]:
    """The stored Tavily key, decrypted, or None. Never logged, never returned to a client."""
    from . import settings_service

    value = settings_service.get(db, "tavily_api_key", "")
    return value or None


def status(db) -> dict:
    """What the Settings screen shows about the search provider, without ever exposing the key."""
    from . import settings_service

    key = settings_service.get(db, "tavily_api_key", "")
    provider = (settings_service.get(db, "research_search_provider", "tavily") or "tavily").strip().lower()
    message = "Tavily is ready" if key else "Add a Tavily API key to run research without Google billing"
    return {
        "configured": bool(key),
        "active": provider == "tavily",
        "provider": "tavily",
        "message": message,
        # The panel prints blocked_reason when a provider is not configured; keep both keys honest.
        "blocked_reason": "" if key else message,
    }
