"""Export center: standalone HTML, PDF, multi-sheet XLSX and structured JSON."""
from __future__ import annotations

import datetime as dt
import html
import json
import os
import re
from pathlib import Path
from typing import Optional

from sqlalchemy.orm import Session

from ..config import settings
from ..models import (
    Claim,
    Company,
    Contact,
    DecisionMaker,
    EmailDraft,
    Match,
    Report,
    ResearchRun,
    Source,
    Strategy,
)
from ..serializers import iso
from .taxonomy import CATEGORY_LABELS

FORMATS = ("html", "pdf", "xlsx", "docx", "json")
LOCALES = ("en", "ar")

FONT_PATH = Path(__file__).resolve().parent.parent / "assets" / "fonts" / "Amiri-Regular.ttf"


def _slug(text: str) -> str:
    cleaned = "".join(ch if ch.isalnum() else "-" for ch in (text or "company").strip().lower())
    return "-".join(part for part in cleaned.split("-") if part)[:40] or "company"


ARABIC_LETTERS = re.compile(r"[\u0600-\u06FF]")
LATIN_LETTERS = re.compile(r"[A-Za-z]")


def _written_in(text: str, locale: str) -> bool:
    """Whether this stored string is written in the report's language.

    The model writes one field per fact but not always in both languages, so a value has to be
    measured rather than assumed: a summary that is 80% Arabic belongs in the Arabic report and must
    never be printed in the English one. A company name or a URL inside a sentence is a few letters
    out of hundreds, so the threshold is loose.
    """
    body = str(text or "").strip()
    if not body:
        return False
    ar = len(ARABIC_LETTERS.findall(body))
    la = len(LATIN_LETTERS.findall(body))
    total = ar + la
    if not total:
        return False
    if locale == "ar":
        return ar / total >= 0.6
    return la / total >= 0.6


def _halves(text: str) -> list[str]:
    """The language halves of a value the model wrote as "Arabic / English" in one field."""
    parts = re.split(r"\s+/\s+|\n+", str(text or ""))
    return [part.strip() for part in parts if part.strip()]


def _summary_for(profile: dict, run_summary: str, locale: str) -> str:
    """The executive summary this language can print, or an empty string.

    A stored Arabic summary is not a substitute for an English one: the English report leaves the
    section out rather than print Arabic prose, and the Arabic report takes the Arabic summary that
    the run wrote when the profile has no translated copy.
    """
    company = (profile or {}).get("company", {}) or {}
    candidates = (
        [company.get("summary_ar"), profile.get("summary_ar"), run_summary]
        if locale == "ar"
        else [company.get("summary"), run_summary]
    )
    for candidate in candidates:
        for piece in [candidate] + _halves(candidate):
            if _written_in(piece, locale):
                return str(piece).strip()
    return ""


def _pick(pair_en: str, pair_ar: str, locale: str) -> str:
    """The requested language, falling back to the other one only when it was never written."""
    if locale == "ar":
        return (pair_ar or "").strip() or (pair_en or "")
    return (pair_en or "").strip() or (pair_ar or "")


def _localize_tree(value, locale: str):
    """Swap every `key_ar` into its key for this locale, keeping the other language beside it."""
    if isinstance(value, list):
        return [_localize_tree(item, locale) for item in value]
    if not isinstance(value, dict):
        return value
    out: dict = {}
    for key, item in value.items():
        if key.endswith("_ar"):
            continue
        localized = _localize_tree(item, locale)
        out[key] = localized
        other = value.get(f"{key}_ar")
        if not other:
            continue
        # A string swaps; a list of strings swaps item by item; an object list is left as it is.
        if isinstance(localized, str) and isinstance(other, str):
            out[key] = _pick(localized, other, locale)
            out[f"{key}_other"] = _pick(localized, other, "en" if locale == "ar" else "ar")
        elif isinstance(localized, list) and isinstance(other, list) \
                and all(isinstance(entry, str) for entry in localized + other):
            wanted, spare = (other, localized) if locale == "ar" else (localized, other)
            out[key] = wanted or spare
            out[f"{key}_other"] = spare
        elif isinstance(localized, (dict, list)) and type(localized) is type(other):
            # Object-valued fields (an opportunity, an objection, a list of them) swap the same way, or
            # the Arabic report would print the English object.
            wanted, spare = (other, localized) if locale == "ar" else (localized, other)
            out[key] = wanted or spare
            out[f"{key}_other"] = spare
    return out


