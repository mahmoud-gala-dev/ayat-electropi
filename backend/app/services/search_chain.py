"""Which service finds a run's sources: Google Search grounding first, Tavily as the fallback.

Google grounding needs a billed Google project. When the project refuses it (no billing, a quota
refusal, a key or region refusal) the run continues on Tavily inside the same run instead of dying at
the first stage. A Tavily failure is never turned into an answer from the model's own memory: the run
blocks and says which step refused.
"""
from __future__ import annotations

from .gemini import ProviderAuthError, ProviderError, ProviderQuotaError

# Refusals that mean "grounding is not available to this project", not "the app is broken".
NOT_ENABLED_MARKERS = (
    "billing",
    "not enabled",
    "not supported",
    "unsupported",
    "permission",
    "free tier",
    "quota",
    "region",
    "country",
    "grounding",
)

GOOGLE_NOT_ENABLED = "google_not_enabled"
CHAIN_EXHAUSTED = "search_chain_exhausted"


def chain_for(preferred: str) -> list[str]:
    """Google first unless the caller asked for Tavily first; Tavily is always the fallback."""
    preferred = (preferred or "google").strip().lower()
    if preferred not in {"google", "tavily"}:
        preferred = "google"
    return [preferred] + [name for name in ("google", "tavily") if name != preferred]


def is_not_enabled(exc: Exception) -> bool:
    """True when the refusal is about the project's access to grounding, not about a bad request."""
    if isinstance(exc, (ProviderAuthError, ProviderQuotaError)):
        return True
    if not isinstance(exc, ProviderError):
        return False
    if exc.status in (400, 403, 404):
        return True
    text = str(exc).lower()
    return any(marker in text for marker in NOT_ENABLED_MARKERS)


def exhausted_message(google_error: Exception, tavily_error: Exception) -> str:
    """One sentence a person can act on when both services refused."""
    return (
        "Google Search grounding is not enabled on this Google project and the fallback search could "
        f"not run either ({tavily_error}). Add a Tavily API key in Settings and run the research again. "
        f"Google said: {google_error}"
    )
