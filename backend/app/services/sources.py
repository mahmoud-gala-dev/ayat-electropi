"""Source normalisation, validation and de-duplication."""
from __future__ import annotations

from typing import Iterable, Optional
from urllib.parse import parse_qsl, urlencode, urlparse, urlunparse

TRACKING_PREFIXES = ("utm_", "gclid", "fbclid", "ref", "ref_src", "mc_cid", "mc_eid", "igshid")
AGGREGATORS = {
    "linkedin.com", "www.linkedin.com", "en.wikipedia.org", "wikipedia.org", "facebook.com",
    "twitter.com", "x.com", "youtube.com", "instagram.com", "bloomberg.com", "reuters.com",
    "crunchbase.com", "glassdoor.com", "indeed.com", "google.com", "news.google.com",
}


def normalize_url(url: str) -> str:
    if not url:
        return ""
    raw = url.strip()
    if not raw:
        return ""
    if raw.startswith("//"):
        raw = "https:" + raw
    parsed = urlparse(raw)
    if not parsed.scheme:
        parsed = urlparse("https://" + raw)
    scheme = parsed.scheme.lower()
    host = (parsed.hostname or "").lower()
    if host.startswith("www."):
        host = host[4:]
    port = ""
    if parsed.port and not ((scheme == "http" and parsed.port == 80) or (scheme == "https" and parsed.port == 443)):
        port = f":{parsed.port}"
    query = [(k, v) for k, v in parse_qsl(parsed.query, keep_blank_values=False)
             if not any(k.lower().startswith(p) for p in TRACKING_PREFIXES)]
    path = parsed.path or "/"
    if path != "/" and path.endswith("/"):
        path = path[:-1]
    return urlunparse((scheme, host + port, path, "", urlencode(query), ""))


def domain_of(url: str) -> str:
    host = (urlparse(normalize_url(url)).hostname or "").lower()
    return host[4:] if host.startswith("www.") else host


def is_public_http(url: str) -> bool:
    parsed = urlparse(url)
    if parsed.scheme not in {"http", "https"}:
        return False
    host = (parsed.hostname or "").lower()
    if not host or host in {"localhost", "127.0.0.1", "0.0.0.0"}:
        return False
    if host.startswith("10.") or host.startswith("192.168.") or host.startswith("169.254."):
        return False
    return True


def is_aggregator(url: str) -> bool:
    host = domain_of(url)
    return any(host == a or host.endswith("." + a) for a in AGGREGATORS)


def dedupe_sources(items: Iterable[dict]) -> list[dict]:
    seen: dict[str, dict] = {}
    for item in items:
        url = normalize_url(item.get("url", ""))
        if not url:
            continue
        if url not in seen:
            seen[url] = {**item, "normalized_url": url, "domain": domain_of(url)}
        else:
            existing = seen[url]
            if not existing.get("title") and item.get("title"):
                existing["title"] = item["title"]
            if item.get("snippet") and not existing.get("snippet"):
                existing["snippet"] = item["snippet"]
    return list(seen.values())


def validate_claim_url(claim_url: str, grounded_urls: set[str]) -> str:
    """Return a validation status for a claim's cited URL.

    ``validated`` only when the URL is present in the provider's grounding metadata for this
    request; otherwise the claim keeps its evidence but is marked ``unverified`` so it can never
    be counted as a verified fact.
    """
    normalized = normalize_url(claim_url)
    if not normalized:
        return "unverified"
    if not is_public_http(normalized):
        return "rejected"
    if normalized in grounded_urls:
        return "validated"
    # tolerate trailing path differences such as "/" vs "" and case in path
    for candidate in grounded_urls:
        if candidate.rstrip("/") == normalized.rstrip("/"):
            return "validated"
    return "unverified"


def claim_key(statement: str, url: str = "") -> str:
    import hashlib

    base = " ".join((statement or "").lower().split())
    return hashlib.sha256(f"{base}|{normalize_url(url)}".encode("utf-8")).hexdigest()[:40]
