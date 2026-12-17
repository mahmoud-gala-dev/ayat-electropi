"""Give a run that finished before the bilingual pipeline an Arabic version of its own content.

A run stores what the model wrote. Runs that finished before the pipeline asked for both languages
hold English only, so their Arabic report would be Arabic chrome around English lines. This module
writes the missing Arabic twin from the stored English text: the same facts, the same figures, the
same source URLs, written as Arabic rather than translated word for word. The English rows are left
exactly as they are.
"""
from __future__ import annotations

import logging
from typing import Iterable, Optional

from sqlalchemy.orm import Session

from ..models import Claim, DecisionMaker, EmailDraft, Match, Strategy
from . import gemini as gemini_service
from .labels import arabic_service_label, starts_arabic

logger = logging.getLogger("ayat.backfill")

BATCH = 20

INSTRUCTIONS = """You are translating a finished B2B research record into Arabic for an Arabic
business reader. Rules:
1. Write natural Arabic that a Saudi or Egyptian sales director would read, not a word-for-word
   translation.
2. Keep every number, date, company name, product name and URL exactly as it is.
3. Never add a fact, a source or a claim that is not in the input.
4. Return ONLY JSON, in the shape asked for, with one entry per input item and the same ids.
"""


def _client(db: Session):
    return gemini_service.build_client(db)


def _translate_pairs(client, pairs: list[tuple[str, str]], *, kind: str) -> dict[str, str]:
    """Translate (id, english) pairs and return {id: arabic}."""
    if not pairs:
        return {}
    payload = [{"id": key, "text": text} for key, text in pairs]
    prompt = (
        f"{INSTRUCTIONS}\nKind of text: {kind}.\n"
        "Return {\"items\": [{\"id\": string, \"ar\": string}]} for every input item.\n\n"
        f"INPUT:\n{gemini_service.json.dumps(payload, ensure_ascii=False)}"
    )
    try:
        result = client.generate(prompt, tools=False, temperature=0.2, max_tokens=8000)
        data = gemini_service._extract_json(result["text"])
    except gemini_service.ProviderError as exc:
        logger.warning("Arabic backfill translation failed (%s): %s", kind, exc)
        return {}
    out: dict[str, str] = {}
    for item in data.get("items") or []:
        if isinstance(item, dict) and item.get("id") and item.get("ar"):
            out[str(item["id"])] = str(item["ar"]).strip()
    return out



ENGLISH_INSTRUCTIONS = """You are translating a finished B2B research record into English for an
English business reader. Rules:
1. Write natural business English, not a word-for-word translation.
2. Keep every number, date, company name, product name and URL exactly as it is.
3. Never add a fact, a source or a claim that is not in the input.
4. Return ONLY JSON, in the shape asked for, with one entry per input item and the same ids.
"""


def _translate_to_english(client, pairs: list[tuple[str, str]], *, kind: str) -> dict[str, str]:
    """Translate (id, arabic) pairs and return {id: english}. Used to fill a missing English twin."""
    if not pairs:
        return {}
    payload = [{"id": key, "text": text} for key, text in pairs]
    prompt = (
        f"{ENGLISH_INSTRUCTIONS}\nKind of text: {kind}.\n"
        "Return {\"items\": [{\"id\": string, \"en\": string}]} for every input item.\n\n"
        f"INPUT:\n{gemini_service.json.dumps(payload, ensure_ascii=False)}"
    )
    try:
        result = client.generate(prompt, tools=False, temperature=0.2, max_tokens=8000)
        data = gemini_service._extract_json(result["text"])
    except gemini_service.ProviderError as exc:
        logger.warning("English backfill translation failed (%s): %s", kind, exc)
        return {}
    out: dict[str, str] = {}
    for item in data.get("items") or []:
        if isinstance(item, dict) and item.get("id") and item.get("en"):
            out[str(item["id"])] = str(item["en"]).strip()
    return out


def _chunks(items: list, size: int = BATCH) -> Iterable[list]:
    for start in range(0, len(items), size):
        yield items[start:start + size]


