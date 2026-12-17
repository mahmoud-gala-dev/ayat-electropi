"""Google grounding first, Tavily as the automatic fallback, and never a memory-only answer."""
from __future__ import annotations

from app.services import search_chain
from app.services.gemini import ProviderAuthError, ProviderError, ProviderQuotaError


def test_google_is_first_and_tavily_is_always_the_fallback():
    assert search_chain.chain_for("google") == ["google", "tavily"]
    assert search_chain.chain_for("") == ["google", "tavily"]
    assert search_chain.chain_for("tavily") == ["tavily", "google"]
    assert search_chain.chain_for("nonsense") == ["google", "tavily"]


def test_a_refused_grounding_call_falls_back():
    refused = ProviderError("Gemini error 400: Google Search grounding is not supported for this project")
    assert search_chain.is_not_enabled(refused)

    quota = ProviderQuotaError("Gemini quota or rate limit reached: billing account required for grounding")
    assert search_chain.is_not_enabled(quota)

    flagged = ProviderAuthError("Gemini rejected the API key")
    flagged.grounding_refused = True
    assert search_chain.is_not_enabled(flagged)


def test_a_chat_model_rate_limit_does_not_change_the_provider():
    # The client marks a refusal as grounding-specific only when the grounded call itself refused.
    plain_quota = ProviderQuotaError("Gemini quota or rate limit reached (model gemini-3.8-flash)")
    plain_quota.grounding_refused = False
    assert not search_chain.is_not_enabled(plain_quota)

    auth = ProviderAuthError("Gemini rejected the API key")
    auth.grounding_refused = False
    assert not search_chain.is_not_enabled(auth)

    assert not search_chain.is_not_enabled(ProviderError("Model response was not valid JSON",
                                                         code="provider_bad_json"))
    assert not search_chain.is_not_enabled(ProviderError("Could not reach Gemini",
                                                         code="provider_network_error", status=504))
    assert not search_chain.is_not_enabled(ValueError("something else entirely"))


def test_exhausted_message_names_both_steps_and_the_fix():
    no_key = ProviderError("No Tavily API key is stored.")
    no_key.code = "missing_tavily_key"
    text = search_chain.exhausted_message(ProviderQuotaError("grounding refused"), no_key)
    assert "not enabled" in text
    assert "Tavily API key" in text
    assert "grounding refused" in text

    failed = search_chain.exhausted_message(ProviderError("Model response was not valid JSON"),
                                            ProviderError("Tavily request timed out"))
    assert "did not produce a usable grounded result" in failed
    assert "Tavily request timed out" in failed
    assert "own memory" in failed


def test_an_unreadable_or_ungrounded_google_answer_falls_back_too():
    # Anything that leaves the Google step without a usable grounded answer continues on Tavily.
    for code in ("provider_bad_json", "provider_truncated", "provider_ungrounded",
                 "provider_empty_response"):
        assert search_chain.google_step_failed(ProviderError("bad", code=code), _ModelFine())
    assert search_chain.google_step_failed(
        ProviderError("Gemini error 400: Google Search grounding is not supported"), _ModelFine())
    # A model that is out of quota is not a Google-step problem: Tavily would ask the same model.
    assert not search_chain.google_step_failed(
        ProviderQuotaError("Gemini quota or rate limit reached"), _ModelRefused())
    assert not search_chain.google_step_failed(ValueError("unrelated"), _ModelFine())


class _ModelFine:
    def model_answers_without_tools(self):
        return True


class _ModelRefused:
    def model_answers_without_tools(self):
        raise ProviderQuotaError("Gemini quota or rate limit reached")


def test_the_probe_decides_between_grounding_and_model_quota():
    ambiguous = ProviderQuotaError(
        "Gemini quota or rate limit reached: You exceeded your current quota, please check your plan "
        "and billing details.")
    assert search_chain.refusal_is_about_grounding(ambiguous, _ModelFine()) is True
    assert search_chain.refusal_is_about_grounding(ambiguous, _ModelRefused()) is False
