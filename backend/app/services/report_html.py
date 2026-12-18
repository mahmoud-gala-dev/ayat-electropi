"""The exported HTML report, designed rather than dumped.

One self-contained file: the Arabic and Latin faces are embedded as base64, so it renders the same on
a machine that has none of them installed. The layout is a wider column with card sections, larger
type, an A4 print sheet that keeps charts whole, and inline SVG graphics drawn only from the run's own
numbers - every shape carries its value in text beside it.
"""
from __future__ import annotations

import base64
import re
import html
from pathlib import Path

FONT_DIR = Path(__file__).resolve().parent.parent / "assets" / "fonts"

TEXT = {
    "ar": {
        "brand": "آيات إلكتروبي",
        "tagline": "من ذكاء الشركات إلى الفرص البيعية",
        "report": "تقرير بحث وفرص بيعية",
        "company": "الشركة",
        "run_date": "تاريخ التشغيل",
        "status": "الحالة",
        "score": "درجة الملاءمة",
        "sources": "المصادر",
        "claims": "المعلومات",
        "summary": "الملخص التنفيذي",
        "opportunities": "الفرص البيعية",
        "leads": "المزايا المطابقة",
        "departments": "الأقسام المستهدفة",
        "people": "جهات اتخاذ القرار",
        "evidence": "الأدلة والمصادر",
        "strategy": "الاستراتيجية البيعية",
        "service": "الخدمة",
        "priority": "الأولوية",
        "department": "القسم",
        "why": "لماذا هذه الدرجة",
        "role": "الدور",
        "seniority": "الأقدمية",
        "verification": "التحقق",
        "relevance": "درجة الصلة",
        "link": "الرابط",
        "domain": "النطاق",
        "statement": "المعلومة",
        "confidence": "الثقة",
        "footer": "أُنشئ من السجلات المحفوظة فقط بواسطة آيات إلكتروبي",
        "generated": "وقت الإنشاء",
        "verified": "مؤكد",
        "estimate": "تقدير",
        "inference": "استنتاج",
        "unavailable": "غير متاح",
        "high": "أولوية عالية",
        "medium": "أولوية متوسطة",
        "low": "أولوية منخفضة",
        "per_department": "عدد المطابقات لكل قسم",
        "severity": "توزيع التحقق",
        "no_data": "لا توجد بيانات",
    },
    "en": {
        "brand": "Ayat ElectroPi",
        "tagline": "From company intelligence to sales opportunities",
        "report": "Research and opportunity report",
        "company": "Company",
        "run_date": "Run date",
        "status": "Status",
        "score": "Match score",
        "sources": "Sources",
        "claims": "Claims",
        "summary": "Executive summary",
        "opportunities": "Sales opportunities",
        "leads": "Matching offerings",
        "departments": "Target departments",
        "people": "Decision makers",
        "evidence": "Evidence and sources",
        "strategy": "Sales strategy",
        "service": "Offering",
        "priority": "Priority",
        "department": "Department",
        "why": "Why this score",
        "role": "Role",
        "seniority": "Seniority",
        "verification": "Verification",
        "relevance": "Relevance",
        "link": "Link",
        "domain": "Domain",
        "statement": "Statement",
        "confidence": "Confidence",
        "footer": "Generated from stored records only by Ayat ElectroPi",
        "generated": "Generated",
        "verified": "Verified",
        "estimate": "Estimate",
        "inference": "Inference",
        "unavailable": "Unavailable",
        "high": "High priority",
        "medium": "Medium priority",
        "low": "Low priority",
        "per_department": "Matches per department",
        "severity": "Verification mix",
        "no_data": "No data",
    },
}

STATUS = {
    "ar": {
        "queued": "في الانتظار", "running": "جاري", "completed": "اكتمل",
        "completed_with_warnings": "اكتمل مع ملاحظات", "blocked": "متوقف", "failed": "فشل", "canceled": "أُلغي",
    },
    "en": {
        "queued": "Queued", "running": "Running", "completed": "Completed",
        "completed_with_warnings": "Completed with warnings", "blocked": "Blocked", "failed": "Failed", "canceled": "Canceled",
    },
}

DEPARTMENTS_AR = {
    "operations": "العمليات", "maintenance": "الصيانة", "engineering": "الهندسة", "quality": "الجودة",
    "technology": "التقنية", "digital_transformation": "التحول الرقمي", "procurement": "المشتريات",
    "executive": "الإدارة العليا", "finance": "المالية", "hr": "الموارد البشرية",
}

SERVICES_AR = {
    "Competitive advantages": "المزايا التنافسية",
    "Technical capabilities": "القدرات التقنية",
    "Case study: multi-site maintenance programme": "دراسة حالة: برنامج صيانة لعدة مواقع",
    "ElectroPi products and services": "منتجات وخدمات ElectroPi",
    "ElectroPi company profile": "الملف التعريفي لشركة ElectroPi",
}


STRATEGY_LABELS = {
    "executive_overview": {"ar": "الملخص التنفيذي", "en": "Executive overview"},
    "why_prospect": {"ar": "لماذا هو عميل محتمل", "en": "Why this company"},
    "opportunities": {"ar": "الفرص المحددة", "en": "Opportunities"},
    "recommended_services": {"ar": "الخدمات المقترحة", "en": "Recommended services"},
    "target_departments": {"ar": "الأقسام المستهدفة", "en": "Target departments"},
    "conversation_starters": {"ar": "بدايات المحادثة", "en": "Conversation starters"},
    "meeting_prep": {"ar": "التحضير للاجتماع", "en": "Meeting prep"},
    "objections": {"ar": "الاعتراضات المتوقعة", "en": "Objections"},
    "follow_up": {"ar": "المتابعة", "en": "Follow up"},
    "next_actions": {"ar": "الخطوات التالية", "en": "Next actions"},
    "confidence": {"ar": "الثقة", "en": "Confidence"},
}


