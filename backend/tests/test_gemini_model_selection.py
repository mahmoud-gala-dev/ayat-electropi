"""The model picker has to survive Google retiring a model name.

These tests never call the network: they drive GeminiClient with a fake transport that answers like
the real API does when a model has been withdrawn for new accounts.
"""
from __future__ import annotations

import pytest

from app.services import gemini


class FakeClient(gemini.GeminiClient):
    def __init__(self, models: list[str], *, reject: set[str] | None = None):
        super().__init__("test-key-not-real", model=models[0])
        self._models = models
        self._reject = reject or set()
        self.calls: list[str] = []

    def list_models(self, *, refresh: bool = False):  # noqa: D401 - simple stub
        return [{"name": name, "display_name": name} for name in self._models]

    def _request(self, method, path, payload=None, params=None):
        if method == "GET":
            return {"models": [{"name": f"models/{name}", "supportedGenerationMethods": ["generateContent"]} for name in self._models]}
        model = path.split("models/")[1].split(":")[0]
        self.calls.append(model)
        if model in self._reject:
            raise gemini.ProviderError(
                f"Gemini error 404: This model models/{model} is no longer available to new users. "
                "Please update your code to use models/gemini-3.5-flash.",
                status=502,
            )
        return {
            "candidates": [{"content": {"parts": [{"text": '{"ok": true}'}]}, "finishReason": "STOP"}],
            "usageMetadata": {"promptTokenCount": 5, "candidatesTokenCount": 2},
        }


def test_a_retired_stored_model_is_replaced_before_the_call():
    client = FakeClient(["gemini-3.8-flash", "gemini-flash-latest", "gemini-2.5-flash"])
    client.model = "gemini-2.0-flash"  # retired, and absent from the account's list

    resolved = client.ensure_model()

    assert resolved != "gemini-2.0-flash"
    assert resolved in {"gemini-3.8-flash", "gemini-flash-latest", "gemini-2.5-flash"}
    assert "not available" in client.model_note
    assert "Settings" in client.model_note


def test_a_model_the_list_still_shows_but_the_api_rejects_is_swapped_and_retried():
    # The models endpoint keeps advertising a model the account can no longer call, which is exactly
    # how gemini-2.5-flash-lite behaved. The call itself has to drive the fallback.
    client = FakeClient(["gemini-2.5-flash-lite", "gemini-3.5-flash-lite", "gemini-flash-latest"],
                        reject={"gemini-2.5-flash-lite"})

    result = client.generate("hello", tools=False)

    assert result["text"] == '{"ok": true}'
    assert client.calls[0] == "gemini-2.5-flash-lite"
    assert client.model != "gemini-2.5-flash-lite"
    assert client.calls[-1] == client.model
    assert "gemini-2.5-flash-lite" in client.model_note


def test_every_model_rejected_surfaces_one_clear_error():
    client = FakeClient(["gemini-2.5-flash-lite", "gemini-3.5-flash-lite"],
                        reject={"gemini-2.5-flash-lite", "gemini-3.5-flash-lite"})

    with pytest.raises(gemini.ProviderError) as error:
        client.generate("hello", tools=False)

    message = str(error.value)
    assert "rejected" in message.lower()
    assert len(set(client.calls)) == len(client.calls), "a model must never be tried twice"


def test_the_default_model_is_a_current_alias():
    # A fresh install has to work without anyone touching the picker, so the default must be an
    # alias Google keeps pointing at the current release, not a version that will be retired.
    assert gemini.preferred_default(["gemini-2.5-flash", "gemini-flash-latest"]) == "gemini-flash-latest"
    assert gemini.preferred_default(["gemini-3.5-flash-lite"]) == "gemini-3.5-flash-lite"
    assert gemini.preferred_default([]) == ""


def test_non_text_models_stay_out_of_the_picker():
    assert gemini._is_text_model("gemini-flash-latest")
    assert not gemini._is_text_model("gemini-2.5-flash-preview-tts")
    assert not gemini._is_text_model("gemini-3.1-flash-image")
    assert not gemini._is_text_model("text-embedding-004")


class ThinkingClient(FakeClient):
    """Answers like a key whose model refuses one spelling of thinkingConfig."""

    def __init__(self, *, reject_budget: bool = True, reject_level: bool = False):
        super().__init__(["gemini-3.8-flash"])
        self.reject_budget = reject_budget
        self.reject_level = reject_level
        self.payloads: list[dict] = []

    def _request(self, method, path, payload=None, params=None):
        if method == "POST":
            self.payloads.append(payload)
            config = (payload or {}).get("generationConfig") or {}
            thinking = config.get("thinkingConfig") or {}
            if "thinkingBudget" in thinking and self.reject_budget:
                raise gemini.ProviderError(
                    "Gemini error 400: Invalid JSON payload received. Unknown name "
                    '"thinkingBudget" at generationConfig.thinkingConfig', status=400)
            if "thinkingLevel" in thinking and self.reject_level:
                raise gemini.ProviderError(
                    "Gemini error 400: thinkingLevel is not supported by this model", status=400)
        return super()._request(method, path, payload=payload, params=params)


def test_thinking_is_held_back_so_the_answer_has_room_to_finish():
    client = ThinkingClient(reject_budget=False)

    client.generate("hello", tools=True)

    config = client.payloads[0]["generationConfig"]
    assert config["thinkingConfig"] == {"thinkingBudget": 0}
    assert config["maxOutputTokens"] >= 6000


def test_an_unknown_thinking_spelling_falls_back_to_the_next_one():
    client = ThinkingClient(reject_budget=True, reject_level=False)

    result = client.generate("hello", tools=True)

    assert result["text"] == '{"ok": true}'
    spellings = [p["generationConfig"].get("thinkingConfig") for p in client.payloads]
    assert spellings[0] == {"thinkingBudget": 0}
    assert {"thinkingLevel": "low"} in spellings


def test_a_model_that_refuses_every_thinking_setting_is_called_without_one():
    client = ThinkingClient(reject_budget=True, reject_level=True)

    result = client.generate("hello", tools=True)

    assert result["text"] == '{"ok": true}'
    assert client.payloads[-1]["generationConfig"].get("thinkingConfig") is None