def payload(db: Session, run: ResearchRun, *, include_contacts: bool = False, locale: str = "en") -> dict:
    company = db.get(Company, run.company_id)
    claims = db.query(Claim).filter(Claim.run_id == run.id).order_by(Claim.category, Claim.id).all()
    sources = db.query(Source).filter(Source.run_id == run.id).all()
    matches = db.query(Match).filter(Match.run_id == run.id).order_by(Match.score.desc()).all()
    makers = db.query(DecisionMaker).filter(DecisionMaker.run_id == run.id).order_by(
        DecisionMaker.relevance_score.desc()
    ).all()
    strategy = db.query(Strategy).filter(Strategy.run_id == run.id).order_by(Strategy.created_at.desc()).first()
    drafts = db.query(EmailDraft).filter(EmailDraft.run_id == run.id).all() if strategy else []
    contacts_by_maker: dict[str, list[Contact]] = {}
    if include_contacts:
        for contact in db.query(Contact).filter(Contact.run_id == run.id, Contact.deleted_at.is_(None)).all():
            contacts_by_maker.setdefault(contact.decision_maker_id, []).append(contact)

    grouped = []
    for category in CATEGORY_LABELS:
        items = [c for c in claims if c.category == category]
        if not items:
            continue
        grouped.append({
            "category": category,
            "label": CATEGORY_LABELS[category],
            "items": [
                {
                    "statement": _pick(c.statement, getattr(c, "statement_ar", "") or "", locale),
                    "statement_other": _pick(c.statement, getattr(c, "statement_ar", "") or "",
                                             "en" if locale == "ar" else "ar"),
                    "type": c.claim_type,
                    "confidence": c.confidence,
                    "source_url": c.source_url,
                    "validation_status": c.validation_status,
                    "retrieved_at": iso(c.retrieved_at),
                }
                for c in items
            ],
        })

    profile = run.profile or {}
    return {
        "meta": {
            "app": settings.app_name,
            "version": settings.app_version,
            "tagline": "From Company Intelligence to Sales Opportunities",
            "generated_at": dt.datetime.now(dt.timezone.utc).isoformat(),
            "locale": locale,
            "run_id": run.id,
            "depth": run.depth,
            "status": run.status,
            "model": run.model,
            "simulated": run.simulated,
            "grounding_used": run.grounding_used,
            "tokens_in": run.tokens_in or 0,
            "tokens_out": run.tokens_out or 0,
            "cost_usd": round(run.cost_usd or 0.0, 6),
            "score": run.score,
            "include_contacts": include_contacts,
        },
        "company": {
            "name": company.name if company else "",
            "canonical_name": (company.canonical_name if company else "") or (company.name if company else ""),
            "country": company.country if company else "",
            "website": company.website if company else "",
            "industry": company.industry if company else "",
            "identity_status": company.identity_status if company else "",
            "identity_notes": company.identity_notes if company else "",
            # Each language prints a summary written in that language, or none.
            "summary": _summary_for(profile, run.summary or "", locale),
        },
        "validation": profile.get("validation", {}),
        "claims": grouped,
        "sources": [
            {
                "url": s.url,
                "title": s.title,
                "domain": s.domain,
                "validation_status": s.validation_status,
                "grounded": s.grounded,
                "retrieved_at": iso(s.retrieved_at),
            }
            for s in sources
        ],
        "matches": [
            {
                "service": m.service,
                "score": m.score,
                "priority": m.priority,
                "department": m.department,
                "breakdown": m.breakdown or {},
                "evidence": m.evidence or [],
                "kb_refs": m.kb_refs or [],
                "risks": m.risks or [],
                "missing_info": m.missing_info or [],
                "rationale": _pick(m.rationale, getattr(m, "rationale_ar", "") or "", locale),
            }
            for m in matches
        ],
        "decision_makers": [
            {
                "role_title": m.role_title,
                "full_name": m.full_name,
                "department": m.department,
                "seniority": m.seniority,
                "verification_status": m.verification_status,
                "relevance_score": m.relevance_score,
                "profile_url": m.profile_url,
                "company_page_url": m.company_page_url,
                "contacts": [
                    {
                        "kind": c.kind,
                        "value": c.value,
                        "verification_status": c.verification_status,
                        "retention_until": iso(c.retention_until),
                    }
                    for c in contacts_by_maker.get(m.id, [])
                ],
            }
            for m in makers
        ],
        "strategy": (
            {
                "generated_by": strategy.generated_by,
                "model": strategy.model,
                "content": _localize_tree(strategy.content or {}, locale),
                "email_drafts": [
                    {
                        "to_role": d.to_role,
                        "subject": d.subject,
                        "body": d.body,
                        "language": d.language,
                        "status": d.status,
                    }
                    for d in drafts
                ],
            }
            if strategy
            else None
        ),
    }


def _read_bytes(path: Path) -> Optional[bytes]:
    try:
        return path.read_bytes()
    except OSError:
        return None


def render_bytes(db: Session, run: ResearchRun, *, fmt: str, locale: str = "en",
                 include_contacts: bool = False) -> bytes:
    """The same file generate() writes, returned as bytes.

    Used when a stored report's file is gone: the export is a pure function of the run, so it can be
    produced again instead of answering the download with an error.
    """
    if fmt not in FORMATS:
        raise ValueError(f"Unsupported export format: {fmt}")
    locale = locale if locale in LOCALES else "en"
    data = payload(db, run, include_contacts=include_contacts, locale=locale)
    if fmt == "json":
        return json.dumps(data, ensure_ascii=False, indent=2).encode("utf-8")
    if fmt == "html":
        return _html_document(data, locale).encode("utf-8")
    import tempfile

    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder) / f"export.{fmt}"
        if fmt == "xlsx":
            _write_xlsx(data, path, locale)
        elif fmt == "docx":
            from .docx_export import write_docx

            write_docx(data, path, locale)
        else:
            _write_pdf(data, path, locale)
        return path.read_bytes()