def backfill_run(db: Session, run, *, client=None) -> dict:
    """Write the Arabic twin of one run's stored content. Returns what changed."""
    client = client or _client(db)
    changed = {"claims": 0, "decision_makers": 0, "strategy_fields": 0, "drafts": 0, "matches": 0, "summary": 0, "english_fields": 0}

    # 1. claims
    claims = (db.query(Claim)
              .filter(Claim.run_id == run.id, (Claim.statement_ar.is_(None)) | (Claim.statement_ar == ""))
              .all())
    for batch in _chunks(claims):
        pairs = [(claim.id, claim.statement) for claim in batch]
        for claim_id, arabic in _translate_pairs(client, pairs, kind="one research claim per item").items():
            claim = next((row for row in batch if row.id == claim_id), None)
            if claim is not None and arabic:
                claim.statement_ar = arabic
                changed["claims"] += 1
        db.commit()

    # 2. decision makers: the title and the note
    makers = db.query(DecisionMaker).filter(DecisionMaker.run_id == run.id).all()
    for batch in _chunks(makers):
        pairs = []
        for maker in batch:
            if not maker.role_title_ar and maker.role_title:
                pairs.append((f"{maker.id}:title", maker.role_title))
            if not maker.relevance_notes_ar and maker.relevance_notes:
                pairs.append((f"{maker.id}:note", maker.relevance_notes))
        for key, arabic in _translate_pairs(client, pairs, kind="a job title or a short reason it matters").items():
            maker_id, _, field = key.partition(":")
            maker = next((row for row in batch if row.id == maker_id), None)
            if maker is None or not arabic:
                continue
            if field == "title":
                maker.role_title_ar = arabic[:200]
            else:
                maker.relevance_notes_ar = arabic
            changed["decision_makers"] += 1
        db.commit()

    # 3. the strategy payload: every string gets its Arabic twin beside it
    strategy = (db.query(Strategy).filter(Strategy.run_id == run.id)
                .order_by(Strategy.created_at.desc()).first())
    if strategy is not None and isinstance(strategy.content, dict):
        content = dict(strategy.content)
        pairs: list[tuple[str, str]] = []
        for key, value in content.items():
            if key.endswith("_ar"):
                continue
            if isinstance(value, str) and value.strip():
                pairs.append((key, value))
            elif isinstance(value, list) and value and all(isinstance(entry, str) for entry in value):
                pairs.append((key, " || ".join(value)))
        translated = _translate_pairs(client, pairs, kind="a sales strategy field; a list is joined with ||")
        for key, arabic in translated.items():
            original = content.get(key)
            if isinstance(original, list):
                content[f"{key}_ar"] = [part.strip() for part in arabic.split("||") if part.strip()]
            else:
                content[f"{key}_ar"] = arabic
            changed["strategy_fields"] += 1
        if changed["strategy_fields"]:
            strategy.content = content
            db.commit()

    # 4. outreach drafts: one Arabic row beside each English one
    for draft in db.query(EmailDraft).filter(EmailDraft.run_id == run.id, EmailDraft.language == "en").all():
        already = (db.query(EmailDraft)
                   .filter(EmailDraft.run_id == run.id, EmailDraft.language == "ar",
                           EmailDraft.to_role == draft.to_role).first())
        if already is not None:
            continue
        translated = _translate_pairs(
            client,
            [(f"{draft.id}:subject", draft.subject), (f"{draft.id}:body", draft.body)],
            kind="an outreach email subject or body")
        subject = translated.get(f"{draft.id}:subject", "")
        body = translated.get(f"{draft.id}:body", "")
        if not body:
            continue
        db.add(EmailDraft(run_id=run.id, strategy_id=draft.strategy_id, to_role=draft.to_role,
                          subject=subject or draft.subject, body=body, language="ar", status="draft"))
        changed["drafts"] += 1
    db.commit()

    # 4b. the company summary, so the Arabic report does not open with an English paragraph
    profile = dict(run.profile or {})
    if run.summary and not profile.get("summary_ar"):
        translated = _translate_pairs(client, [("summary", run.summary)], kind="a company summary")
        arabic_summary = translated.get("summary")
        if arabic_summary:
            profile["summary_ar"] = arabic_summary
            run.profile = profile
            changed["summary"] = 1
            db.commit()

    # 5. the matching rationale, rebuilt from the same stored numbers
    for match in db.query(Match).filter(Match.run_id == run.id).all():
        # A rationale written before the Arabic service name existed opens with an English title, so
        # it is rebuilt even though it is not empty.
        if getattr(match, "rationale_ar", "") and starts_arabic(match.rationale_ar):
            continue
        breakdown = match.breakdown or {}
        head = f"{arabic_service_label(match.service)}: النتيجة {round(match.score or 0)}/100"
        if breakdown:
            match.rationale_ar = (
                head + " — "
                f"ملاءمة الاحتياج {float(breakdown.get('requirement_fit', 0)):.2f}، "
                f"إثبات القدرة {float(breakdown.get('capability_evidence', 0)):.2f}، "
                f"الوصول إلى الإدارة {float(breakdown.get('department_reachability', 0)):.2f}، "
                f"المؤشرات التجارية {float(breakdown.get('commercial_signals', 0)):.2f}، "
                f"ثقة البيانات {float(breakdown.get('data_confidence', 0)):.2f}، "
                f"الملاءمة الاستراتيجية {float(breakdown.get('strategic_fit', 0)):.2f}."
            )
        else:
            # An older match stored the score without the per-axis breakdown. Say only what is stored.
            match.rationale_ar = head + "، ولا يتوفر تفصيل المحاور لهذه المطابقة."
        changed["matches"] += 1
    db.commit()

    # 6. the English side: a field the model wrote in Arabic gets its English twin, and the Arabic is
    # kept beside it instead of being overwritten. Both languages end up stored for every field.
    def is_arabic(text) -> bool:
        return bool(starts_arabic(text)) and any("\u0600" <= char <= "\u06FF" for char in str(text or ""))

    profile = dict(run.profile or {})
    if run.summary and is_arabic(run.summary):
        translated = _translate_to_english(client, [("summary", run.summary)], kind="a company summary")
        english_summary = translated.get("summary")
        if english_summary:
            profile["summary_ar"] = profile.get("summary_ar") or run.summary
            run.summary = english_summary
            run.profile = profile
            changed["english_fields"] = changed.get("english_fields", 0) + 1
            db.commit()

    strategy = (db.query(Strategy).filter(Strategy.run_id == run.id)
                .order_by(Strategy.created_at.desc()).first())
    if strategy is not None and isinstance(strategy.content, dict):
        content = dict(strategy.content)
        pairs = []
        for key, value in content.items():
            if str(key).endswith("_ar"):
                continue
            if isinstance(value, str) and is_arabic(value):
                pairs.append((key, value))
            elif isinstance(value, list) and value and all(isinstance(entry, str) for entry in value):
                if any(is_arabic(entry) for entry in value):
                    pairs.append((key, " || ".join(value)))
        translated = _translate_to_english(client, pairs, kind="a sales strategy field; a list is joined with ||")
        for key, english in translated.items():
            original = content.get(key)
            if isinstance(original, list):
                content[f"{key}_ar"] = content.get(f"{key}_ar") or original
                content[key] = [part.strip() for part in english.split("||") if part.strip()]
            else:
                content[f"{key}_ar"] = content.get(f"{key}_ar") or original
                content[key] = english
            changed["english_fields"] = changed.get("english_fields", 0) + 1
        if translated:
            strategy.content = content
            db.commit()

    makers = db.query(DecisionMaker).filter(DecisionMaker.run_id == run.id).all()
    pairs = [(maker.id, maker.role_title) for maker in makers if maker.role_title and is_arabic(maker.role_title)]
    for maker_id, english in _translate_to_english(client, pairs, kind="a job title").items():
        maker = next((row for row in makers if row.id == maker_id), None)
        if maker is None or not english:
            continue
        maker.role_title_ar = maker.role_title_ar or maker.role_title
        maker.role_title = english
        changed["english_fields"] = changed.get("english_fields", 0) + 1
    db.commit()
    return changed
