"""Which service finds a run's sources: Google Search grounding first, Tavily as the fallback.

Google grounding needs a billed Google project. When the project refuses the grounding call itself
(no billing, the tool not enabled, a key or region refusal) the run continues on Tavily inside the
same run. The trigger is narrow on purpose: only the grounded search call can set it, and only when
the provider's own words name the search tool or the project's access to it. A quota refusal on the
chat model is not read as "grounding is not enabled"; that run fails on its own terms. A Tavily
failure is never turned into an answer from the model's own memory.
"""
from __future__ import annotations

from .gemini import ProviderError, _grounding_specific

GOOGLE_NOT_ENABLED = "google_not_enabled"
CHAIN_EXHAUSTED = "search_chain_exhausted"


def chain_for(preferred: str) -> list[str]:
    """Google first unless the caller asked for Tavily first; Tavily is always the fallback."""
    preferred = (preferred or "google").strip().lower()
    if preferred not in {"google", "tavily"}:
        preferred = "google"
    return [preferred] + [name for name in ("google", "tavily") if name != preferred]


def is_not_enabled(exc: Exception) -> bool:
    """True only when the grounded search call was refused for lack of access to grounding.

    The client sets `grounding_refused` when the call carried the search tool and the provider's
    message named the tool or the project's access to it. Nothing else qualifies, so a plain rate
    limit on the model blocks the run instead of quietly changing the search provider.
    """
    if not isinstance(exc, ProviderError):
        return False
    if getattr(exc, "grounding_refused", False):
        return True
    # A refusal that never reached the tool (the request itself was rejected) is still classified on
    # its own words, but only when they are about the search tool or access to it.
    return _grounding_specific(str(exc))


def exhausted_message(google_error: Exception, tavily_error: Exception) -> str:
    """One sentence a person can act on when both services refused."""
    return (
        "Google Search grounding is not enabled on this Google project and the fallback search could "
        f"not run either ({tavily_error}). Add a Tavily API key in Settings and run the research again. "
        f"Google said: {google_error}"
    )