def generate(
    db: Session,
    *,
    run: ResearchRun,
    fmt: str,
    locale: str = "en",
    user_id: str = "",
    include_contacts: bool = False,
) -> Report:
    if fmt not in FORMATS:
        raise ValueError(f"Unsupported export format: {fmt}")
    locale = locale if locale in LOCALES else "en"
    settings.ensure_dirs()
    data = payload(db, run, include_contacts=include_contacts, locale=locale)
    company = db.get(Company, run.company_id)
    # A file he saves has to be recognisable later: the company, the day the run finished, the language.
    stamp = (run.finished_at or run.created_at or dt.datetime.utcnow()).strftime("%Y-%m-%d")
    base = f"ayat-{_slug(company.name if company else 'company')}-{stamp}-{locale}"
    filename = f"{base}.{fmt}"
    folder = settings.data_dir / "exports"
    if (folder / filename).exists():
        filename = f"{base}-{dt.datetime.utcnow().strftime('%H%M')}.{fmt}"
    suffix = 2
    while (folder / filename).exists():
        filename = f"{base}-{dt.datetime.utcnow().strftime('%H%M')}-{suffix}.{fmt}"
        suffix += 1
    path = folder / filename
    if fmt == "json":
        path.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    elif fmt == "html":
        path.write_text(_html_document(data, locale), encoding="utf-8")
    elif fmt == "xlsx":
        _write_xlsx(data, path, locale)
    elif fmt == "docx":
        from .docx_export import write_docx

        write_docx(data, path, locale)
    else:
        _write_pdf(data, path, locale)
    report = Report(
        run_id=run.id,
        company_id=run.company_id,
        format=fmt,
        locale=locale,
        filename=filename,
        path=str(path),
        data=_read_bytes(path),
        size_bytes=path.stat().st_size,
        created_by=user_id or run.created_by,
    )
    db.add(report)
    db.commit()
    db.refresh(report)
    return report


# --------------------------------------------------------------------------- HTML
CSS = """
:root{--bg:#080b1f;--panel:#101635;--panel2:#151c42;--line:rgba(255,255,255,.09);--text:#e8ebff;
--muted:#9aa3c7;--violet:#7c5cff;--cyan:#22d3ee;--pink:#f472b6;--ok:#34d399;--warn:#fbbf24;--bad:#f87171}
*{box-sizing:border-box}
body{margin:0;background:radial-gradient(1200px 600px at 20% -10%,#1b2560 0%,var(--bg) 55%);
color:var(--text);font-family:"Segoe UI",Inter,system-ui,-apple-system,"Noto Naskh Arabic",sans-serif;line-height:1.6}
.wrap{max-width:1080px;margin:0 auto;padding:32px 24px 64px}
header.top{display:flex;justify-content:space-between;align-items:center;gap:16px;flex-wrap:wrap;margin-bottom:28px}
.brand{display:flex;align-items:center;gap:12px}
.mark{width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg,var(--violet),var(--cyan));
display:grid;place-items:center;font-weight:800;font-size:20px;color:#fff}
h1{font-size:26px;margin:0}
.sub{color:var(--muted);font-size:13px}
.badge{display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;letter-spacing:.02em;
border:1px solid var(--line);background:rgba(255,255,255,.05)}
.badge.violet{background:rgba(124,92,255,.18);border-color:rgba(124,92,255,.5);color:#cfc4ff}
.badge.ok{background:rgba(52,211,153,.15);border-color:rgba(52,211,153,.4);color:#8ff0c8}
.badge.warn{background:rgba(251,191,36,.15);border-color:rgba(251,191,36,.4);color:#ffe08a}
.badge.bad{background:rgba(248,113,113,.15);border-color:rgba(248,113,113,.4);color:#ffb3b3}
.grid{display:grid;gap:16px}
.cols-4{grid-template-columns:repeat(auto-fit,minmax(180px,1fr))}
.cols-2{grid-template-columns:repeat(auto-fit,minmax(320px,1fr))}
.card{background:linear-gradient(180deg,var(--panel),var(--panel2));border:1px solid var(--line);border-radius:18px;padding:18px 20px}
.card h2{font-size:15px;margin:0 0 4px;letter-spacing:.01em}
.card h2 .en{display:block;font-size:11px;color:var(--muted);font-weight:500;letter-spacing:.06em;text-transform:uppercase}
.kpi{font-size:28px;font-weight:800;margin-top:8px}
.kpi small{font-size:12px;color:var(--muted);font-weight:500}
table{width:100%;border-collapse:collapse;font-size:13px}
th,td{padding:8px 10px;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}
th{color:var(--muted);font-weight:600;font-size:11px;text-transform:uppercase;letter-spacing:.06em}
a{color:#9db8ff;text-decoration:none;word-break:break-all}
a:hover{text-decoration:underline}
.bar{height:8px;border-radius:6px;background:rgba(255,255,255,.08);overflow:hidden}
.bar > span{display:block;height:100%;background:linear-gradient(90deg,var(--violet),var(--cyan))}
details{border:1px solid var(--line);border-radius:14px;padding:10px 14px;margin:10px 0;background:rgba(255,255,255,.02)}
summary{cursor:pointer;font-weight:600}
.muted{color:var(--muted)}
.small{font-size:12px}
.tag{font-size:10px;padding:2px 7px;border-radius:999px;border:1px solid var(--line);color:var(--muted)}
.tag.verified{color:#8ff0c8;border-color:rgba(52,211,153,.4)}
.tag.estimate{color:#ffe08a;border-color:rgba(251,191,36,.4)}
.tag.inference{color:#cfc4ff;border-color:rgba(124,92,255,.45)}
.tag.unavailable{color:#ffb3b3;border-color:rgba(248,113,113,.4)}
.banner{border:1px solid rgba(251,191,36,.45);background:rgba(251,191,36,.1);color:#ffe08a;border-radius:14px;padding:12px 16px;margin-bottom:20px;font-size:13px}
footer{margin-top:40px;color:var(--muted);font-size:12px;border-top:1px solid var(--line);padding-top:16px}
.lang-en .ar{display:none}.lang-ar .en-block{display:none}
.toggle{display:flex;gap:6px}
.toggle button{background:rgba(255,255,255,.06);border:1px solid var(--line);color:var(--text);border-radius:10px;
padding:6px 12px;font-size:12px;cursor:pointer}
.toggle button.active{background:linear-gradient(135deg,var(--violet),var(--cyan));border-color:transparent;color:#fff;font-weight:700}
@media print{body{background:#fff;color:#111}.card{background:#fff;border-color:#ddd}a{color:#1d4ed8}}
"""

