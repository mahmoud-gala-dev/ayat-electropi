"""Export center: generate and download reports."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from ..audit import log
from ..db import get_db
from ..models import Claim, Report, ResearchRun, User, Company
from ..schemas import ExportRequest
from ..security import get_current_user, require_writer, require_write_access
from ..serializers import report as serialize_report
from ..services import exports as export_service

router = APIRouter(prefix="/api", tags=["exports"])


@router.post("/runs/{run_id}/exports", status_code=201)
def create_export(run_id: str, payload: ExportRequest, request: Request,
                  user: User = Depends(require_write_access), db: Session = Depends(get_db)):
    run = db.get(ResearchRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Research run not found")
    if payload.include_contacts and user.role not in {"admin", "analyst"}:
        raise HTTPException(status_code=403, detail="Contact data access is not permitted for this role")
    try:
        report = export_service.generate(
            db, run=run, fmt=payload.format, locale=payload.locale,
            user_id=user.id, include_contacts=payload.include_contacts,
        )
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    log(db, "export.created", user=user, request=request, entity_type="report", entity_id=report.id,
        meta={"format": report.format, "locale": report.locale, "contacts": payload.include_contacts})
    return serialize_report(report)


@router.get("/runs/{run_id}/export-languages")
def export_languages(run_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Which languages this run actually has a report in, so a single-language file is never a surprise."""
    run = db.get(ResearchRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Research run not found")
    rows = db.query(Report.locale).filter(Report.run_id == run_id).distinct().all()
    have = sorted({row[0] for row in rows if row[0]})
    claims = db.query(Claim).filter(Claim.run_id == run_id).count()
    claims_ar = db.query(Claim).filter(Claim.run_id == run_id, Claim.statement_ar != "").count()
    return {
        "run_id": run_id,
        "locales": {"ar": "ar" in have, "en": "en" in have},
        "missing": [locale for locale in ("ar", "en") if locale not in have],
        "content": {"claims": claims, "claims_with_arabic": claims_ar},
        "arabic_content_ready": claims == 0 or claims_ar == claims,
    }


@router.post("/runs/{run_id}/backfill-ar")
def backfill_arabic(run_id: str, request: Request, user: User = Depends(require_write_access),
                    db: Session = Depends(get_db)):
    """Write this run's Arabic content from its stored English, then render the Arabic report."""
    from ..services import backfill as backfill_service

    run = db.get(ResearchRun, run_id)
    if run is None:
        raise HTTPException(status_code=404, detail="Research run not found")
    if not (run.status or "").startswith("completed"):
        raise HTTPException(status_code=422, detail="Only a completed run can be backfilled")
    changed = backfill_service.backfill_run(db, run)
    report = export_service.generate(db, run=run, fmt="html", locale="ar", user_id=user.id)
    log(db, "export.backfilled_ar", user=user, request=request, entity_type="research_run",
        entity_id=run.id, meta=changed)
    return {"run_id": run.id, "changed": changed, "report": serialize_report(report)}


@router.post("/backfill-ar/all")
def backfill_all(request: Request, user: User = Depends(require_write_access),
                 db: Session = Depends(get_db)):
    """Backfill every completed run that has no Arabic report yet."""
    from ..services import backfill as backfill_service

    runs = (db.query(ResearchRun)
            .filter(ResearchRun.status.like("completed%"))
            .order_by(ResearchRun.created_at.desc()).all())
    done, skipped, failed = [], [], []
    for run in runs:
        has_arabic = (db.query(Report).filter(Report.run_id == run.id, Report.locale == "ar").first()
                      is not None)
        if has_arabic:
            skipped.append(run.id)
            continue
        try:
            changed = backfill_service.backfill_run(db, run)
            export_service.generate(db, run=run, fmt="html", locale="ar", user_id=user.id)
            done.append({"run_id": run.id, "changed": changed})
        except Exception as exc:  # noqa: BLE001 - one run failing must not stop the rest
            db.rollback()
            failed.append({"run_id": run.id, "error": str(exc)[:200]})
    log(db, "export.backfilled_ar_all", user=user, request=request, entity_type="research_run",
        meta={"done": len(done), "skipped": len(skipped), "failed": len(failed)})
    return {"completed_runs": len(runs), "backfilled": len(done), "already_arabic": len(skipped),
            "failed": failed, "runs": done}


@router.post("/backfill-city/all")
def backfill_city_all(request: Request, user: User = Depends(require_write_access),
                      db: Session = Depends(get_db)):
    """Place each company on the map from its own cited claims, and never from a guess."""
    from ..models import Company
    from ..services import city_backfill

    written = []
    for company in db.query(Company).all():
        value = city_backfill.backfill_company_city(db, company)
        if value:
            written.append({"company_id": company.id, "name": company.name, "city": value})
    log(db, "company.city_backfill", user=user, request=request, entity_type="company",
        entity_id="all", meta={"written": len(written)})
    return {"companies": db.query(Company).count(), "placed": len(written), "written": written}


@router.get("/reports")
def list_reports(run_id: str = "", user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(Report)
    if run_id:
        query = query.filter(Report.run_id == run_id)
    rows = query.order_by(Report.created_at.desc()).limit(300).all()
    out = []
    for report in rows:
        item = serialize_report(report)
        # A file name alone does not tell him whose report it is, so the row carries its owner and run.
        run = db.get(ResearchRun, report.run_id) if report.run_id else None
        company = db.get(Company, run.company_id) if run is not None and run.company_id else None
        item["company_name"] = getattr(company, "name", "") or ""
        item["company_id"] = getattr(company, "id", "") or ""
        item["run_created_at"] = run.created_at.isoformat() if run is not None and run.created_at else ""
        item["run_score"] = getattr(run, "score", None)
        out.append(item)
    return {"reports": out}


def _attachment_header(filename: str) -> str:
    """A Content-Disposition that survives an Arabic file name.

    HTTP headers are latin-1, so an Arabic name cannot travel in the plain filename parameter. The
    ASCII fallback keeps older clients working and RFC 5987 carries the real name.
    """
    from urllib.parse import quote

    ascii_name = "".join(ch if ord(ch) < 128 else "-" for ch in str(filename or "report")).replace('"', "")
    ascii_name = ascii_name.strip("-") or "report"
    return f"attachment; filename=\"{ascii_name}\"; filename*=UTF-8''{quote(str(filename or ascii_name))}"


@router.get("/reports/{report_id}/download")
def download_report(report_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    media = {
        "html": "text/html; charset=utf-8",
        "pdf": "application/pdf",
        "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "json": "application/json",
    }.get(report.format, "application/octet-stream")
    headers = {"Content-Disposition": _attachment_header(report.filename)}
    if report.data:
        return Response(content=report.data, media_type=media, headers=headers)
    path = Path(report.path or "")
    if path.exists():
        return FileResponse(path, media_type=media, headers=headers)
    # The container no longer has the file: build it again from the run it came from.
    run = db.get(ResearchRun, report.run_id)
    if run is None:
        raise HTTPException(status_code=410, detail="Report file is no longer available")
    blob = export_service.render_bytes(db, run, fmt=report.format, locale=report.locale)
    report.data = blob
    db.commit()
    return Response(content=blob, media_type=media, headers=headers)


@router.delete("/reports/{report_id}")
def delete_report(report_id: str, request: Request, user: User = Depends(require_write_access),
                  db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    try:
        Path(report.path or "").unlink(missing_ok=True)
    except OSError:
        pass
    db.delete(report)
    db.commit()
    log(db, "export.deleted", user=user, request=request, entity_type="report", entity_id=report_id)
    return {"ok": True}
