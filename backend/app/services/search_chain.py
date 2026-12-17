"""Which service finds a run's sources: Google Search grounding first, Tavily as the fallback.

Google grounding needs a billed Google project. When the project refuses the grounding call itself
(no billing, the tool not enabled, a key or region refusal) the run continues on Tavily inside the
same run. The trigger is narrow on purpose: only the grounded search call can set it, and only when
the provider's own words name the search tool or the project's access to it. A quota refusal on the
chat model is not read as "grounding is not enabled"; that run fails on its own terms. A Tavily
failure is never turned into an answer from the model's own memory.
"""
from __future__ import annotations

from .gemini import ProviderAuthError, ProviderError, ProviderQuotaError, _grounding_specific

GOOGLE_NOT_ENABLED = "google_not_enabled"
GOOGLE_UNUSABLE = "google_unusable"
CHAIN_EXHAUSTED = "search_chain_exhausted"


def chain_for(preferred: str) -> list[str]:
    """Google first unless the caller asked for Tavily first; Tavily is always the fallback."""
    preferred = (preferred or "google").strip().lower()
    if preferred not in {"google", "tavily"}:
        preferred = "google"
    return [preferred] + [name for name in ("google", "tavily") if name != preferred]


def refusal_is_about_grounding(exc: Exception, client) -> bool:
    """Decide from evidence whether this refusal is about grounding or about the model itself.

    The provider uses one message for both, so the grounded call is re-asked without the search
    tool: if the model answers, the refusal was the project's access to grounding, and only then
    does the run continue on Tavily. If the model refuses too, the run fails on its own terms.
    """
    if not isinstance(exc, ProviderError):
        return False
    if getattr(exc, "code", "") in {
        "provider_bad_json", "provider_truncated", "provider_ungrounded", "provider_empty_response",
    }:
        # An unreadable or unsourced answer is not a statement about the project's access to
        # grounding, even when the words "Google Search grounding" appear in our own error text.
        return False
    if getattr(exc, "grounding_refused", False):
        return True
    if not (isinstance(exc, (ProviderQuotaError, ProviderAuthError))
            or _grounding_specific(str(exc))
            or exc.status in (400, 403, 404)):
        return False
    probe = getattr(client, "model_answers_without_tools", None)
    if probe is None:
        return False
    try:
        return bool(probe())
    except ProviderError:
        return False


def google_step_failed(exc: Exception, client) -> bool:
    """True when the Google step produced nothing usable, so the run should continue on Tavily.

    A refusal of grounding is the classic case. An answer that could not be read, an answer cut off
    before it closed, an empty response and an answer with no sources behind it are failures of the
    same step: none of them leaves a usable grounded result, and none of them should end the run
    while Tavily can still find the pages. A rate limit or an auth failure on the model itself is
    not covered here, because the Tavily path asks the same model to write the answer.
    """
    if not isinstance(exc, ProviderError):
        return False
    if getattr(exc, "code", "") in {
        "provider_bad_json", "provider_truncated", "provider_ungrounded", "provider_empty_response",
    }:
        return True
    return refusal_is_about_grounding(exc, client)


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


def exhausted_message(google_error: Exception, fallback_error: Exception) -> str:
    """One sentence a person can act on, naming whichever step actually failed."""
    if getattr(fallback_error, "code", "") == "missing_tavily_key":
        return (
            "Google Search grounding is not enabled on this Google project and no Tavily API key is "
            "stored, so the fallback could not run. Add a Tavily API key in Settings and run the "
            f"research again. Google said: {google_error}"
        )
    return (
        "The Google Search step did not produce a usable grounded result, and the fallback search "
        f"failed at its own step: {fallback_error}. Nothing was written from the model's own memory. "
        f"Google said: {google_error}"
    )