JS = """
(function(){
  var root=document.documentElement;
  function set(lang){
    root.className = 'lang-'+lang;
    root.lang = lang;
    root.dir = lang==='ar' ? 'rtl' : 'ltr';
    document.querySelectorAll('.toggle button').forEach(function(b){
      b.classList.toggle('active', b.dataset.lang===lang);
    });
    try{localStorage.setItem('ayat-export-lang',lang)}catch(e){}
  }
  document.querySelectorAll('.toggle button').forEach(function(b){
    b.addEventListener('click',function(){set(b.dataset.lang)});
  });
  var saved='en';
  try{saved=localStorage.getItem('ayat-export-lang')||'en'}catch(e){}
  set(saved);
  document.querySelectorAll('[data-filter]').forEach(function(input){
    input.addEventListener('input',function(){
      var q=input.value.toLowerCase();
      document.querySelectorAll('[data-row]').forEach(function(row){
        row.style.display = row.dataset.row.toLowerCase().indexOf(q)>-1 ? '' : 'none';
      });
    });
  });
})();
"""


def _esc(value) -> str:
    return html.escape(str(value if value is not None else ""))


def _label(label: dict, key: str = "ar") -> str:
    return _esc(label.get(key, label.get("en", "")))


def _html_document(data: dict, locale: str) -> str:
    """The designed report: embedded faces, card sections, inline SVG drawn from the run's numbers."""
    from .report_html import render_report

    return render_report(data, locale)