def _strategy_label(key: str, locale: str) -> str:
    entry = STRATEGY_LABELS.get(key)
    if entry:
        return entry["ar" if locale == "ar" else "en"]
    if locale == "ar":
        return ""
    return str(key).replace("_", " ")


LATIN_PAREN = re.compile(r"\s*[\(\[][^\)\]]*[A-Za-z][^\)\]]*[\)\]]")


def _drop_latin_brackets(text: str) -> str:
    """Remove a bracket that only repeats an English term inside Arabic prose.

    The Arabic document is Arabic: a term like "(changeovers)" is the English word for something the
    sentence already says in Arabic, so the bracket goes rather than the sentence being rewritten.
    Brackets holding a URL, a number or any Arabic are left exactly as they are.
    """
    def keep(match):
        body = match.group(0)
        if URL_RE.search(body) or ARABIC_CHARS.search(body) or re.search(r"\d", body):
            return body
        inner = body.strip().strip("()[]").strip()
        words = inner.split()
        # What stays: an acronym (CMMS, OEE, SAP), a brand with an inner capital (ElectroPi, PowerBI)
        # or a multi-word proper name (CVC Capital Partners). What goes: an English term the Arabic
        # sentence already says in Arabic, such as (changeovers), (On-premise) or (Mock-up).
        if words and all(word[:1].isupper() for word in words):
            if len(words) > 1:
                return body
            single = words[0]
            if single.isupper() or any(ch.isupper() for ch in single[1:]):
                return body
        return ""

    return LATIN_PAREN.sub(keep, text).strip()


def _strategy_entry_text(entry, locale: str) -> str:
    """One strategy list item as display text: dict entries carry title/detail or objection/response."""
    if isinstance(entry, str):
        text = entry
    elif isinstance(entry, dict):
        title = entry.get("title") or entry.get("objection") or entry.get("name") or ""
        detail = entry.get("detail") or entry.get("response") or entry.get("text") or ""
        if title and detail:
            return f"{_department(title, locale)}: {_department(detail, locale)}" if False else f"{title} — {detail}"
        text = title or detail
    else:
        text = str(entry)
    text = _department(text, locale) if _looks_like_enum(text) else text
    return _drop_latin_brackets(text) if locale == "ar" else text


def _looks_like_enum(text: str) -> bool:
    token = str(text or "").strip()
    return bool(token) and " " not in token and token.lower() in DEPARTMENTS_AR


ARABIC_CHARS = re.compile(r"[\u0600-\u06FF]")
LATIN_CHARS = re.compile(r"[A-Za-z]")
URL_RE = re.compile(r"https?://\S+")


def _fits(text, locale: str) -> bool:
    """Whether a stored string may appear in this language's report.

    The model sometimes writes one field in the other language. An English report must not carry an
    Arabic sentence, so such a field is left out rather than printed in the wrong language.
    """
    # A value fails when it is written entirely in the other language: an English sentence has no place
    # in the Arabic report and an Arabic one has none in the English report. Mixed text passes, because
    # that is how an Arabic sentence carrying a company name or a URL looks.
    body = str(text or "").strip()
    if not body:
        return False
    # A URL can carry Arabic in its path, which would make an English sentence look mixed. Measure the
    # prose only.
    prose = URL_RE.sub(" ", body)
    arabic = len(ARABIC_CHARS.findall(prose))
    latin = len(LATIN_CHARS.findall(prose))
    total = arabic + latin
    if not total:
        return True
    # Measured, not guessed: one stray letter is a company name, a majority is the wrong language.
    return (arabic / total >= 0.6) if locale == "ar" else (latin / total >= 0.6)


def _fit_text(text, locale: str) -> str:
    """The part of a stored value this language can print, or an empty string.

    Some stored fields hold both languages in one string, joined with a slash or a newline. That is
    not a wrong-language leak, it is two answers in one field, so each report takes its own half.
    """
    body = str(text or "").strip()
    if not body:
        return ""
    if _fits(body, locale):
        return body
    for piece in re.split(r"\s+/\s+|\n+", body):
        if _fits(piece, locale):
            return piece.strip()
    return ""


def esc(value) -> str:
    return html.escape(str(value if value is not None else ""))


def _font_face(family: str, filename: str, weight: str, ranges: str) -> str:
    path = FONT_DIR / filename
    if not path.exists():
        return ""
    encoded = base64.b64encode(path.read_bytes()).decode("ascii")
    return (
        "@font-face{font-family:'%s';font-style:normal;font-weight:%s;font-display:swap;"
        "src:url(data:font/woff2;base64,%s) format('woff2');unicode-range:%s}"
        % (family, weight, encoded, ranges)
    )


ARABIC_RANGE = "U+0600-06FF,U+0750-077F,U+0870-088E,U+0890-0891,U+0897-08E1,U+08E3-08FF,U+200C-200E,U+2010-2011,U+204F,U+2E41,U+FB50-FDFF,U+FE70-FE74,U+FE76-FEFC"
LATIN_RANGE = "U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD"


