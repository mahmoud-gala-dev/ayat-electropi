"""Knowledge base and document management."""
from __future__ import annotations

import hashlib
import logging
import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session

from ..audit import log
from ..db import get_db
from ..models import KbChunk, KbDocument, KbVersion, User
from ..schemas import KbTextCreate, KbUpdate, KbUrlImport
from ..security import get_current_user, require_admin, require_writer, require_write_access
from ..serializers import document as serialize_document
from ..services import kb as kb_service
from ..services import kb_archive
from ..services.gemini import build_client
from ..services.sources import is_public_http
from ..services.taxonomy import KB_CATEGORIES, KB_CATEGORY_LABELS

router = APIRouter(prefix="/api/kb", tags=["knowledge-base"])
logger = logging.getLogger(__name__)

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
ALLOWED_EXTENSIONS = (".pdf", ".docx", ".xlsx", ".pptx", ".txt", ".md", ".csv", ".json", ".html", ".htm")


@router.get("/taxonomy")
def taxonomy(user: User = Depends(get_current_user)):
    return {"categories": [{"key": k, "label": KB_CATEGORY_LABELS[k]} for k in KB_CATEGORIES]}


@router.post("/embedding-probe")
def embedding_probe(request: Request, user: User = Depends(require_write_access), db: Session = Depends(get_db)):
    """One short embedding call against the configured model, so a retired model shows up as an error
    instead of a silent fallback to the local hasher."""
    from ..config import settings as app_settings
    from ..services import settings_service

    client = build_client(db)
    model = settings_service.get(db, "gemini_embedding_model", "") or app_settings.embedding_model_default
    out = {"model": model, "ok": False, "dimension": 0, "error": "", "calls": 1}
    try:
        vectors = client.embed(["ayat embedding probe"])
        out["ok"] = True
        out["dimension"] = len(vectors[0]) if vectors else 0
    except Exception as exc:  # noqa: BLE001 - the failure text is the finding
        out["error"] = f"{type(exc).__name__}: {exc}"[:300]
    return out


@router.post("/reindex-all")
def reindex_all(request: Request, limit: int = 1000, skip: int = 0,
                user: User = Depends(require_write_access), db: Session = Depends(get_db)):
    """Re-embed every document with the configured embedder, and report what came back."""
    from ..services import settings_service

    client = build_client(db)
    documents = (db.query(KbDocument).order_by(KbDocument.created_at)
                 .offset(max(skip, 0)).limit(max(1, min(limit, 1000))).all())
    done = 0
    failed: list[dict] = []
    for document in documents:
        try:
            count = kb_service.reindex(db, document, client=client)
            if count < 0:
                db.rollback()
                failed.append({"document": document.title, "reason": "no stored text to re-embed"})
                continue
            db.commit()
            done += 1
        except Exception as exc:  # noqa: BLE001 - one document must not stop the rest
            db.rollback()
            failed.append({"document": document.title, "reason": f"{type(exc).__name__}: {exc}"[:200]})
    rows = db.query(KbChunk.embedding_model, KbChunk.embedding).all()
    models = sorted({model for model, _ in rows if model})
    dimensions = sorted({len(embedding) for _, embedding in rows if isinstance(embedding, list)})
    log(db, "kb.reindexed_all", user=user, request=request, entity_type="kb_document",
        meta={"documents": done, "failed": len(failed), "models": models})
    return {
        "documents_reindexed": done,
        "documents_failed": len(failed),
        "failures": failed[:20],
        "embedding_models": models,
        "dimensions": dimensions,
        "embedding_model_setting": settings_service.get(db, "gemini_embedding_model", ""),
    }