def _html_document_legacy(data: dict, locale: str) -> str:
    meta = data["meta"]
    company = data["company"]
    validation = data.get("validation") or {}
    parts: list[str] = []
    parts.append("<!DOCTYPE html>")
    parts.append(f'<html lang="{locale}" dir="{"rtl" if locale == "ar" else "ltr"}">')
    parts.append("<head><meta charset='utf-8'>")
    parts.append("<meta name='viewport' content='width=device-width,initial-scale=1'>")
    parts.append(f"<title>{_esc(company['canonical_name'])} - Ayat ElectroPi</title>")
    parts.append(f"<style>{CSS}</style>")
    parts.append("</head><body>")
    parts.append("<div class='wrap'>")
    parts.append("<header class='top'>")
    parts.append("<div class='brand'><div class='mark'>A</div><div>")
    parts.append("<h1>آيات إلكتروبي <span class='muted'>| Ayat ElectroPi</span></h1>")
    parts.append("<div class='sub'>From Company Intelligence to Sales Opportunities</div></div></div>")
    parts.append("<div class='toggle'><button data-lang='en'>EN</button><button data-lang='ar'>عربي</button></div>")
    parts.append("</header>")

    if meta["simulated"]:
        parts.append(
            "<div class='banner'>⚠ This report was produced with the offline simulator "
            "(no Gemini API key configured). Every claim is labelled simulated and must not be used "
            "as verified market intelligence. | هذا التقرير ناتج عن المحاكي بدون مفتاح Gemini.</div>"
        )
    parts.append("<section class='grid cols-4' style='margin-bottom:18px'>")
    parts.append(f"<div class='card'><h2>الشركة<span class='en'>Company</span></h2><div class='kpi'>{_esc(company['canonical_name'])}</div>"
                 f"<div class='small muted'>{_esc(company['country'])} · {_esc(company['industry'])}</div></div>")
    parts.append(f"<div class='card'><h2>متوسط التطابق<span class='en'>Average match score</span></h2>"
                 f"<div class='kpi'>{_esc(meta.get('score') or 0)}<small> /100</small></div>"
                 f"<div class='bar'><span style='width:{min(100, float(meta.get('score') or 0))}%'></span></div></div>")
    parts.append(f"<div class='card'><h2>الأدلة<span class='en'>Evidence</span></h2>"
                 f"<div class='kpi'>{len(data['sources'])}<small> sources</small></div>"
                 f"<div class='small muted'>{validation.get('validated', 0)} validated · "
                 f"{validation.get('unverified', 0)} unverified · {validation.get('simulated', 0)} simulated</div></div>")
    parts.append(f"<div class='card'><h2>التكلفة<span class='en'>Research cost</span></h2>"
                 f"<div class='kpi'>${meta['cost_usd']}<small> · {meta['tokens_in'] + meta['tokens_out']} tokens</small></div>"
                 f"<div class='small muted'>{_esc(meta['depth'])} · {_esc(meta['status'])}</div></div>")
    parts.append("</section>")

    parts.append("<div class='card' style='margin-bottom:18px'><h2>ملخص تنفيذي<span class='en'>Executive overview</span></h2>")
    parts.append(f"<p>{_esc(company['summary']) or '—'}</p>")
    parts.append(f"<p class='small muted'>Identity: {_esc(company['identity_status'])} · {_esc(company['identity_notes'])}</p>")
    parts.append("</div>")

    if data["matches"]:
        parts.append("<div class='card' style='margin-bottom:18px'><h2>الفرص البيعية<span class='en'>Sales opportunities</span></h2>")
        parts.append("<table><thead><tr><th>Service</th><th>Score</th><th>Priority</th><th>Department</th><th>Why</th></tr></thead><tbody>")
        for match in data["matches"]:
            parts.append(
                "<tr>"
                f"<td>{_esc(match['service'])}</td>"
                f"<td><div class='bar' style='min-width:90px'><span style='width:{min(100, float(match['score'] or 0))}%'></span></div>"
                f"<span class='small'>{_esc(match['score'])}</span></td>"
                f"<td><span class='badge {'ok' if match['priority'] == 'high' else 'warn' if match['priority'] == 'medium' else ''}'>"
                f"{_esc(match['priority'])}</span></td>"
                f"<td>{_esc(match['department'])}</td>"
                f"<td class='small muted'>{_esc(match['rationale'])}</td>"
                "</tr>"
            )
        parts.append("</tbody></table></div>")

    if data["decision_makers"]:
        parts.append("<div class='card' style='margin-bottom:18px'><h2>جهات اتخاذ القرار<span class='en'>Decision makers</span></h2>")
        parts.append("<table><thead><tr><th>Role</th><th>Department</th><th>Seniority</th><th>Verification</th><th>Relevance</th></tr></thead><tbody>")
        for maker in data["decision_makers"]:
            parts.append(
                "<tr>"
                f"<td>{_esc(maker['role_title'])}</td><td>{_esc(maker['department'])}</td>"
                f"<td>{_esc(maker['seniority'])}</td><td>{_esc(maker['verification_status'])}</td>"
                f"<td>{_esc(maker['relevance_score'])}</td>"
                "</tr>"
            )
        parts.append("</tbody></table>")
        if not meta["include_contacts"]:
            parts.append("<p class='small muted'>Contact details are excluded from this export because contact-data access was not granted.</p>")
        parts.append("</div>")

    if data["strategy"]:
        strategy = data["strategy"]["content"]
        parts.append("<div class='card' style='margin-bottom:18px'><h2>الاستراتيجية البيعية<span class='en'>Sales strategy</span></h2>")
        parts.append(f"<p>{_esc(strategy.get('executive_overview', ''))}</p>")
        for key, label in (("why_prospect", "Why this company"), ("recommended_services", "Recommended services"),
                           ("target_departments", "Target departments"), ("conversation_starters", "Conversation starters"),
                           ("meeting_prep", "Meeting preparation"), ("follow_up", "Follow-up"), ("next_actions", "Next actions")):
            values = strategy.get(key) or []
            if not values:
                continue
            parts.append(f"<h3 class='small' style='margin:14px 0 6px'>{label}</h3><ul>")
            for value in values:
                parts.append(f"<li class='small'>{_esc(value)}</li>")
            parts.append("</ul>")
        objections = strategy.get("objections") or []
        if objections:
            parts.append("<h3 class='small' style='margin:14px 0 6px'>Objections</h3><table><tbody>")
            for item in objections:
                parts.append(f"<tr><td class='small'>{_esc(item.get('objection'))}</td><td class='small muted'>{_esc(item.get('response'))}</td></tr>")
            parts.append("</tbody></table>")
        drafts = data["strategy"]["email_drafts"]
        if drafts:
            parts.append("<h3 class='small' style='margin:14px 0 6px'>Email drafts (require human approval)</h3>")
            for draft in drafts:
                parts.append("<details><summary>" + _esc(draft["subject"]) + " · " + _esc(draft["status"]) + "</summary>")
                parts.append(f"<p class='small muted'>To role: {_esc(draft['to_role'])} · {_esc(draft['language'])}</p>")
                parts.append("<pre class='small' style='white-space:pre-wrap'>" + _esc(draft["body"]) + "</pre></details>")
        parts.append("</div>")

    if data["claims"]:
        parts.append("<div class='card' style='margin-bottom:18px'><h2>الأدلة حسب الفئة<span class='en'>Evidence by category</span></h2>")
        parts.append("<input data-filter placeholder='Filter claims…' style='width:100%;margin:10px 0;padding:10px;border-radius:10px;"
                     "border:1px solid rgba(255,255,255,.12);background:rgba(255,255,255,.04);color:inherit'>")
        for group in data["claims"]:
            parts.append(f"<details open><summary>{_label(group['label'])} · {_esc(group['label'].get('en'))} "
                         f"<span class='muted small'>({len(group['items'])})</span></summary>")
            parts.append("<table><tbody>")
            for item in group["items"]:
                parts.append("<tr data-row='" + _esc(item["statement"]) + "'>")
                parts.append(f"<td class='small'>{_esc(item['statement'])}</td>")
                parts.append(f"<td style='width:110px'><span class='tag {_esc(item['type'])}'>{_esc(item['type'])}</span></td>")
                parts.append(f"<td style='width:70px' class='small'>{_esc(round(float(item['confidence'] or 0), 2))}</td>")
                parts.append("<td style='width:220px' class='small'>" +
                             (f"<a href='{_esc(item['source_url'])}' rel='noopener noreferrer' target='_blank'>{_esc(item['source_url'])}</a>"
                              if item["source_url"] else "<span class='muted'>no source</span>") + "</td>")
                parts.append("</tr>")
            parts.append("</tbody></table></details>")
        parts.append("</div>")

    parts.append("<div class='card'><h2>المصادر<span class='en'>Sources</span></h2><table><thead><tr><th>URL</th><th>Title</th><th>Status</th><th>Retrieved</th></tr></thead><tbody>")
    for source in data["sources"]:
        parts.append("<tr data-row='" + _esc(source["url"]) + "'>"
                     f"<td class='small'><a href='{_esc(source['url'])}' target='_blank' rel='noopener noreferrer'>{_esc(source['url'])}</a></td>"
                     f"<td class='small'>{_esc(source['title'])}</td>"
                     f"<td class='small'>{_esc(source['validation_status'])}</td>"
                     f"<td class='small muted'>{_esc(source['retrieved_at'] or '')}</td></tr>")
    parts.append("</tbody></table></div>")

    parts.append(f"<footer>Generated {_esc(meta['generated_at'])} · Ayat ElectroPi v{_esc(meta['version'])} · "
                 f"model {_esc(meta['model'] or 'none')} · run {_esc(meta['run_id'])}<br>"
                 "Claims marked inference or estimate are analyst judgements, not verified facts. "
                 "All outbound communication requires human approval.</footer>")
    parts.append("</div>")
    parts.append(f"<script>{JS}</script>")
    parts.append("</body></html>")
    return "".join(parts)