def font_css() -> str:
    """Both scripts in one family, inside the file itself, so no reader needs the font installed."""
    return "".join([
        _font_face("Cairo Report", "cairo-arabic.woff2", "200 1000", ARABIC_RANGE),
        _font_face("Cairo Report", "cairo-latin.woff2", "200 1000", LATIN_RANGE),
    ])


CSS = """
:root{
  --ink:#101322;--muted:#5b6280;--line:#e3e6f2;--panel:#ffffff;--panel2:#f6f7fc;
  --violet:#6a4cff;--cyan:#0e94b8;--ok:#0f9d63;--warn:#b4791a;--bad:#c0392b;
  --page:#eef0f8;--radius:18px;--shadow:0 10px 30px rgba(16,19,34,.06);
}
*{box-sizing:border-box}
html{-webkit-text-size-adjust:100%}
body{margin:0;background:var(--page);color:var(--ink);
  font-family:'Cairo Report','IBM Plex Sans Arabic','Segoe UI',system-ui,sans-serif;
  font-size:16px;line-height:1.85;font-synthesis-weight:none}
html[dir='ltr'] body{line-height:1.65;font-size:15.5px}
.sheet{max-width:1120px;margin:0 auto;padding:40px 28px 64px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:var(--radius);
  box-shadow:var(--shadow);padding:26px 28px;margin:0 0 22px}
.card h2{margin:0 0 4px;font-size:20px;font-weight:800;letter-spacing:0}
.card h2 .sub{display:block;font-size:12px;font-weight:600;color:var(--muted);letter-spacing:.06em;text-transform:uppercase;margin-top:2px}
.card p{margin:10px 0 0}
.eyebrow{font-size:11px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}
header.top{display:flex;flex-wrap:wrap;align-items:flex-start;justify-content:space-between;gap:18px;
  background:linear-gradient(135deg,#1b1f3b,#2b2260 55%,#0e5b73);color:#fff;border-radius:24px;
  padding:30px 32px;margin-bottom:22px;box-shadow:var(--shadow)}
header.top .brand{display:flex;align-items:center;gap:14px}
header.top .mark{width:52px;height:52px;border-radius:16px;display:grid;place-items:center;
  background:linear-gradient(135deg,#7c5cff,#22d3ee);font-weight:900;font-size:24px}
header.top h1{margin:0;font-size:26px;font-weight:800;letter-spacing:0}
header.top .tag{font-size:13px;color:rgba(255,255,255,.78);margin-top:2px}
header.top .facts{display:flex;flex-wrap:wrap;gap:10px;margin-top:18px}
header.top .fact{background:rgba(255,255,255,.1);border:1px solid rgba(255,255,255,.18);
  border-radius:12px;padding:8px 12px;min-width:120px}
header.top .fact b{display:block;font-size:15px;font-weight:800}
header.top .fact span{font-size:11px;color:rgba(255,255,255,.75)}
.strip{display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:14px;margin-bottom:22px}
.strip .tile{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:16px 18px;box-shadow:var(--shadow)}
.strip .tile .label{font-size:11px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--muted)}
.strip .tile .value{font-size:24px;font-weight:800;margin-top:4px}
.strip .tile .note{font-size:12px;color:var(--muted)}
.badge{display:inline-block;padding:3px 10px;border-radius:999px;font-size:11px;font-weight:700;
  border:1px solid var(--line);background:var(--panel2);color:var(--muted)}
.badge.ok{color:var(--ok);border-color:rgba(15,157,99,.35);background:rgba(15,157,99,.08)}
.badge.warn{color:var(--warn);border-color:rgba(180,121,26,.35);background:rgba(180,121,26,.08)}
.badge.bad{color:var(--bad);border-color:rgba(192,57,43,.3);background:rgba(192,57,43,.07)}
.badge.violet{color:var(--violet);border-color:rgba(106,76,255,.3);background:rgba(106,76,255,.07)}
table{width:100%;border-collapse:collapse;font-size:14px;margin-top:12px}
th,td{padding:10px 12px;border-bottom:1px solid var(--line);text-align:start;vertical-align:top}
th{font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:var(--muted);font-weight:700}
td.num{font-variant-numeric:tabular-nums;white-space:nowrap}
a{color:#2f45d0;text-decoration:none;word-break:break-all}
a:hover{text-decoration:underline}
.lead{border:1px solid var(--line);border-radius:16px;padding:18px 20px;margin-top:14px;background:var(--panel2)}
.lead .head{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.lead h3{margin:0;font-size:17px;font-weight:800}
.lead .why{margin-top:10px;font-size:14px;color:var(--muted)}
.lead .charts{display:grid;grid-template-columns:minmax(150px,190px) minmax(0,1fr);gap:20px;align-items:center;margin-top:14px;max-width:100%}
.lead .charts figure{max-width:100%;text-align:center}
@media (max-width:720px){.lead .charts{grid-template-columns:1fr}}
.chart figcaption{font-size:12px;color:var(--muted);margin-top:6px}
.legend{display:flex;flex-wrap:wrap;gap:12px;margin-top:10px;font-size:12px;color:var(--muted)}
.legend i{display:inline-block;width:10px;height:10px;border-radius:3px;margin-inline-end:6px}
footer{margin-top:34px;color:var(--muted);font-size:12px;border-top:1px solid var(--line);padding-top:16px}
.muted{color:var(--muted)}
.small{font-size:13px}
.kpis{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:12px;margin-top:14px}
.kpis .k{background:var(--panel2);border-radius:12px;padding:10px 12px}
.kpis .k b{display:block;font-size:18px;font-weight:800}
.kpis .k span{font-size:11px;color:var(--muted)}
@page{size:A4;margin:14mm 12mm}
@media print{
  :root{--page:#fff;--panel:#fff;--panel2:#fafbff;--shadow:none}
  body{background:#fff;font-size:11.5pt;line-height:1.7}
  html[dir='ltr'] body{font-size:10.5pt;line-height:1.5}
  .sheet{max-width:none;padding:0}
  .card{box-shadow:none;break-inside:auto;page-break-inside:auto}
  header.top{box-shadow:none;break-inside:avoid;page-break-inside:avoid}
  header.top{background:#1b1f3b !important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .lead,figure,.strip .tile{break-inside:avoid;page-break-inside:avoid}
  table{break-inside:auto;page-break-inside:auto}
  .strip{grid-template-columns:repeat(2,1fr)}
  .lead .charts{grid-template-columns:150px minmax(0,1fr)}
  h2,h3,h4{break-after:avoid;page-break-after:avoid}
  tr,li,.badge-row{break-inside:avoid;page-break-inside:avoid}
  thead{display:table-header-group}
  a{color:inherit}
}
"""


