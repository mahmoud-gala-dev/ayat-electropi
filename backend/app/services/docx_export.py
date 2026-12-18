"""A real Word document for a research run.

Word, Google Docs and Pages all open a .docx built here: headings, tables for the offerings and the
decision makers, an Arabic page that is right to left with an Arabic face declared, and a page break
between the major sections. The content is the same content the HTML report carries in the same
language, so a .docx is never a renamed web page.
"""
from __future__ import annotations

from pathlib import Path

STATUS_AR = {
    "queued": "في الانتظار",
    "running": "جاري",
    "completed": "اكتمل",
    "completed_with_warnings": "اكتمل مع ملاحظات",
    "blocked": "متوقف",
    "failed": "فشل",
    "canceled": "أُلغي",
}

STATUS_EN = {
    "queued": "Queued",
    "running": "Running",
    "completed": "Completed",
    "completed_with_warnings": "Completed with warnings",
    "blocked": "Blocked",
    "failed": "Failed",
    "canceled": "Canceled",
}


def _labels():
    """The shared label and language helpers, so the Word file reads like the HTML report."""
    from . import report_html as rh

    return rh


def status_word(status: str | None, locale: str) -> str:
    key = str(status or "").lower()
    table = STATUS_AR if locale == "ar" else STATUS_EN
    return table.get(key) or (key.replace("_", " ") if locale != "ar" else "غير معروفة")


DOCX_TEXT = {
    "ar": {
        "title": "تقرير آيات إلكتروبي",
        "run": "تاريخ التشغيل",
        "status": "الحالة",
        "score": "درجة الملاءمة",
        "summary": "ملخص الشركة",
        "matching": "المطابقة والخدمات",
        "service": "الخدمة",
        "priority": "الأولوية",
        "department": "القسم",
        "rationale": "لماذا هذه الدرجة",
        "claims": "المعلومات المؤكدة",
        "claim": "المعلومة",
        "type": "النوع",
        "confidence": "الثقة",
        "source": "المصدر",
        "sources": "المصادر",
        "domain": "النطاق",
        "verification": "التحقق",
        "link": "الرابط",
        "people": "جهات اتخاذ القرار",
        "role": "الدور",
        "seniority": "الأقدمية",
        "relevance": "درجة الصلة",
        "strategy": "الاستراتيجية البيعية",
        "drafts": "مسودات البريد",
        "to_role": "الجهة",
        "subject": "الموضوع",
        "body": "النص",
        "footer": "أُنشئ من السجلات المحفوظة فقط بواسطة آيات إلكتروبي",
        "generated": "وقت الإنشاء",
    },
    "en": {
        "title": "Ayat ElectroPi report",
        "run": "Run date",
        "status": "Status",
        "score": "Match score",
        "summary": "Company summary",
        "matching": "Matching and offerings",
        "service": "Offering",
        "priority": "Priority",
        "department": "Department",
        "rationale": "Why this score",
        "claims": "Verified information",
        "claim": "Statement",
        "type": "Type",
        "confidence": "Confidence",
        "source": "Source",
        "sources": "Sources",
        "domain": "Domain",
        "verification": "Verification",
        "link": "Link",
        "people": "Decision makers",
        "role": "Role",
        "seniority": "Seniority",
        "relevance": "Relevance",
        "strategy": "Sales strategy",
        "drafts": "Email drafts",
        "to_role": "To role",
        "subject": "Subject",
        "body": "Body",
        "footer": "Generated from stored records only by Ayat ElectroPi",
        "generated": "Generated",
    },
}


def _rtl_paragraph(paragraph) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    pPr = paragraph._p.get_or_add_pPr()
    if pPr.find(qn("w:bidi")) is None:
        pPr.append(OxmlElement("w:bidi"))


def _rtl_table(table) -> None:
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    tblPr = table._tbl.tblPr
    if tblPr.find(qn("w:bidiVisual")) is None:
        tblPr.append(OxmlElement("w:bidiVisual"))


def _declare_font(run, font: str) -> None:
    """Name the Arabic face on the run, complex script included, so Word renders it as Arabic."""
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn

    run.font.name = font
    rPr = run._element.get_or_add_rPr()
    rFonts = rPr.find(qn("w:rFonts"))
    if rFonts is None:
        rFonts = OxmlElement("w:rFonts")
        rPr.append(rFonts)
    for attr in ("w:ascii", "w:hAnsi", "w:cs", "w:eastAsia"):
        rFonts.set(qn(attr), font)