# --------------------------------------------------------------------------- XLSX
XLSX_TEXT = {
    "ar": {
        "overview": "نظرة عامة", "claims": "الادعاءات", "sources": "المصادر", "matches": "المطابقات",
        "people": "جهات اتخاذ القرار", "contacts": "جهات الاتصال", "strategy": "الاستراتيجية",
        "drafts": "مسودات البريد",
        "company": "الشركة", "country": "الدولة", "website": "الموقع", "industry": "القطاع",
        "identity": "حالة الهوية", "summary": "الملخص", "run": "معرّف التشغيل", "depth": "العمق",
        "status": "الحالة", "simulated": "محاكاة", "grounding": "الاستناد", "model": "النموذج",
        "avg": "متوسط درجة الملاءمة", "tok_in": "رموز الدخل", "tok_out": "رموز الخرج",
        "cost": "التكلفة بالدولار", "validated": "ادعاءات موثّقة", "unverified": "ادعاءات غير مؤكدة",
        "sim_claims": "ادعاءات محاكاة", "generated": "تاريخ التوليد",
        "category": "الفئة", "statement": "الادعاء", "type": "النوع", "confidence": "الثقة",
        "validation": "التحقق", "url": "الرابط", "retrieved": "تاريخ السحب", "title": "العنوان",
        "domain": "النطاق", "grounded": "مستند",
        "service": "الخدمة", "score": "الدرجة", "priority": "الأولوية", "department": "القسم",
        "fit": "ملاءمة المتطلب", "evidence": "دليل القدرة", "reach": "الوصول إلى الإدارة",
        "commercial": "المؤشرات التجارية", "data_conf": "ثقة البيانات", "strategic": "الملاءمة الاستراتيجية",
        "rationale": "التبرير", "role": "الدور", "name": "الاسم", "seniority": "الأقدمية",
        "verification": "التحقق", "relevance": "الصلة", "profile": "رابط الملف",
        "kind": "النوع", "value": "القيمة", "retention": "الاحتفاظ حتى",
        "section": "القسم", "content": "المحتوى", "to_role": "الدور المستهدف", "subject": "الموضوع",
        "language": "اللغة", "body": "النص",
    },
    "en": {},
}


