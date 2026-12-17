"""Reading the model's answer: the shapes a real grounded reply comes back in.

A run that has already done real work must not die because the reply carried a sentence of prose, a
code fence, a trailing comma, or was cut off one brace short.
"""
from __future__ import annotations

import pytest

from app.services.gemini import ProviderError, _extract_json


def test_plain_object():
    assert _extract_json('{"company": {"canonical_name": "Domty"}}')["company"]["canonical_name"] == "Domty"


def test_a_sentence_before_and_after_the_object():
    text = 'Here is what I found:\n{"ok": true, "claims": 3}\nLet me know if you need more.'
    assert _extract_json(text) == {"ok": True, "claims": 3}


def test_a_fenced_block():
    assert _extract_json('```json\n{"ok": true}\n```') == {"ok": True}


def test_a_trailing_comma():
    assert _extract_json('{"ok": true, "items": [1, 2,],}') == {"ok": True, "items": [1, 2]}


def test_an_answer_cut_off_mid_object_keeps_what_it_finished():
    text = '{"company": {"canonical_name": "Domty"}, "sections": {"identity": [{"statement": "Dairy"'
    parsed = _extract_json(text)
    assert parsed["company"]["canonical_name"] == "Domty"
    # The finished parts survive, and the half-written claim carries no source URL of its own, so
    # source validation can mark it rather than the whole run being thrown away.
    claim = parsed["sections"]["identity"][0]
    assert claim["statement"] == "Dairy"
    assert not claim.get("source_url")


def test_an_answer_cut_off_mid_string_closes_the_string():
    parsed = _extract_json('{"company": {"summary": "Domty makes dairy products in Egypt')
    assert parsed["company"]["summary"].startswith("Domty makes dairy")


def test_a_list_of_objects_is_read_as_its_first_object():
    assert _extract_json('[{"ok": true}]') == {"ok": True}


def test_an_answer_with_no_object_at_all_is_still_an_error():
    with pytest.raises(ProviderError) as caught:
        _extract_json("I could not find reliable information about this company.")
    assert caught.value.code == "provider_bad_json"
    assert "began" in str(caught.value)


def test_an_empty_answer_is_named_as_empty():
    with pytest.raises(ProviderError) as caught:
        _extract_json("")
    assert caught.value.code == "provider_empty_response"