def write_docx(data: dict, path: Path, locale: str) -> None:
    from docx import Document
    from docx.enum.text import WD_ALIGN_PARAGRAPH, WD_BREAK
    from docx.oxml import OxmlElement
    from docx.oxml.ns import qn
    from docx.shared import Pt, RGBColor

    text = DOCX_TEXT["ar" if locale == "ar" else "en"]
    arabic = locale == "ar"
    font = "Amiri" if arabic else "Calibri"

    document = Document()
    normal = document.styles["Normal"]
    normal.font.name = font
    normal.font.size = Pt(12 if arabic else 10.5)
    if arabic:
        rPr = normal.element.get_or_add_rPr()
        rFonts = rPr.find(qn("w:rFonts"))
        if rFonts is None:
            rFonts = OxmlElement("w:rFonts")
            rPr.append(rFonts)
        for attr in ("w:ascii", "w:hAnsi", "w:cs"):
            rFonts.set(qn(attr), font)
        sectPr = document.sections[0]._sectPr
        if sectPr.find(qn("w:bidi")) is None:
            sectPr.append(OxmlElement("w:bidi"))

    def para(value: str, *, size: float | None = None, bold: bool = False, color: str | None = None):
        paragraph = document.add_paragraph()
        run = paragraph.add_run(str(value or ""))
        run.bold = bold
        if size:
            run.font.size = Pt(size)
        if color:
            run.font.color.rgb = RGBColor.from_string(color)
        if arabic:
            _declare_font(run, font)
            paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
            _rtl_paragraph(paragraph)
        return paragraph

    def heading(value: str, level: int = 1):
        paragraph = document.add_heading(level=level)
        run = paragraph.add_run(str(value))
        if arabic:
            _declare_font(run, font)
            paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
            _rtl_paragraph(paragraph)
        return paragraph

    def page_break() -> None:
        document.add_paragraph().add_run().add_break(WD_BREAK.PAGE)

    def table(headers: list[str], rows: list[list[str]]):
        grid = document.add_table(rows=1, cols=len(headers))
        grid.style = "Table Grid"
        for index, header in enumerate(headers):
            cell = grid.rows[0].cells[index]
            cell.text = ""
            paragraph = cell.paragraphs[0]
            run = paragraph.add_run(str(header))
            run.bold = True
            if arabic:
                _declare_font(run, font)
                paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        for row in rows:
            cells = grid.add_row().cells
            for index, value in enumerate(row):
                cells[index].text = ""
                paragraph = cells[index].paragraphs[0]
                run = paragraph.add_run(str(value or ""))
                if arabic:
                    _declare_font(run, font)
                    paragraph.alignment = WD_ALIGN_PARAGRAPH.RIGHT
        if arabic:
            _rtl_table(grid)
        return grid

    meta = data.get("meta", {})
    company = data.get("company", {})

    heading(text["title"], level=0)
    para(company.get("canonical_name") or company.get("name") or "—", size=16, bold=True)
    para(
        f"{text['run']}: {str(meta.get('generated_at') or '')[:10]} · "
        f"{text['status']}: {status_word(meta.get('status'), locale)} · "
        f"{text['score']}: {meta.get('score') if meta.get('score') is not None else '—'}",
        size=10,
        color="555555",
    )

    summary = company.get("summary") or ""
    if summary:
        heading(text["summary"], level=1)
        para(summary)

    matches = data.get("matches") or []
    if matches:
        page_break()
        heading(text["matching"], level=1)
        table(
            [text["service"], text["score"], text["priority"], text["department"], text["rationale"]],
            [
                [
                    _labels()._service(item.get("service"), locale),
                    f"{round(float(item.get('score') or 0), 1)}/100",
                    _labels()._priority(item.get("priority"), locale)[1],
                    _labels()._department(item.get("department"), locale),
                    (item.get("rationale") or "")[:600],
                ]
                for item in matches
            ],
        )

    claims = data.get("claims") or []
    if claims:
        page_break()
        heading(text["claims"], level=1)
        for group in claims:
            # The payload carries the category label in both languages; the Word file prints one.
            raw_label = group.get("label")
            if isinstance(raw_label, dict):
                heading_text = raw_label.get(locale) or raw_label.get("en") or ""
            else:
                heading_text = str(raw_label or "")
            heading(heading_text, level=2)
            table(
                [text["claim"], text["type"], text["confidence"], text["source"]],
                [
                    [
                        item.get("statement") or "",
                        item.get("type") or "",
                        str(item.get("confidence") if item.get("confidence") is not None else ""),
                        item.get("source_url") or "",
                    ]
                    for item in group.get("items") or []
                    if _labels()._fits(item.get("statement"), locale)
                ],
            )

    sources = data.get("sources") or []
    if sources:
        page_break()
        heading(text["sources"], level=1)
        table(
            [text["link"], text["domain"], text["verification"]],
            [[item.get("url") or "", item.get("domain") or "",
              _labels()._verification_word(item.get("validation_status"), locale)] for item in sources],
        )

    people = data.get("decision_makers") or []
    if people:
        heading(text["people"], level=1)
        table(
            [text["role"], text["department"], text["seniority"], text["relevance"], text["verification"]],
            [
                [
                    item.get("role_title") or item.get("full_name") or "",
                    _labels()._department(item.get("department"), locale),
                    item.get("seniority") or "",
                    str(round(float(item.get("relevance_score") or 0), 2)),
                    _labels()._verification_word(item.get("verification_status"), locale),
                ]
                for item in people
            ],
        )

    strategy = data.get("strategy") or None
    if strategy:
        page_break()
        heading(text["strategy"], level=1)
        content = strategy.get("content") or {}
        rh = _labels()
        for key, value in content.items():
            # The twin and the other-language copy stay out: one report, one language.
            if str(key).endswith("_ar") or str(key).endswith("_other") or str(key) == "confidence":
                continue
            label = rh._strategy_label(str(key), locale)
            if isinstance(value, str) and value.strip():
                body = rh._strategy_entry_text(value, locale)
                if not rh._fits(body, locale):
                    continue
                if label:
                    para(label, bold=True)
                para(body)
            elif isinstance(value, list):
                entries = [rh._strategy_entry_text(entry, locale) for entry in value]
                entries = [entry for entry in entries if entry and rh._fits(entry, locale)]
                if not entries:
                    continue
                if label:
                    para(label, bold=True)
                for entry in entries:
                    para(f"• {entry}")
        drafts = [draft for draft in (strategy.get("email_drafts") or [])
                  if (draft.get("language") or locale) == locale]
        if drafts:
            heading(text["drafts"], level=1)
            table(
                [text["to_role"], text["subject"], text["body"]],
                [[d.get("to_role") or "", d.get("subject") or "", (d.get("body") or "")[:1200]] for d in drafts],
            )

    document.add_paragraph()
    para(f"{text['footer']} · {text['generated']}: {str(meta.get('generated_at') or '')[:19]}", size=9, color="777777")
    document.save(str(path))