def _stamp(value) -> str:
    """A stored timestamp as a plain date and time, with no letter between the parts."""
    text = str(value or "").strip()
    if not text:
        return ""
    return text.replace("T", " ")[:16]


def score_gauge(score: float, label: str, size: int = 150, locale: str = "en") -> str:
    """A radial gauge whose centre prints the number, so the shape never has to be read alone."""
    value = max(0.0, min(100.0, float(score or 0)))
    unit = "من 100" if locale == "ar" else "/100"
    radius = size / 2 - 12
    circumference = 2 * 3.14159265 * radius
    filled = circumference * value / 100.0
    centre = size / 2
    return (
        f"<figure class='chart' style='margin:0'>"
        f"<svg viewBox='0 0 {size} {size}' width='100%' style='max-width:{size}px;height:auto' role='img' aria-label='{esc(label)} {value:.1f}'>"
        f"<circle cx='{centre}' cy='{centre}' r='{radius}' fill='none' stroke='#e6e9f6' stroke-width='14'/>"
        f"<circle cx='{centre}' cy='{centre}' r='{radius}' fill='none' stroke='url(#gaugeGrad)' stroke-width='14'"
        f" stroke-linecap='round' stroke-dasharray='{filled:.1f} {circumference:.1f}'"
        f" transform='rotate(-90 {centre} {centre})'/>"
        f"<defs><linearGradient id='gaugeGrad' x1='0' y1='0' x2='1' y2='1'>"
        f"<stop offset='0%' stop-color='#7c5cff'/><stop offset='100%' stop-color='#22d3ee'/></linearGradient></defs>"
        f"<text x='{centre}' y='{centre + 6}' text-anchor='middle' font-size='{size * 0.22:.0f}' font-weight='800' fill='#101322'>{value:.1f}</text>"
        f"<text x='{centre}' y='{centre + 26}' text-anchor='middle' font-size='{size * 0.09:.0f}' fill='#5b6280'>{unit}</text>"
        f"</svg><figcaption>{esc(label)}: {value:.1f} {unit}</figcaption></figure>"
    )


def bar_chart(items: list[tuple[str, float]], label: str, *, suffix: str = "") -> str:
    """Horizontal bars, each with its own caption line above it and its value printed at the end."""
    if not items:
        return f"<figure class='chart' style='margin:0'><figcaption>{esc(label)}</figcaption></figure>"
    peak = max((value for _, value in items), default=0) or 1
    width = 420
    row_height = 46
    rows = []
    for index, (name, value) in enumerate(items):
        length = max(6.0, width * float(value) / peak)
        top = index * row_height
        rows.append(
            f"<g transform='translate(0,{top})'>"
            f"<text x='0' y='12' font-size='12' font-weight='600' fill='#101322'>{esc(name)}</text>"
            f"<rect x='0' y='20' width='{width}' height='10' rx='5' fill='#e6e9f6'/>"
            f"<rect x='0' y='20' width='{length:.0f}' height='10' rx='5' fill='url(#barGrad)'/>"
            f"<text x='{width + 8}' y='29' font-size='11' font-weight='700' fill='#101322'>{value:g}{esc(suffix)}</text>"
            f"</g>"
        )
    height = row_height * len(items)
    return (
        f"<figure class='chart' style='margin:0;max-width:100%'>"
        f"<svg viewBox='0 0 {width + 80} {height}' width='100%' height='{height}' role='img' aria-label='{esc(label)}'>"
        f"<defs><linearGradient id='barGrad' x1='0' y1='0' x2='1' y2='0'>"
        f"<stop offset='0%' stop-color='#7c5cff'/><stop offset='100%' stop-color='#22d3ee'/></linearGradient></defs>"
        + "".join(rows)
        + f"</svg><figcaption>{esc(label)}</figcaption></figure>"
    )


