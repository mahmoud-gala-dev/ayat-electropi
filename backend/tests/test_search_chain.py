"""Google grounding first, Tavily as the automatic fallback, and never a memory-only answer."""
from __future__ import annotations

from app.services import search_chain
from app.services.gemini import ProviderAuthError, ProviderError, ProviderQuotaError


def test_google_is_first_and_tavily_is_always_the_fallback():
    assert search_chain.chain_for("google") == ["google", "tavily"]
    assert search_chain.chain_for("") == ["google", "tavily"]
    assert search_chain.chain_for("tavily") == ["tavily", "google"]
    assert search_chain.chain_for("nonsense") == ["google", "tavily"]


def test_project_level_refusals_count_as_not_enabled():
    assert search_chain.is_not_enabled(ProviderAuthError("Gemini rejected the API key"))
    assert search_chain.is_not_enabled(ProviderQuotaError("Gemini quota or rate limit reached"))
    assert search_chain.is_not_enabled(
        ProviderError("Gemini error 400: Google Search grounding is not supported for this project"))
    assert search_chain.is_not_enabled(ProviderError("billing account required"))
    assert search_chain.is_not_enabled(ProviderError("grounding is not available in your country"))


def test_a_broken_request_is_not_treated_as_a_refusal():
    assert not search_chain.is_not_enabled(ProviderError("Model response was not valid JSON",
                                                         code="provider_bad_json"))
    assert not search_chain.is_not_enabled(ProviderError("Could not reach Gemini",
                                                         code="provider_network_error", status=504))
    assert not search_chain.is_not_enabled(ValueError("something else entirely"))


def test_exhausted_message_names_both_steps_and_the_fix():
    text = search_chain.exhausted_message(ProviderQuotaError("quota refused"),
                                          ProviderError("No Tavily API key is stored."))
    assert "not enabled" in text
    assert "Tavily API key" in text
    assert "quota refused" in text
