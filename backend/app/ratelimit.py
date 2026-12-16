"""In-process sliding-window rate limiting.

Single-process limiter; production deployments with multiple workers should back this with
Redis (see docs/architecture.md). Keys are ``scope:client`` pairs.
"""
from __future__ import annotations

import time
from collections import defaultdict, deque

from fastapi import HTTPException, Request, status

from .config import settings

_WINDOWS: dict[str, deque[float]] = defaultdict(deque)


def hit(key: str, limit: int | None = None, window_seconds: int = 60) -> bool:
    limit = limit or settings.rate_limit_per_minute
    now = time.monotonic()
    bucket = _WINDOWS[key]
    while bucket and now - bucket[0] > window_seconds:
        bucket.popleft()
    if len(bucket) >= limit:
        return False
    bucket.append(now)
    return True


def rate_limit(request: Request, scope: str = "api", limit: int | None = None) -> None:
    client = request.client.host if request.client else "unknown"
    if not hit(f"{scope}:{client}", limit=limit):
        raise HTTPException(status_code=status.HTTP_429_TOO_MANY_REQUESTS, detail="Rate limit exceeded")


def reset() -> None:
    _WINDOWS.clear()