def severity_mix(counts: dict[str, int], labels: dict[str, str]) -> str:
    """One stacked bar of the verification states, with every count printed under it."""
    total = sum(counts.values()) or 1
    colours = {"verified": "#0f9d63", "estimate": "#b4791a", "inference": "#6a4cff", "unavailable": "#c0392b"}
    offset = 0.0
    pieces = []
    for key, value in counts.items():
        if not value:
            continue
        share = value / total * 100
        pieces.append(
            f"<rect x='{offset:.2f}%' y='0' width='{share:.2f}%' height='16' rx='4' fill='{colours.get(key, '#9aa3c7')}'/>"
        )
        offset += share
    legend = "".join(
        f"<span><i style='background:{colours.get(key, '#9aa3c7')}'></i>{esc(labels.get(key, key))}: {value}</span>"
        for key, value in counts.items() if value
    )
    return (
        "<figure class='chart' style='margin:0'>"
        f"<svg viewBox='0 0 100 16' preserveAspectRatio='none' width='100%' height='16' role='img' aria-label='severity'>{''.join(pieces)}</svg>"
        f"<div class='legend'>{legend}</div></figure>"
    )

BREAKDOWN = [
    ("requirement_fit", {"ar": "ملاءمة الاحتياج", "en": "Requirement fit"}),
    ("capability_evidence", {"ar": "إثبات القدرة", "en": "Capability evidence"}),
    ("department_reachability", {"ar": "الوصول إلى الإدارة", "en": "Department reachability"}),
    ("commercial_signals", {"ar": "المؤشرات التجارية", "en": "Commercial signals"}),
    ("data_confidence", {"ar": "ثقة البيانات", "en": "Data confidence"}),
    ("strategic_fit", {"ar": "الملاءمة الاستراتيجية", "en": "Strategic fit"}),
]


def _t(key: str, locale: str) -> str:
    return TEXT["ar" if locale == "ar" else "en"].get(key, key)


def _service(value: str, locale: str) -> str:
    base = str(value or "")
    if locale == "en" and ARABIC_CHARS.search(base):
        return "Offering"
    for marker in ("(starter content)", "(starter)", "(sample)", "(demo)"):
        base = base.replace(marker, "")
    base = base.strip()
    if locale == "ar":
        return SERVICES_AR.get(base) or "عرض"
    return base



def _industry(value, locale: str) -> str:
    """The industry as this language reads it.

    The stored value sometimes holds both languages joined with a slash, and sometimes two English
    phrases joined the same way ("Food & Beverage / Tea Manufacturing & Packaging"). The Arabic report
    takes the Arabic half when there is one, otherwise translates the English words it knows.
    """
    text = str(value or "").strip()
    if not text:
        return "—"
    if " / " in text:
        first, second = text.split(" / ", 1)
        if locale == "ar":
            if ARABIC_CHARS.search(first):
                return first.strip()
            if ARABIC_CHARS.search(second):
                return second.strip()
            text = f"{first} / {second}"
        else:
            return second.strip() if ARABIC_CHARS.search(first) else first.strip()
    if locale != "ar" or ARABIC_CHARS.search(text):
        return text
    direct = INDUSTRY_AR.get(text.lower())
    if direct:
        return direct
    words = {
        "tea": "الشاي", "coffee": "القهوة", "food": "الأغذية", "beverage": "المشروبات",
        "beverages": "المشروبات", "dairy": "الألبان", "juice": "العصائر", "juices": "العصائر",
        "manufacturing": "التصنيع", "packaging": "التعبئة والتغليف", "services": "الخدمات",
        "technology": "التقنية", "retail": "التجزئة", "industrial": "الصناعي", "energy": "الطاقة",
        "chemicals": "الكيماويات", "pharmaceutical": "الأدوية", "textiles": "المنسوجات"
    }
    mapped = [words[word] for word in re.split(r"[^a-z]+", text.lower()) if word in words]
    if mapped:
        return " و".join(dict.fromkeys(mapped))
    return text


INDUSTRY_AR = {
    "food and beverage manufacturing (dairy & juices)": "صناعة الأغذية والمشروبات (الألبان والعصائر)",
    "food and beverage": "الأغذية والمشروبات",
    "manufacturing": "التصنيع",
}


def _role_text(value, locale: str) -> str:
    """A job title as this report prints it.

    The stored title often carries the source's English title in brackets. The Arabic document is
    Arabic only, so that bracket is dropped there; the English document keeps it.
    """
    text = str(value or "")
    if locale != "ar":
        return text
    stripped = re.sub(r"\s*\(([^)]*)\)", lambda m: m.group(0) if ARABIC_CHARS.search(m.group(1)) else "", text)
    return re.sub(r"\s{2,}", " ", stripped).strip() or text

def _department(value: str, locale: str) -> str:
    key = str(value or "").strip().lower()
    if locale == "en" and ARABIC_CHARS.search(str(value or "")):
        return "unspecified"
    if locale == "ar":
        return DEPARTMENTS_AR.get(key) or "قسم غير محدد"
    return key.replace("_", " ") or "unspecified"


def _priority(value: str, locale: str) -> tuple[str, str]:
    key = str(value or "").lower()
    tone = {"high": "ok", "medium": "warn", "low": ""}.get(key, "")
    word = TEXT["ar" if locale == "ar" else "en"].get(key, key)
    return tone, word


def _status_word(value: str, locale: str) -> str:
    key = str(value or "").lower()
    return STATUS["ar" if locale == "ar" else "en"].get(key, key.replace("_", " "))


IDENTITY_AR = {
    "confirmed": "هوية مؤكدة",
    "probable": "هوية مرجّحة",
    "resolved": "هوية مؤكدة",
    "ambiguous": "هوية غامضة",
    "unconfirmed": "هوية غير مؤكدة",
    "not_found": "هوية غير موجودة",
    "verified": "هوية مؤكدة",
    "unverified": "هوية غير مؤكدة",
    "simulated": "هوية محاكاة",
}


