"""The research instructions the user edits in Settings must reach the model's prompt."""
from __future__ import annotations

import pytest

from app.services import gemini, settings_service


def test_settings_expose_the_prompt_and_its_default(client, admin_headers):
    snapshot = client.get("/api/settings", headers=admin_headers).json()
    assert snapshot["research_prompt"] == settings_service.DEFAULT_RESEARCH_PROMPT
    assert snapshot["research_prompt_default"] == settings_service.DEFAULT_RESEARCH_PROMPT


def test_an_edited_prompt_is_stored_and_can_be_restored(client, admin_headers):
    edited = "Answer only from the company's own site; never use a directory listing."
    response = client.put("/api/settings", json={"values": {"research_prompt": edited}}, headers=admin_headers)
    assert response.status_code == 200
    assert response.json()["research_prompt"] == edited
    assert client.get("/api/settings", headers=admin_headers).json()["research_prompt"] == edited

    restored = client.put(
        "/api/settings",
        json={"values": {"research_prompt": settings_service.DEFAULT_RESEARCH_PROMPT}},
        headers=admin_headers,
    )
    assert restored.json()["research_prompt"] == settings_service.DEFAULT_RESEARCH_PROMPT


def test_the_prompt_is_written_into_the_model_prompt():
    client = gemini.GeminiClient.__new__(gemini.GeminiClient)
    edited = "Only cite pages the company publishes itself."
    with_edit = client._research_prompt("Acme", "Egypt", "", ["identity"], "", part=1, parts=1,
                                        instructions=edited)
    without = client._research_prompt("Acme", "Egypt", "", ["identity"], "", part=1, parts=1)
    assert edited in with_edit
    assert "Analyst instructions" not in without


def test_an_unknown_setting_is_still_rejected(client, admin_headers):
    response = client.put("/api/settings", json={"values": {"not_a_setting": "x"}}, headers=admin_headers)
    assert response.status_code == 422
