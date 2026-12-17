"""Every generated sentence exists in Arabic and English, and the reader's language wins.

The language switch has to change the content, not only the chrome, and the Arabic has to be its own
sentence rather than the English one relabelled.
"""
from __future__ import annotations

from app.services.exports import _localize_tree, _pick


class _Row:
    def __init__(self, **kw):
        self.__dict__.update(kw)


def test_pick_returns_the_readers_language_and_falls_back_only_when_missing():
    assert _pick("English line", "سطر عربي", "ar") == "سطر عربي"
    assert _pick("English line", "سطر عربي", "en") == "English line"
    assert _pick("English line", "", "ar") == "English line"
    assert _pick("", "سطر عربي", "en") == "سطر عربي"


def test_localize_tree_swaps_the_language_and_keeps_the_other_beside_it():
    content = {
        "executive_overview": "Lipton operates in Egypt.",
        "executive_overview_ar": "تعمل ليبتون في مصر.",
        "why_prospect": ["Tea production in Alexandria"],
        "why_prospect_ar": ["إنتاج الشاي في الإسكندرية"],
        "confidence": {"level": "medium"},
    }
    arabic = _localize_tree(content, "ar")
    assert arabic["executive_overview"] == "تعمل ليبتون في مصر."
    assert arabic["executive_overview_other"] == "Lipton operates in Egypt."
    assert arabic["why_prospect"] == ["إنتاج الشاي في الإسكندرية"]
    assert arabic["confidence"] == {"level": "medium"}
    assert "executive_overview_ar" not in arabic

    english = _localize_tree(content, "en")
    assert english["executive_overview"] == "Lipton operates in Egypt."
    assert english["executive_overview_other"] == "تعمل ليبتون في مصر."


def test_claim_and_match_serializers_carry_both_languages():
    from app.serializers import claim as serialize_claim
    from app.serializers import match as serialize_match

    claim = serialize_claim(_Row(
        id="c1", category="identity", statement="Lipton is a tea brand.",
        statement_ar="ليبتون علامة تجارية للشاي.", claim_type="verified", confidence=0.9,
        source_url="https://example.com/a", source_id="s1", retrieved_at=None,
        validation_status="validated"))
    assert claim["statement"] == "Lipton is a tea brand."
    assert claim["statement_ar"] == "ليبتون علامة تجارية للشاي."

    match = serialize_match(_Row(
        id="m1", service="Predictive maintenance", document_id="d1", score=72.0, breakdown={},
        evidence=[], kb_refs=[], department="Operations", priority="high",
        rationale="Scored 72/100", rationale_ar="النتيجة 72/100", risks=[], missing_info=[],
        created_at=None))
    assert match["rationale_ar"] == "النتيجة 72/100"