def _identity_word(value: str, locale: str) -> str:
    key = str(value or "").strip().lower()
    if not key:
        return ""
    if locale == "ar":
        return IDENTITY_AR.get(key) or "حالة الهوية غير محددة"
    return key.replace("_", " ")


def _verification_word(value: str, locale: str) -> str:
    key = str(value or "").lower()
    table = {
        "verified": _t("verified", locale), "estimate": _t("estimate", locale),
        "inference": _t("inference", locale), "unavailable": _t("unavailable", locale),
        "unverified": "غير مؤكد" if locale == "ar" else "Unverified",
        "validated": "موثّق" if locale == "ar" else "Validated",
        "confirmed": "مؤكد" if locale == "ar" else "Confirmed",
        "rejected": "مرفوض" if locale == "ar" else "Rejected",
        "pending": "قيد التحقق" if locale == "ar" else "Pending",
        "partially_validated": "موثّق جزئياً" if locale == "ar" else "Partially validated",
        "simulated": "محاكاة" if locale == "ar" else "Simulated",
        "unvalidated": "غير موثّق" if locale == "ar" else "Unvalidated",
    }
    if key in table:
        return table[key]
    # An unknown machine word is never printed as English inside an Arabic report.
    if locale == "ar":
        return "غير محددة"
    return key.replace("_", " ") or _t("unavailable", locale)


def _counts(values: list[str]) -> dict[str, int]:
    out: dict[str, int] = {}
    for value in values:
        key = str(value or "unavailable").lower()
        out[key] = out.get(key, 0) + 1
    return out