@router.get("/reindex-status")
def reindex_status(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    """Whether the stored chunk vectors match the embedder the app is configured to use now.

    Adding an embedding key changes the vector size, and stale vectors would keep answering searches
    with the old model's geometry, so the app says so instead of searching quietly.
    """
    from ..services import settings_service

    target_model = (settings_service.get(db, "gemini_embedding_model", "") or "").strip()
    has_key = bool(settings_service.get(db, "gemini_api_key", ""))
    rows = db.query(KbChunk.embedding_model).distinct().all()
    stored_models = sorted({row[0] for row in rows if row[0]})
    dimensions = [len(chunk[0]) for chunk in db.query(KbChunk.embedding).limit(200).all() if isinstance(chunk[0], list)]
    stored_dimension = max(set(dimensions), key=dimensions.count) if dimensions else None
    target_dimension = 768 if has_key else 256
    documents = db.query(KbDocument).count()
    other_models = [name for name in stored_models if name != f"gemini:{target_model}"]
    needs_reindex = bool(documents) and (
        stored_dimension is None or stored_dimension != target_dimension or bool(other_models))
    return {
        "needs_reindex": needs_reindex,
        "stored_dimension": stored_dimension,
        "target_dimension": target_dimension,
        "stored_models": stored_models,
        "chunks_from_other_models": {name: db.query(KbChunk).filter(KbChunk.embedding_model == name).count()
                                     for name in other_models},
        "target_model": target_model,
        "has_embedding_key": has_key,
        "documents": db.query(KbDocument).count(),
        "message": (
            "The knowledge base has no stored vectors. Re-index the documents so search and "
            "matching have something to compare against."
            if needs_reindex and stored_dimension is None else
            "The stored vectors were built at a different size than the current embedder produces. "
            "Re-index the documents so search and matching use the new model."
            if needs_reindex else "Stored vectors match the current embedder."
        ),
    }


@router.get("/documents")
def list_documents(
    q: str = Query(default="", max_length=200),
    category: str = Query(default="", max_length=60),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(KbDocument)
    if q:
        query = query.filter(KbDocument.title.ilike(f"%{q.lower()}%"))
    if category:
        query = query.filter(KbDocument.category == category)
    rows = query.order_by(KbDocument.updated_at.desc()).all()
    ids = [d.id for d in rows]
    with_text = set()
    if ids:
        with_text = {
            document_id for (document_id,) in db.query(KbVersion.document_id).filter(
                KbVersion.document_id.in_(ids), KbVersion.text != "").all()
        }
    return {"documents": [serialize_document(d, has_text=d.id in with_text) for d in rows]}


@router.post("/documents", status_code=201)
def create_document(payload: KbTextCreate, request: Request, user: User = Depends(require_write_access),
                    db: Session = Depends(get_db)):
    if payload.category not in KB_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Unknown category. Valid: {', '.join(KB_CATEGORIES)}")
    document = kb_service.create_document(
        db,
        user_id=user.id,
        title=payload.title,
        category=payload.category,
        text=payload.text,
        description=payload.description,
        tags=payload.tags,
        language=payload.language,
        source_type="text",
        checksum=hashlib.sha256(payload.text.encode("utf-8")).hexdigest(),
    )
    log(db, "kb.document_created", user=user, request=request, entity_type="kb_document", entity_id=document.id,
        meta={"title": document.title, "category": document.category})
    return serialize_document(document)


@router.post("/upload", status_code=201)
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    title: str = Form(default=""),
    category: str = Form(default="company_profile"),
    description: str = Form(default=""),
    tags: str = Form(default=""),
    language: str = Form(default="en"),
    user: User = Depends(require_write_access),
    db: Session = Depends(get_db),
):
    filename = file.filename or "upload"
    if not filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise HTTPException(status_code=422, detail=f"Unsupported file type. Allowed: {', '.join(ALLOWED_EXTENSIONS)}")
    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 20 MB limit")
    if category not in KB_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Unknown category. Valid: {', '.join(KB_CATEGORIES)}")
    try:
        text = kb_service.extract_text(filename, file.content_type or "", data)
    except kb_service.UnsupportedDocument as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    if len(text.strip()) < 20:
        raise HTTPException(status_code=422, detail="No extractable text found in the uploaded file")
    document = kb_service.create_document(
        db,
        user_id=user.id,
        title=title.strip() or filename,
        category=category,
        text=text,
        description=description,
        tags=[t.strip() for t in tags.split(",") if t.strip()],
        language=language if language in {"ar", "en"} else "en",
        source_type="upload",
        filename=filename,
        checksum=hashlib.sha256(data).hexdigest(),
    )
    log(db, "kb.document_uploaded", user=user, request=request, entity_type="kb_document", entity_id=document.id,
        meta={"filename": filename, "bytes": len(data), "chunks": document.chunk_count})
    return serialize_document(document)


def _unreadable_reason(filename: str) -> str:
    """A plain sentence about a file we could not open, with no exception text in it."""
    suffix = ("." + filename.rsplit(".", 1)[-1].lower()) if "." in filename else ""
    if suffix:
        return f"could not be read as a {suffix} document"
    return "could not be read as a document"


def _import_member(db: Session, *, user: User, request: Request, data: bytes, filename: str,
                   category: str, source_type: str, source_ref: str = "") -> dict:
    """Import one file's bytes: dedupe by content, extract, create, and report what happened."""
    checksum = hashlib.sha256(data).hexdigest()
    existing = db.query(KbVersion).filter(KbVersion.checksum == checksum).first()
    if existing is not None:
        document = db.get(KbDocument, existing.document_id)
        if document is not None and not (getattr(existing, "text", "") or "").strip():
            # The same file is already recorded but its text was lost, so a plain "already there"
            # would leave an empty document forever. Take this upload as the restore.
            try:
                restored = kb_service.extract_text(filename, "", data)
            except Exception:  # noqa: BLE001 - fall through to the skip below
                restored = ""
            if len(restored.strip()) >= 20:
                chunks = kb_service.reindex(db, document, text=restored)
                log(db, "kb.document_restored", user=user, request=request, entity_type="kb_document",
                    entity_id=document.id, meta={"filename": filename, "chunks": chunks})
                return {
                    "filename": filename,
                    "path": source_ref or filename,
                    "status": "imported",
                    "reason": "restored the stored text of a document that had none",
                    "document_id": document.id,
                    "document_title": document.title,
                    "chunks": chunks,
                    "category": document.category,
                }
        return {
            "filename": filename,
            "path": source_ref or filename,
            "status": "skipped",
            "reason": "already in the knowledge base (same content)",
            "document_id": existing.document_id,
            "document_title": document.title if document else "",
        }
    try:
        text = kb_service.extract_text(filename, "", data)
    except kb_service.UnsupportedDocument as exc:
        return {"filename": filename, "path": source_ref or filename, "status": "skipped", "reason": str(exc)}
    except Exception as exc:  # noqa: BLE001 - one broken file must never fail the whole archive
        # The row says what the person needs to know; the exception itself goes to the audit log.
        logger.warning("kb: could not extract %s: %s: %s", filename, type(exc).__name__, exc)
        log(db, "kb.import_unreadable", user=user, request=request, entity_type="kb_document",
            meta={"filename": filename, "error": f"{type(exc).__name__}: {exc}"[:400]})
        return {"filename": filename, "path": source_ref or filename, "status": "failed",
                "reason": _unreadable_reason(filename)}
    if len(text.strip()) < 20:
        return {"filename": filename, "path": source_ref or filename, "status": "skipped",
                "reason": "no extractable text found"}
    try:
        document = kb_service.create_document(
            db,
            user_id=user.id,
            title=filename,
            category=category,
            text=text,
            description=source_ref or "",
            source_type=source_type,
            source_ref=source_ref,
            filename=filename,
            checksum=checksum,
        )
    except Exception as exc:  # noqa: BLE001
        db.rollback()
        return {"filename": filename, "path": source_ref or filename, "status": "failed",
                "reason": f"could not index this file: {type(exc).__name__}: {exc}"[:300]}
    log(db, "kb.document_uploaded", user=user, request=request, entity_type="kb_document",
        entity_id=document.id,
        meta={"filename": filename, "bytes": len(data), "chunks": document.chunk_count,
              "source": source_type, "path": source_ref})
    return {"filename": filename, "path": source_ref or filename, "status": "imported",
            "reason": "", "document_id": document.id, "document_title": document.title,
            "chunks": document.chunk_count, "category": document.category}


@router.post("/delete-all")
def delete_all_documents(payload: dict | None = None, request: Request = None,
                         user: User = Depends(require_admin), db: Session = Depends(get_db)):
    """Remove every knowledge base document, its stored text and its vectors.

    Destructive on purpose and guarded twice: admin only, and the caller must send the word DELETE.
    A call without it reports what would go and changes nothing. Research runs, companies, reports,
    contacts, strategies and settings are not touched.
    """
    from ..config import settings

    documents = db.query(KbDocument).all()
    counts = {
        "documents": len(documents),
        "versions": db.query(KbVersion).count(),
        "chunks": db.query(KbChunk).count(),
    }
    if str((payload or {}).get("confirm") or "").strip().upper() != "DELETE":
        return {
            "deleted": False,
            "requires_confirmation": True,
            "word": "DELETE",
            "will_remove": counts,
            "message": "Type DELETE to remove every knowledge base document.",
        }
    document_ids = [document.id for document in documents]
    # A match keeps its score and its evidence, but it cannot keep pointing at a document that is
    # about to disappear: the reference is cleared, the run's result stays readable.
    from ..models import Match
    db.query(Match).filter(Match.document_id.isnot(None)).update(
        {Match.document_id: None}, synchronize_session=False)
    db.query(KbChunk).delete(synchronize_session=False)
    db.query(KbVersion).delete(synchronize_session=False)
    db.query(KbDocument).delete(synchronize_session=False)
    db.commit()
    # The uploads folder is a convenience copy; clear it too, and never fail on a missing file.
    for document_id in document_ids:
        for path in (settings.data_dir / "uploads").glob(f"{document_id}-v*.txt"):
            try:
                path.unlink()
            except OSError:
                pass
    log(db, "kb.deleted_all", user=user, request=request, entity_type="kb_document",
        meta=counts)
    return {
        "deleted": True,
        "removed": counts,
        "remaining": {
            "documents": db.query(KbDocument).count(),
            "versions": db.query(KbVersion).count(),
            "chunks": db.query(KbChunk).count(),
        },
    }


@router.post("/upload-batch", status_code=201)
async def upload_batch(
    request: Request,
    files: list[UploadFile] = File(...),
    category: str = Form(default="company_profile"),
    user: User = Depends(require_write_access),
    db: Session = Depends(get_db),
):
    """Many files in one request, each reported separately so one bad file never sinks the batch."""
    if category not in KB_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Unknown category. Valid: {', '.join(KB_CATEGORIES)}")
    results = []
    for upload in files:
        filename = upload.filename or "upload"
        if not filename.lower().endswith(ALLOWED_EXTENSIONS):
            results.append({"filename": filename, "path": filename, "status": "skipped",
                            "reason": "unsupported file type"})
            continue
        data = await upload.read()
        if len(data) > MAX_UPLOAD_BYTES:
            results.append({"filename": filename, "path": filename, "status": "failed",
                            "reason": f"larger than the {MAX_UPLOAD_BYTES // (1024 * 1024)} MB limit"})
            continue
        results.append(_import_member(db, user=user, request=request, data=data, filename=filename,
                                      category=category, source_type="upload"))
    return {"summary": _summary(results), "results": results}


@router.post("/upload-archive", status_code=201)
async def upload_archive(
    request: Request,
    file: UploadFile = File(...),
    category: str = Form(default="company_profile"),
    user: User = Depends(require_write_access),
    db: Session = Depends(get_db),
):
    """A zip archive: extracted on the server inside hard limits, imported with its folder tree."""
    filename = file.filename or "archive.zip"
    if not filename.lower().endswith(".zip"):
        raise HTTPException(status_code=422, detail="Upload a .zip archive here, or use the file upload for a single document")
    if category not in KB_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Unknown category. Valid: {', '.join(KB_CATEGORIES)}")
    blob = await file.read()
    try:
        members, rejected = kb_archive.read_archive(
            blob,
            allowed_extensions=ALLOWED_EXTENSIONS,
            default_category=category,
            valid_categories=KB_CATEGORIES,
        )
    except kb_archive.ArchiveError as exc:
        raise HTTPException(status_code=exc.status, detail=str(exc)) from exc

    results = [_import_member(db, user=user, request=request, data=member.data, filename=member.name,
                              category=member.category, source_type="archive", source_ref=member.path)
               for member in members]
    results.extend({"filename": entry.path.rsplit("/", 1)[-1], "path": entry.path,
                    "status": "skipped", "reason": entry.reason} for entry in rejected)
    summary = _summary(results)
    summary.update({"archive": filename, "archive_bytes": len(blob),
                    "expanded_bytes": sum(len(member.data) for member in members),
                    "limits": {
                        "archive_mb": kb_archive.MAX_ARCHIVE_BYTES // (1024 * 1024),
                        "expanded_mb": kb_archive.MAX_EXPANDED_BYTES // (1024 * 1024),
                        "files": kb_archive.MAX_ENTRIES,
                        "file_mb": kb_archive.MAX_ENTRY_BYTES // (1024 * 1024),
                    }})
    return {"summary": summary, "results": results}


def _summary(results: list[dict]) -> dict:
    imported = [row for row in results if row["status"] == "imported"]
    return {
        "total": len(results),
        "imported": len(imported),
        "skipped": len([row for row in results if row["status"] == "skipped"]),
        "failed": len([row for row in results if row["status"] == "failed"]),
        "chunks": sum(int(row.get("chunks") or 0) for row in imported),
        "categories": sorted({row.get("category", "") for row in imported if row.get("category")}),
    }


@router.post("/import-url", status_code=201)
def import_url(payload: KbUrlImport, request: Request, user: User = Depends(require_write_access),
               db: Session = Depends(get_db)):
    if not is_public_http(payload.url):
        raise HTTPException(status_code=422, detail="Only public http(s) URLs can be imported")
    if payload.category not in KB_CATEGORIES:
        raise HTTPException(status_code=422, detail=f"Unknown category. Valid: {', '.join(KB_CATEGORIES)}")
    try:
        response = httpx.get(payload.url, timeout=30, follow_redirects=True,
                             headers={"User-Agent": "AyatElectroPi/1.0 (+knowledge-import)"})
        response.raise_for_status()
    except httpx.HTTPError as exc:
        raise HTTPException(status_code=502, detail=f"Could not fetch the URL: {exc}") from exc
    text = kb_service.html_to_text(response.text)
    if len(text.strip()) < 40:
        raise HTTPException(status_code=422, detail="The page did not contain enough text to import")
    document = kb_service.create_document(
        db,
        user_id=user.id,
        title=payload.title.strip() or payload.url,
        category=payload.category,
        text=text,
        description=payload.description,
        tags=payload.tags,
        source_type="url",
        source_ref=payload.url,
        checksum=hashlib.sha256(text.encode("utf-8")).hexdigest(),
    )
    log(db, "kb.document_imported", user=user, request=request, entity_type="kb_document", entity_id=document.id,
        meta={"url": payload.url})
    return serialize_document(document)


@router.get("/documents/{document_id}")
def get_document(document_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    document = db.get(KbDocument, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    versions = db.query(KbVersion).filter(KbVersion.document_id == document.id).order_by(KbVersion.version).all()
    return serialize_document(document, versions=versions)


@router.patch("/documents/{document_id}")
def update_document(document_id: str, payload: KbUpdate, request: Request, user: User = Depends(require_write_access),
                    db: Session = Depends(get_db)):
    document = db.get(KbDocument, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    for field, value in payload.model_dump(exclude_none=True).items():
        setattr(document, field, value)
    db.commit()
    log(db, "kb.document_updated", user=user, request=request, entity_type="kb_document", entity_id=document.id,
        meta=payload.model_dump(exclude_none=True))
    return serialize_document(document)


@router.delete("/documents/{document_id}")
def delete_document(document_id: str, request: Request, user: User = Depends(require_write_access),
                    db: Session = Depends(get_db)):
    document = db.get(KbDocument, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    from ..models import KbChunk

    db.query(KbChunk).filter(KbChunk.document_id == document.id).delete(synchronize_session=False)
    db.query(KbVersion).filter(KbVersion.document_id == document.id).delete(synchronize_session=False)
    db.delete(document)
    db.commit()
    log(db, "kb.document_deleted", user=user, request=request, entity_type="kb_document", entity_id=document_id)
    return {"ok": True}


@router.post("/documents/{document_id}/versions", status_code=201)
async def upload_version(document_id: str, request: Request, file: UploadFile = File(...),
                        change_note: str = Form(default=""), user: User = Depends(require_write_access),
                        db: Session = Depends(get_db)):
    document = db.get(KbDocument, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    filename = file.filename or "upload"
    if not filename.lower().endswith(ALLOWED_EXTENSIONS):
        raise HTTPException(status_code=422, detail=f"Unsupported file type. Allowed: {', '.join(ALLOWED_EXTENSIONS)}")
    data = await file.read()
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="File exceeds the 20 MB limit")
    text = kb_service.extract_text(filename, file.content_type or "", data)
    version = kb_service.add_version(
        db, document, user_id=user.id, text=text, filename=filename,
        checksum=hashlib.sha256(data).hexdigest(), change_note=change_note,
    )
    log(db, "kb.version_added", user=user, request=request, entity_type="kb_document", entity_id=document.id,
        meta={"version": version.version, "filename": filename})
    return {"document": serialize_document(document), "version": version.version}


@router.post("/documents/{document_id}/reindex")
def reindex_document(document_id: str, request: Request, user: User = Depends(require_write_access),
                     db: Session = Depends(get_db)):
    document = db.get(KbDocument, document_id)
    if document is None:
        raise HTTPException(status_code=404, detail="Document not found")
    count = kb_service.reindex(db, document, client=build_client(db))
    log(db, "kb.reindexed", user=user, request=request, entity_type="kb_document", entity_id=document.id,
        meta={"chunks": count})
    return {"ok": True, "chunks": count}


@router.get("/documents/{document_id}/chunks")
def document_chunks(document_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    chunks = kb_service.latest_chunks(db, document_id)
    return {
        "chunks": [
            {"id": c.id, "ordinal": c.ordinal, "text": c.text, "tokens": c.tokens, "model": c.embedding_model}
            for c in chunks
        ]
    }


@router.get("/search")
def search(q: str = Query(min_length=2), category: str = "", top_k: int = Query(default=8, ge=1, le=30),
           user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    meta: dict = {}
    results = kb_service.search(
        db, q, top_k=top_k, categories=[category] if category else None, client=build_client(db),
        meta=meta,
    )
    # Say how the answer was produced, so "pgvector is the path" is checkable from the response
    # rather than assumed from a stage detail.
    return {"results": results, **meta}