def _xlsx_label(key: str, locale: str) -> str:
    if locale == "ar":
        return XLSX_TEXT["ar"].get(key, key)
    return {
        "overview": "Overview", "claims": "Claims", "sources": "Sources", "matches": "Matches",
        "people": "Decision Makers", "contacts": "Contacts", "strategy": "Strategy",
        "drafts": "Email Drafts",
        "company": "Company", "country": "Country", "website": "Website", "industry": "Industry",
        "identity": "Identity status", "summary": "Summary", "run": "Run id", "depth": "Depth",
        "status": "Status", "simulated": "Simulated", "grounding": "Grounding used", "model": "Model",
        "avg": "Average match score", "tok_in": "Tokens in", "tok_out": "Tokens out",
        "cost": "Cost USD", "validated": "Validated claims", "unverified": "Unverified claims",
        "sim_claims": "Simulated claims", "generated": "Generated at",
        "category": "Category", "statement": "Statement", "type": "Type", "confidence": "Confidence",
        "validation": "Validation", "url": "URL", "retrieved": "Retrieved", "title": "Title",
        "domain": "Domain", "grounded": "Grounded",
        "service": "Service", "score": "Score", "priority": "Priority", "department": "Department",
        "fit": "Requirement fit", "evidence": "Capability evidence", "reach": "Department reachability",
        "commercial": "Commercial signals", "data_conf": "Data confidence", "strategic": "Strategic fit",
        "rationale": "Rationale", "role": "Role", "name": "Name", "seniority": "Seniority",
        "verification": "Verification", "relevance": "Relevance", "profile": "Profile URL",
        "kind": "Kind", "value": "Value", "retention": "Retention until",
        "section": "Section", "content": "Content", "to_role": "To role", "subject": "Subject",
        "language": "Language", "body": "Body",
    }.get(key, key)