def render_report(data: dict, locale: str) -> str:
    """The whole report as one self-contained page."""
    meta = data.get("meta") or {}
    company = data.get("company") or {}
    validation = data.get("validation") or {}
    matches = data.get("matches") or []
    claims = data.get("claims") or []
    sources = data.get("sources") or []
    people = data.get("decision_makers") or []
    strategy = data.get("strategy") or None
    score = float(meta.get("score") or 0)
    company_name = company.get("canonical_name") or company.get("name") or "—"
    run_day = str(meta.get("generated_at") or "")[:10]
    labels = {"verified": _t("verified", locale), "estimate": _t("estimate", locale),
              "inference": _t("inference", locale), "unavailable": _t("unavailable", locale),
              "validated": _verification_word("validated", locale),
              "confirmed": _verification_word("confirmed", locale),
              "unverified": _verification_word("unverified", locale),
              "pending": _verification_word("pending", locale),
              "rejected": _verification_word("rejected", locale),
              "partially_validated": _verification_word("partially_validated", locale),
              "simulated": _verification_word("simulated", locale),
              "unvalidated": _verification_word("unvalidated", locale)}

    parts: list[str] = []
    parts.append("<!DOCTYPE html>")
    parts.append(f'<html lang="{locale}" dir="{"rtl" if locale == "ar" else "ltr"}">')
    parts.append("<head><meta charset='utf-8'>")
    parts.append("<meta name='viewport' content='width=device-width,initial-scale=1'>")
    parts.append(f"<title>{esc(company_name)} · {esc(_t('report', locale))}</title>")
    parts.append(f"<style>{font_css()}{CSS}</style>")
    parts.append("</head><body><div class='sheet'>")

    # ---- header: who this is about, when it ran, what it scored
    parts.append("<header class='top'>")
    parts.append("<div class='brand'><div class='mark'>A</div><div>")
    parts.append(f"<h1>{esc(_t('brand', locale))}</h1>")
    parts.append(f"<div class='tag'>{esc(_t('tagline', locale))}</div></div></div>")
    parts.append("<div class='facts'>")
    parts.append(f"<div class='fact'><span>{esc(_t('company', locale))}</span><b>{esc(company_name)}</b></div>")
    parts.append(f"<div class='fact'><span>{esc(_t('run_date', locale))}</span><b>{esc(run_day)}</b></div>")
    parts.append(f"<div class='fact'><span>{esc(_t('status', locale))}</span><b>{esc(_status_word(meta.get('status'), locale))}</b></div>")
    unit = "من 100" if locale == "ar" else "/100"
    parts.append(f"<div class='fact'><span>{esc(_t('score', locale))}</span><b><span dir='ltr'>{score:.1f}</span> {unit}</b></div>")
    parts.append("</div></header>")

    if meta.get("simulated"):
        parts.append(
            f"<div class='card' style='border-color:rgba(180,121,26,.4);background:rgba(180,121,26,.06)'>"
            f"<p class='small'>{esc('هذا التقرير ناتج عن المحاكي بدون مفتاح Gemini، وكل معلومة فيه مُعلَّمة كمحاكاة.' if locale == 'ar' else 'This report came from the offline simulator with no Gemini key; every claim is labelled simulated.')}</p></div>"
        )

    # ---- summary strip
    parts.append("<section class='strip'>")
    parts.append(f"<div class='tile'><div class='label'>{esc(_t('company', locale))}</div><div class='value' style='font-size:17px'>{esc(company_name)}</div>"
                 f"<div class='note'>{esc(company.get('country') or '—')} · {esc(_industry(company.get('industry'), locale))}</div></div>")
    parts.append(f"<div class='tile'><div class='label'>{esc(_t('score', locale))}</div><div class='value'>{score:.1f}</div>"
                 f"<div class='note'>{'من 100' if locale == 'ar' else '/100'}</div></div>")
    parts.append(f"<div class='tile'><div class='label'>{esc(_t('sources', locale))}</div><div class='value'>{len(sources)}</div>"
                 f"<div class='note'>{validation.get('validated', 0)} {esc(_t('verified', locale))} · {validation.get('unverified', 0)} {esc(_verification_word('unverified', locale))}</div></div>")
    parts.append(f"<div class='tile'><div class='label'>{esc(_t('claims', locale))}</div><div class='value'>{sum(len(group.get('items') or []) for group in claims)}</div>"
                 f"<div class='note'>{len(claims)} {('تصنيفات' if locale == 'ar' else 'categories')}</div></div>")
    parts.append("</section>")

    # ---- executive summary
    summary = _fit_text(company.get("summary"), locale)
    if not summary and str(company.get("summary") or "").strip():
        # The run wrote its summary in the other language and it has not been translated. Saying so is
        # better than a report that silently opens without a summary.
        parts.append("<section class='card'>")
        parts.append(f"<h2>{esc(_t('summary', locale))}</h2>")
        parts.append(
            "<p class='small muted'>"
            + esc("ملخص هذه النتيجة مسجّل باللغة الأخرى ولم يُترجم بعد، ولهذا لا يظهر هنا."
                  if locale == "ar"
                  else "This run's summary was recorded in the other language and has not been translated, so it is not printed here.")
            + "</p>"
        )
        parts.append("</section>")
    if summary:
        parts.append("<section class='card'>")
        parts.append(f"<h2>{esc(_t('summary', locale))}</h2>")
        parts.append(f"<p>{esc(summary)}</p>")
        status_word = _identity_word(company.get("identity_status"), locale)
        notes = company.get("identity_notes") or ""
        if locale == "ar":
            # The stored note is an English sentence about the identity check; an Arabic report says
            # the state and leaves the English working note to the English version.
            notes = "" if notes and not any("\u0600" <= char <= "\u06FF" for char in notes) else notes
            # The stored note repeats the same machine word when there is no real note to show.
            notes = "" if notes.strip().lower() in {
                "ambiguous", "confirmed", "unconfirmed", "not_found", "verified", "unverified", "simulated",
            } else notes
        identity = " · ".join(part for part in [status_word, notes] if part)
        if identity:
            parts.append(f"<p class='small muted'>{esc(identity)}</p>")
        parts.append("</section>")

    # ---- leads, each with its gauge and its axis breakdown
    if matches:
        parts.append("<section class='card'>")
        parts.append(f"<h2>{esc(_t('opportunities', locale))}</h2>")
        for match in matches:
            tone, priority_word = _priority(match.get("priority"), locale)
            breakdown = match.get("breakdown") or {}
            axes = [(label[locale], float(breakdown.get(key) or 0) * 100) for key, label in BREAKDOWN if breakdown]
            parts.append("<div class='lead'>")
            parts.append("<div class='head'>")
            parts.append(f"<h3>{esc(_service(match.get('service'), locale))}</h3>")
            parts.append("<div>"
                         f"<span class='badge {tone}'>{esc(priority_word)}</span> "
                         f"<span class='badge violet'>{esc(_department(match.get('department'), locale))}</span> "
                         f"<span class='badge'><span dir='ltr'>{float(match.get('score') or 0):.1f}</span> {'من 100' if locale == 'ar' else '/100'}</span></div>")
            parts.append("</div>")
            rationale = match.get("rationale") or ""
            rationale = _fit_text(rationale, locale)
            if rationale:
                parts.append(f"<p class='why'>{esc(rationale)}</p>")
            parts.append("<div class='charts'>")
            parts.append(score_gauge(float(match.get("score") or 0), _t("score", locale), locale=locale))
            parts.append(bar_chart(axes, _t("score", locale) + " · " + ("محاور التقييم" if locale == "ar" else "score axes")))
            parts.append("</div>")
            # A risk or a gap the model wrote in English has no place inside an Arabic report; those
            # fields get their Arabic twin from the backfill, and until they have one they are left out.
            def usable(values):
                if locale != "ar":
                    return list(values or [])
                return [value for value in (values or []) if any("\u0600" <= char <= "\u06FF" for char in str(value))]

            risks = usable(match.get("risks"))
            missing = usable(match.get("missing_info"))
            if risks or missing:
                parts.append("<div class='kpis'>")
                for risk in risks[:4]:
                    parts.append(f"<div class='k'><span>{esc('خطر' if locale == 'ar' else 'Risk')}</span><b style='font-size:13px;font-weight:600'>{esc(risk)}</b></div>")
                for gap in missing[:4]:
                    parts.append(f"<div class='k'><span>{esc('معلومة ناقصة' if locale == 'ar' else 'Missing')}</span><b style='font-size:13px;font-weight:600'>{esc(gap)}</b></div>")
                parts.append("</div>")
            parts.append("</div>")
        parts.append("</section>")

    # ---- departments chart, drawn from this run's own matches
    if matches:
        per_department: dict[str, int] = {}
        for match in matches:
            name = _department(match.get("department"), locale)
            per_department[name] = per_department.get(name, 0) + 1
        items = sorted(per_department.items(), key=lambda pair: pair[1], reverse=True)
        parts.append("<section class='card'>")
        parts.append(f"<h2>{esc(_t('departments', locale))}</h2>")
        parts.append(bar_chart([(name, float(count)) for name, count in items], _t("per_department", locale)))
        parts.append("</section>")

    # ---- verification mix from the stored sources and claims
    verification_values = [source.get("validation_status") for source in sources] or                           [item.get("validation_status") for group in claims for item in (group.get("items") or [])]
    if verification_values:
        parts.append("<section class='card'>")
        parts.append(f"<h2>{esc(_t('severity', locale))}</h2>")
        parts.append(severity_mix(_counts(verification_values), labels))
        parts.append("</section>")

    # ---- claims, grouped by category
    if claims:
        parts.append("<section class='card'>")
        parts.append(f"<h2>{esc(_t('evidence', locale))}</h2>")
        for group in claims:
            label = group.get("label") or {}
            heading = label.get(locale) or label.get("en") or ""
            parts.append(f"<h3 style='font-size:15px;margin:18px 0 0'>{esc(heading)}</h3>")
            parts.append(f"<table><thead><tr><th>{esc(_t('statement', locale))}</th><th>{esc(_t('verification', locale))}</th>"
                         f"<th>{esc(_t('confidence', locale))}</th><th>{esc(_t('link', locale))}</th></tr></thead><tbody>")
            for item in group.get("items") or []:
                link = item.get("source_url") or ""
                link_cell = ('<a href="%s">%s</a>' % (esc(link), esc(link))) if link else "—"
                statement = item.get("statement") or ""
                statement = _fit_text(statement, locale)
                if not statement:
                    continue
                parts.append(
                    "<tr>"
                    f"<td>{esc(statement)}</td>"
                    f"<td>{esc(_verification_word(item.get('validation_status'), locale))}</td>"
                    f"<td class='num'>{esc(item.get('confidence'))}</td>"
                    f"<td class='small'>{link_cell}</td>"
                    "</tr>"
                )
            parts.append("</tbody></table>")
        parts.append("</section>")

    # ---- sources
    if sources:
        parts.append("<section class='card'>")
        parts.append(f"<h2>{esc(_t('sources', locale))}</h2>")
        parts.append(f"<table><thead><tr><th>{esc(_t('link', locale))}</th><th>{esc(_t('domain', locale))}</th>"
                     f"<th>{esc(_t('verification', locale))}</th></tr></thead><tbody>")
        for source in sources:
            url = source.get("url") or ""
            title = source.get("title") or ""
            if not _fits(title, locale):
                title = source.get("domain") or url
            link_cell = ('<a href="%s">%s</a>' % (esc(url), esc(title))) if url else "—"
            parts.append(
                "<tr>"
                f"<td class='small'>{link_cell}</td>"
                f"<td>{esc(source.get('domain') or '')}</td>"
                f"<td>{esc(_verification_word(source.get('validation_status'), locale))}</td>"
                "</tr>"
            )
        parts.append("</tbody></table></section>")

    # ---- decision makers
    if people:
        parts.append("<section class='card'>")
        parts.append(f"<h2>{esc(_t('people', locale))}</h2>")
        parts.append(f"<table><thead><tr><th>{esc(_t('role', locale))}</th><th>{esc(_t('department', locale))}</th>"
                     f"<th>{esc(_t('seniority', locale))}</th><th>{esc(_t('relevance', locale))}</th>"
                     f"<th>{esc(_t('verification', locale))}</th></tr></thead><tbody>")
        for person in people:
            role = person.get("role_title") or person.get("full_name") or ""
            if not _fits(role, locale):
                role = "—"
            role = _role_text(role, locale)
            parts.append(
                "<tr>"
                f"<td>{esc(role)}</td>"
                f"<td>{esc(_department(person.get('department'), locale))}</td>"
                f"<td>{esc((person.get('seniority') or '') if _fits(person.get('seniority'), locale) else '—')}</td>"
                f"<td class='num'>{float(person.get('relevance_score') or 0):.2f}</td>"
                f"<td>{esc(_verification_word(person.get('verification_status'), locale))}</td>"
                "</tr>"
            )
        parts.append("</tbody></table></section>")

    # ---- strategy
    if strategy:
        content = strategy.get("content") or {}
        parts.append("<section class='card'>")
        parts.append(f"<h2>{esc(_t('strategy', locale))}</h2>")
        for key, value in content.items():
            # `_ar` holds the twin and `_other` the other language: neither belongs in this report.
            if str(key).endswith("_ar") or str(key).endswith("_other"):
                continue
            label = _strategy_label(str(key), locale)
            if locale == "ar":
                twin = content.get(f"{key}_ar")
                if twin not in (None, "", [], {}):
                    value = twin
            if key == "confidence":
                continue
            if isinstance(value, str) and value.strip():
                text = _fit_text(_strategy_entry_text(value, locale), locale)
                if not text:
                    continue
                if label:
                    parts.append(f"<p><b>{esc(label)}</b></p>")
                parts.append(f"<p>{esc(text)}</p>")
            elif isinstance(value, list) and value:
                entries = []
                for entry in value:
                    text = _fit_text(_strategy_entry_text(entry, locale), locale)
                    if text:
                        entries.append(text)
                if entries:
                    if label:
                        parts.append(f"<p><b>{esc(label)}</b></p>")
                    parts.append("<ul>")
                    for text in entries:
                        parts.append(f"<li>{esc(text)}</li>")
                    parts.append("</ul>")
        parts.append("</section>")

    parts.append(f"<footer>{esc(_t('footer', locale))} · {esc(_t('generated', locale))}: <span dir='ltr'>{esc(_stamp(meta.get('generated_at')))}</span></footer>")
    parts.append("</div></body></html>")
    return "\n".join(parts)
