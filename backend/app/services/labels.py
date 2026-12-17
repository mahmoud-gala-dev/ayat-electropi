"""Arabic names for the fixed offering titles, so no English title lands inside an Arabic sentence.

The knowledge base seeds a handful of offering titles in English, and the model may return any title
it likes. An Arabic matching rationale that opens with an English title breaks the Arabic screen, so
the Arabic sentence uses the Arabic name when it is known and a neutral Arabic word otherwise.
"""
from __future__ import annotations

import re

SERVICE_NAMES_AR: dict[str, str] = {
    "Competitive advantages": "المزايا التنافسية",
    "Technical capabilities": "القدرات التقنية",
    "Case study: multi-site maintenance programme": "دراسة حالة: برنامج صيانة لعدة مواقع",
    "ElectroPi products and services": "منتجات وخدمات ElectroPi",
    "ElectroPi company profile": "الملف التعريفي لشركة ElectroPi",
}

_STARTER_SUFFIX = re.compile(r"\s*\((?:starter content|starter|sample|demo)\)\s*$", re.I)
_ARABIC = re.compile(r"[\u0600-\u06FF]")


def strip_starter_marker(title: str | None) -> str:
    return _STARTER_SUFFIX.sub("", str(title or "")).strip()


def arabic_service_label(title: str | None) -> str:
    base = strip_starter_marker(title)
    return SERVICE_NAMES_AR.get(base) or "العرض"


def starts_arabic(text: str | None) -> bool:
    return bool(_ARABIC.search(str(text or "")[:2]))
