"""The exported HTML report, designed rather than dumped.

One self-contained file: the Arabic and Latin faces are embedded as base64, so it renders the same on
a machine that has none of them installed. The layout is a wider column with card sections, larger
type, an A4 print sheet that keeps charts whole, and inline SVG graphics drawn only from the run's own
numbers - every shape carries its value in text beside it.
"""
from __future__ import annotations

import base64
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
.lead .charts{display:grid;grid-template-columns:220px minmax(0,1fr);gap:18px;align-items:center;margin-top:14px}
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
  .card,header.top{box-shadow:none;break-inside:avoid;page-break-inside:avoid}
  header.top{background:#1b1f3b !important;-webkit-print-color-adjust:exact;print-color-adjust:exact}
  .lead,figure,table,.strip .tile{break-inside:avoid;page-break-inside:avoid}
  h2{break-after:avoid;page-break-after:avoid}
  a{color:inherit}
}
"""


def score_gauge(score: float, label: str, size: int = 150) -> str:
    """A radial gauge whose centre prints the number, so the shape never has to be read alone."""
    value = max(0.0, min(100.0, float(score or 0)))
    radius = size / 2 - 12
    circumference = 2 * 3.14159265 * radius
    filled = circumference * value / 100.0
    centre = size / 2
    return (
        f"<figure class='chart' style='margin:0'>"
        f"<svg viewBox='0 0 {size} {size}' width='{size}' height='{size}' role='img' aria-label='{esc(label)} {value:.1f}'>"
        f"<circle cx='{centre}' cy='{centre}' r='{radius}' fill='none' stroke='#e6e9f6' stroke-width='14'/>"
        f"<circle cx='{centre}' cy='{centre}' r='{radius}' fill='none' stroke='url(#gaugeGrad)' stroke-width='14'"
        f" stroke-linecap='round' stroke-dasharray='{filled:.1f} {circumference:.1f}'"
        f" transform='rotate(-90 {centre} {centre})'/>"
        f"<defs><linearGradient id='gaugeGrad' x1='0' y1='0' x2='1' y2='1'>"
        f"<stop offset='0%' stop-color='#7c5cff'/><stop offset='100%' stop-color='#22d3ee'/></linearGradient></defs>"
        f"<text x='{centre}' y='{centre + 6}' text-anchor='middle' font-size='{size * 0.22:.0f}' font-weight='800' fill='#101322'>{value:.1f}</text>"
        f"<text x='{centre}' y='{centre + 26}' text-anchor='middle' font-size='{size * 0.09:.0f}' fill='#5b6280'>/100</text>"
        f"</svg><figcaption>{esc(label)}: {value:.1f}/100</figcaption></figure>"
    )


def bar_chart(items: list[tuple[str, float]], label: str, *, suffix: str = "") -> str:
    """Horizontal bars with the value printed at the end of every bar."""
    if not items:
        return f"<figure class='chart' style='margin:0'><figcaption>{esc(label)}</figcaption></figure>"
    peak = max((value for _, value in items), default=0) or 1
    rows = []
    width = 420
    for name, value in items:
        length = max(6, width * float(value) / peak)
        rows.append(
            f"<g><text x='0' y='0' font-size='12' fill='#101322'>{esc(name)}</text>"
            f"<rect x='0' y='6' width='{width}' height='10' rx='5' fill='#e6e9f6'/>"
            f"<rect x='0' y='6' width='{length:.0f}' height='10' rx='5' fill='url(#barGrad)'/>"
            f"<text x='{length + 8:.0f}' y='15' font-size='11' font-weight='700' fill='#101322'>{value:g}{esc(suffix)}</text></g>"
        )
    height = 30 * len(items) + 10
    return (
        f"<figure class='chart' style='margin:0'>"
        f"<svg viewBox='0 -14 {width + 90} {height}' width='100%' role='img' aria-label='{esc(label)}'>"
        f"<defs><linearGradient id='barGrad' x1='0' y1='0' x2='1' y2='0'>"
        f"<stop offset='0%' stop-color='#7c5cff'/><stop offset='100%' stop-color='#22d3ee'/></linearGradient></defs>"
        + "".join(f"<g transform='translate(0,{index * 30 + 14})'>{row}</g>" for index, row in enumerate(rows))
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
