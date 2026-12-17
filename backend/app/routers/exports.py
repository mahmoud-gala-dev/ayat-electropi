"""Export center: generate and download reports."""
from __future__ import annotations

from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import FileResponse, Response
from sqlalchemy.orm import Session

from ..audit import log
from ..db import get_db
from ..models import Report, ResearchRun, User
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


@router.get("/reports")
def list_reports(run_id: str = "", user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    query = db.query(Report)
    if run_id:
        query = query.filter(Report.run_id == run_id)
    rows = query.order_by(Report.created_at.desc()).limit(100).all()
    return {"reports": [serialize_report(r) for r in rows]}


@router.get("/reports/{report_id}/download")
def download_report(report_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    report = db.get(Report, report_id)
    if report is None:
        raise HTTPException(status_code=404, detail="Report not found")
    media = {
        "html": "text/html; charset=utf-8",
        "pdf": "application/pdf",
        "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        "json": "application/json",
    }.get(report.format, "application/octet-stream")
    headers = {"Content-Disposition": f'attachment; filename="{report.filename}"'}
    if report.data:
        return Response(content=report.data, media_type=media, headers=headers)
    path = Path(report.path or "")
    if path.exists():
        return FileResponse(path, media_type=media, filename=report.filename)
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
