"""SignalHire REST integration.

Endpoints follow the provider's official documentation (docs.signalhire.com):
* ``GET  /api/v1/credits``                  remaining credits
* ``POST /api/v1/candidate/searchByQuery``  people search (brief profiles, no contacts)
* ``POST /api/v1/candidate/search``         person lookup, ``withoutWaterfall`` for a sync response
Auth uses the ``apikey`` header. Every response carries ``X-Credits-Left``.
"""
from __future__ import annotations

from typing import Any, Optional

import httpx

from ..config import settings

AUTH_HEADER = "apikey"


class SignalHireError(Exception):
    code = "signalhire_error"
    status = 502

    def __init__(self, message: str, *, code: Optional[str] = None, status: Optional[int] = None, credits_left: Optional[int] = None):
        super().__init__(message)
        if code:
            self.code = code
        if status:
            self.status = status
        self.credits_left = credits_left


class SignalHireClient:
    simulated = False

    def __init__(self, api_key: str, *, base_url: Optional[str] = None, timeout: float = 60.0):
        if not api_key:
            raise SignalHireError("SignalHire API key is not configured", code="signalhire_not_configured", status=412)
        self.api_key = api_key
        self.base_url = (base_url or settings.signalhire_base_url).rstrip("/")
        self.timeout = timeout

    def _request(self, method: str, path: str, payload: Optional[dict] = None, params: Optional[dict] = None):
        url = f"{self.base_url}/{path.lstrip('/')}"
        headers = {AUTH_HEADER: self.api_key, "Content-Type": "application/json", "Accept": "application/json"}
        try:
            with httpx.Client(timeout=self.timeout) as client:
                response = client.request(method, url, json=payload, params=params, headers=headers)
        except httpx.HTTPError as exc:
            raise SignalHireError(f"SignalHire request failed: {exc}", code="signalhire_network_error", status=504) from exc
        credits_left = response.headers.get("X-Credits-Left")
        credits = int(credits_left) if credits_left and credits_left.isdigit() else None
        if response.status_code == 401:
            raise SignalHireError("SignalHire rejected the API key", code="signalhire_auth_failed", status=401, credits_left=credits)
        if response.status_code == 402:
            raise SignalHireError("SignalHire credits are exhausted", code="signalhire_no_credits", status=402, credits_left=credits)
        if response.status_code == 429:
            raise SignalHireError("SignalHire rate limit exceeded", code="signalhire_rate_limited", status=429, credits_left=credits)
        if response.status_code in (422, 406, 404):
            raise SignalHireError(f"SignalHire rejected the request ({response.status_code})", code="signalhire_bad_request", status=422, credits_left=credits)
        if response.status_code >= 500:
            raise SignalHireError("SignalHire server error", code="signalhire_server_error", status=502, credits_left=credits)
        try:
            data = response.json() if response.content else {}
        except ValueError:
            data = {"raw": response.text[:500]}
        return data, credits

    # ------------------------------------------------------------------ probes
    def credits(self) -> dict:
        data, credits_left = self._request("GET", "credits")
        value = data.get("credits", credits_left)
        return {"ok": True, "credits": value, "credits_left_header": credits_left}

    def test_connection(self) -> dict:
        result = self.credits()
        return {
            "ok": True,
            "provider": "signalhire",
            "credits": result.get("credits"),
            "message": f"Connected to SignalHire. Credits remaining: {result.get('credits')}",
        }

    # ------------------------------------------------------------------- search
    def search_people(self, *, company: str, titles: Optional[list[str]] = None,
                      location: Optional[str] = None, limit: int = 10) -> dict:
        payload: dict[str, Any] = {"currentCompany": company, "size": max(1, min(limit, 50))}
        if titles:
            payload["currentTitle"] = " OR ".join(titles)
        if location:
            payload["location"] = location
        data, credits_left = self._request("POST", "candidate/searchByQuery", payload)
        profiles = data.get("profiles") or data.get("items") or data.get("result") or []
        return {"profiles": profiles, "scroll_id": data.get("scrollId"), "credits_left": credits_left}

    def scroll(self, scroll_id: str) -> dict:
        data, credits_left = self._request("POST", "candidate/searchByQuery/scroll", {"scrollId": scroll_id})
        return {"profiles": data.get("profiles") or data.get("items") or [], "credits_left": credits_left}

    # --------------------------------------------------------------- enrichment
    def enrich(self, items: list[str]) -> dict:
        """Synchronous person lookup (``withoutWaterfall``) for up to 100 identifiers."""
        if not items:
            return {"candidates": [], "credits_left": None}
        payload = {"items": items[:100], "withoutWaterfall": True}
        data, credits_left = self._request("POST", "candidate/search", payload)
        candidates = data.get("candidates") or data.get("result") or []
        if isinstance(candidates, dict):
            candidates = [candidates]
        return {"candidates": candidates, "credits_left": credits_left, "request_id": data.get("requestId")}


class SimulatedSignalHire:
    """Offline stand-in: returns role placeholders and clearly-labelled simulated contacts."""

    simulated = True

    def __init__(self, reason: str = "No SignalHire API key configured"):
        self.reason = reason

    def credits(self) -> dict:
        return {"ok": False, "credits": None, "blocked": True, "reason": self.reason}

    def test_connection(self) -> dict:
        return {
            "ok": False,
            "provider": "signalhire",
            "status": "blocked",
            "message": f"{self.reason}. Live SignalHire verification is BLOCKED until a key is entered in Settings.",
        }

    def search_people(self, *, company: str, titles: Optional[list[str]] = None,
                      location: Optional[str] = None, limit: int = 10) -> dict:
        import hashlib

        slug = "".join(ch for ch in company.lower() if ch.isalnum())[:16] or "company"
        profiles = []
        for title in (titles or ["Operations Director", "Maintenance Manager"])[: max(1, min(limit, 5))]:
            token = hashlib.sha256(f"{company}:{title}".encode()).hexdigest()[:12]
            profiles.append({
                "uid": f"sim-{token}",
                "title": title,
                "company": company,
                "fullName": "",
                "location": location or "",
                "simulated": True,
            })
        return {"profiles": profiles, "scroll_id": None, "credits_left": None, "simulated": True}

    def enrich(self, items: list[str]) -> dict:
        import hashlib

        candidates = []
        for item in items[:100]:
            token = hashlib.sha256(item.encode()).hexdigest()[:10]
            candidates.append({
                "uid": item,
                "fullName": "",
                "emails": [{"email": f"contact.{token}@simulation.local", "type": "work", "status": "simulated"}],
                "phones": [],
                "simulated": True,
            })
        return {"candidates": candidates, "credits_left": None, "simulated": True}


def build_client(db) -> Any:
    from .settings_service import signalhire_key

    key = signalhire_key(db)
    if key:
        return SignalHireClient(key)
    return SimulatedSignalHire()


def status(db) -> dict:
    from .settings_service import signalhire_key, get_bool

    key = signalhire_key(db)
    return {
        "provider": "signalhire",
        "configured": bool(key),
        "requires_approval": get_bool(db, "signalhire_enrichment_requires_approval", True),
        "live_verification": "not_tested" if key else "blocked",
        "blocked_reason": "" if key else "No SignalHire API key configured",
        "coverage_note": "Contact coverage is never guaranteed; results depend on provider data.",
    }