def _write_xlsx(data: dict, path: Path, locale: str = "en") -> None:
    import openpyxl
    from openpyxl.styles import Alignment, Font, PatternFill
    from openpyxl.utils import get_column_letter
    from . import report_html as rh

    label = lambda key: _xlsx_label(key, locale)  # noqa: E731
    workbook = openpyxl.Workbook()
    header_fill = PatternFill("solid", fgColor="1B2560")
    header_font = Font(color="FFFFFF", bold=True)

    def sheet(title: str, headers: list[str], rows: list[list]):
        worksheet = workbook.create_sheet(title)
        worksheet.append(headers)
        for cell in worksheet[1]:
            cell.fill = header_fill
            cell.font = header_font
            cell.alignment = Alignment(vertical="center")
        for row in rows:
            worksheet.append(row)
        for index, header in enumerate(headers, start=1):
            width = max([len(str(header))] + [len(str(r[index - 1])) for r in rows if index - 1 < len(r)]) + 2
            worksheet.column_dimensions[get_column_letter(index)].width = min(70, max(12, width))
        worksheet.freeze_panes = "A2"
        worksheet.auto_filter.ref = worksheet.dimensions
        return worksheet

    overview = workbook.active
    overview.title = label("overview")
    meta = data["meta"]
    company = data["company"]
    validation = data.get("validation") or {}
    overview_rows = [
        [label("company"), company["canonical_name"]],
        [label("country"), company["country"]],
        [label("website"), company["website"]],
        [label("industry"), rh._industry(company["industry"], locale)],
        [label("identity"), company["identity_status"]],
        [label("summary"), company["summary"]],
        [label("run"), meta["run_id"]],
        [label("depth"), meta["depth"]],
        [label("status"), rh._status_word(meta["status"], locale)],
        [label("simulated"), meta["simulated"]],
        [label("grounding"), meta["grounding_used"]],
        [label("model"), meta["model"]],
        [label("avg"), meta["score"]],
        [label("tok_in"), meta["tokens_in"]],
        [label("tok_out"), meta["tokens_out"]],
        [label("cost"), meta["cost_usd"]],
        [label("validated"), validation.get("validated", 0)],
        [label("unverified"), validation.get("unverified", 0)],
        [label("sim_claims"), validation.get("simulated", 0)],
        [label("generated"), meta["generated_at"]],
    ]
    for row in overview_rows:
        overview.append(row)
    overview.column_dimensions["A"].width = 26
    overview.column_dimensions["B"].width = 90

    claim_rows = []
    for group in data["claims"]:
        for item in group["items"]:
            if not rh._fits(item["statement"], locale):
                continue
            claim_rows.append([group["category"], item["statement"], item["type"], item["confidence"],
                               rh._verification_word(item["validation_status"], locale), item["source_url"],
                               item["retrieved_at"]])
    sheet(label("claims"), [label("category"), label("statement"), label("type"), label("confidence"),
                            label("validation"), label("url"), label("retrieved")], claim_rows)
    sheet(label("sources"), [label("url"), label("title"), label("domain"), label("validation"),
                             label("grounded"), label("retrieved")],
          [[s["url"], s["title"], s["domain"], rh._verification_word(s["validation_status"], locale),
            s["grounded"], s["retrieved_at"]] for s in data["sources"]])
    sheet(label("matches"), [label("service"), label("score"), label("priority"), label("department"),
                             label("fit"), label("evidence"), label("reach"), label("commercial"),
                             label("data_conf"), label("strategic"), label("rationale")],
          [[rh._service(m["service"], locale), m["score"], rh._priority(m["priority"], locale)[1],
            rh._department(m["department"], locale),
            m["breakdown"].get("requirement_fit"), m["breakdown"].get("capability_evidence"),
            m["breakdown"].get("department_reachability"), m["breakdown"].get("commercial_signals"),
            m["breakdown"].get("data_confidence"), m["breakdown"].get("strategic_fit"), m["rationale"]]
           for m in data["matches"]])
    sheet(label("people"), [label("role"), label("name"), label("department"), label("seniority"),
                            label("verification"), label("relevance"), label("profile")],
          [[m["role_title"], m["full_name"], rh._department(m["department"], locale), m["seniority"],
            rh._verification_word(m["verification_status"], locale), m["relevance_score"], m["profile_url"]]
           for m in data["decision_makers"]])
    if meta["include_contacts"]:
        contact_rows = []
        for maker in data["decision_makers"]:
            for contact in maker.get("contacts", []):
                contact_rows.append([maker["role_title"], contact["kind"], contact["value"],
                                     contact["verification_status"], contact["retention_until"]])
        sheet(label("contacts"), [label("role"), label("kind"), label("value"), label("verification"),
                                  label("retention")], contact_rows)
    strategy = data["strategy"]["content"] if data["strategy"] else {}
    strategy_rows = []
    for key, value in strategy.items():
        if str(key).endswith("_ar") or str(key).endswith("_other"):
            continue
        heading = rh._strategy_label(str(key), locale)
        if isinstance(value, list):
            text = "\n".join(rh._strategy_entry_text(entry, locale) for entry in value)
        else:
            text = rh._strategy_entry_text(value, locale)
        strategy_rows.append([heading or str(key), text])
    sheet(label("strategy"), [label("section"), label("content")], strategy_rows)
    if data["strategy"]:
        sheet(label("drafts"), [label("to_role"), label("subject"), label("language"), label("status"),
                                label("body")],
              [[d["to_role"], d["subject"], d["language"], d["status"], d["body"]]
               for d in data["strategy"]["email_drafts"]
               if (d.get("language") or locale) == locale])
    workbook.save(path)


def _pdf_text(text: str, locale: str) -> str:
    if locale != "ar":
        return text or ""
    try:
        import arabic_reshaper
        from bidi.algorithm import get_display

        return get_display(arabic_reshaper.reshape(text or ""))
    except Exception:  # noqa: BLE001
        return text or ""


def _chromium_binary() -> str:
    """The headless browser that prints the designed report to PDF."""
    import os
    import shutil

    for candidate in (os.environ.get("AYAT_CHROMIUM", ""), "chromium", "chromium-browser",
                      "google-chrome", "chrome-headless-shell", "chrome"):
        if not candidate:
            continue
        found = shutil.which(candidate)
        if found:
            return found
    return ""


def _write_pdf(data: dict, path: Path, locale: str) -> None:
    """The designed report printed to PDF by a headless browser: one design, two outputs."""
    import subprocess
    import tempfile

    binary = _chromium_binary()
    if not binary:
        raise RuntimeError("A headless browser is needed to render the PDF export")
    html = _html_document(data, locale)
    with tempfile.TemporaryDirectory() as folder:
        source = Path(folder) / "report.html"
        source.write_text(html, encoding="utf-8")
        result = subprocess.run(
            [binary, "--headless", "--disable-gpu", "--no-sandbox", "--no-pdf-header-footer",
             f"--print-to-pdf={path}", source.as_uri()],
            capture_output=True, timeout=180,
        )
    if not path.exists() or path.stat().st_size == 0:
        detail = (result.stderr or b"").decode("utf-8", "ignore")[-400:]
        raise RuntimeError(f"PDF render failed: {detail}")
