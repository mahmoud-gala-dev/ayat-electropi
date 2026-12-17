"""Encrypted application settings storage."""
from __future__ import annotations

from typing import Any, Optional

from sqlalchemy.orm import Session

from ..config import settings
from ..models import AppSetting
from ..security import decrypt_secret, encrypt_secret

SECRET_KEYS = {"gemini_api_key", "signalhire_api_key", "tavily_api_key", "demo_login_password"}

# The research instructions the user can edit in Settings. It is written into every research prompt
# as the analyst's own guidance; the output contract around it stays fixed so a run's result is still
# readable by the pipeline.
DEFAULT_RESEARCH_PROMPT = (
    "اعتمد أولاً على ما ينشره الموقع الرسمي للشركة وعلى الأخبار الحديثة، لا على الأدلة والمجمّعات. "
    "علّم أي رقم كتقدير عندما لا تذكره صفحة صراحةً، وقل بوضوح أي تصنيف لم تغطه المصادر بدلاً من ملء الفراغ. "
    "عند تعارض مصدرين استخدم الأحدث، واذكر السنة داخل العبارة إذا كانت المعلومة مرتبطة بزمن.\n"
    "Prioritise pages the company publishes itself and current news over directories and aggregators. "
    "Mark a figure as an estimate when no page states it directly, and say plainly which categories the "
    "sources did not cover instead of filling the gap. Prefer the most recent page when two sources "
    "disagree, and name the year in the statement when the fact is time-bound."
)

DEFAULTS: dict[str, Any] = {
    "demo_login_email": "demo@ayat.local",
    "gemini_model": settings.gemini_model_default,
    "gemini_embedding_model": settings.embedding_model_default,
    # Output size asked of the embedder. 768 keeps the vectors in the pgvector column built
    # for text-embedding-004, so swapping models does not rebuild the index.
    "gemini_embedding_dimensions": "768",
    "gemini_grounding_enabled": "true",
    # Which service is tried first for a run's sources. Tavily is always the automatic fallback:
    # see app/services/search_chain.py.
    "research_search_provider": "google",
    "tavily_max_results": "8",
    "gemini_price_in_per_mtok": "0.30",
    "gemini_price_out_per_mtok": "2.50",
    "cost_limit_usd_per_run": "2.00",
    "cost_limit_usd_per_month": "100.00",
    "default_depth": "quick",
    "signalhire_enrichment_requires_approval": "true",
    "signalhire_max_items_per_request": "100",
    "contact_retention_days": str(settings.retention_days_default),
    "ui_default_locale": "ar",
    "ui_default_theme": "dark",
    "company_brand_name": "ElectroPi",
    "export_template": "premium",
    "research_preferences": "prioritize verified sources; flag estimates explicitly",
    "research_prompt": DEFAULT_RESEARCH_PROMPT,
    "audit_retention_days": "365",
}


def _row(db: Session, key: str) -> Optional[AppSetting]:
    return db.get(AppSetting, key)


def get(db: Session, key: str, default: Any = None) -> str:
    row = _row(db, key)
    if row is None:
        return DEFAULTS.get(key, default if default is not None else "")
    if row.is_secret:
        return decrypt_secret(row.value)
    return row.value


def get_bool(db: Session, key: str, default: bool = False) -> bool:
    value = get(db, key, "true" if default else "false")
    return str(value).strip().lower() in {"1", "true", "yes", "on"}


def get_float(db: Session, key: str, default: float = 0.0) -> float:
    try:
        return float(get(db, key, str(default)) or default)
    except (TypeError, ValueError):
        return default


def get_int(db: Session, key: str, default: int = 0) -> int:
    try:
        return int(float(get(db, key, str(default)) or default))
    except (TypeError, ValueError):
        return default


def set_value(db: Session, key: str, value: str, *, secret: bool = False) -> None:
    row = _row(db, key)
    stored = encrypt_secret(value) if secret else str(value)
    if row is None:
        db.add(AppSetting(key=key, value=stored, is_secret=secret))
    else:
        row.value = stored
        row.is_secret = secret or row.is_secret
    db.commit()


def gemini_key(db: Session) -> str:
    return get(db, "gemini_api_key") or settings.gemini_api_key_env


def signalhire_key(db: Session) -> str:
    return get(db, "signalhire_api_key") or settings.signalhire_api_key_env


def seed_defaults(db: Session) -> None:
    for key, value in DEFAULTS.items():
        if _row(db, key) is None:
            db.add(AppSetting(key=key, value=value, is_secret=False))
    db.commit()


def public_snapshot(db: Session) -> dict[str, Any]:
    """Settings safe to return to the renderer: secrets are reported as booleans only."""
    snapshot: dict[str, Any] = {}
    for key in DEFAULTS:
        snapshot[key] = get(db, key)
    snapshot["research_prompt_default"] = DEFAULT_RESEARCH_PROMPT
    snapshot["gemini_api_key_set"] = bool(gemini_key(db))
    snapshot["gemini_api_key_source"] = (
        "database" if get(db, "gemini_api_key") else ("environment" if settings.gemini_api_key_env else "none")
    )
    snapshot["signalhire_api_key_set"] = bool(signalhire_key(db))
    snapshot["signalhire_api_key_source"] = (
        "database" if get(db, "signalhire_api_key") else ("environment" if settings.signalhire_api_key_env else "none")
    )
    return snapshot
