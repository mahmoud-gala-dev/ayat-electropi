"""Knowledge base and document management."""
from __future__ import annotations

import hashlib
import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Request, UploadFile
from sqlalchemy.orm import Session

from ..audit import log
from ..db import get_db
from ..models import KbDocument, KbVersion, User
from ..schemas import KbTextCreate, KbUpdate, KbUrlImport
from ..security import get_current_user, require_writer
from ..serializers import document as serialize_document
from ..services import kb as kb_service
from ..services.gemini import build_client
from ..services.sources import is_public_http
from ..services.taxonomy import KB_CATEGORIES, KB_CATEGORY_LABELS

router = APIRouter(prefix="/api/kb", tags=["knowledge-base"])

MAX_UPLOAD_BYTES = 20 * 1024 * 1024
ALLOWED_EXTENSIONS = (".pdf", ".docx", ".xlsx", ".pptx", ".txt", ".md", ".csv", ".json", ".html", ".htm")


@router.get("/taxonomy")
def taxonomy(user: User = Depends(get_current_user)):
    return {"categories": [{"key": k, "label": KB_CATEGORY_LABELS[k]} for k in KB_CATEGORIES]}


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
    return {"documents": [serialize_document(d) for d in rows]}


@router.post("/documents", status_code=201)
def create_document(payload: KbTextCreate, request: Request, user: User = Depends(require_writer),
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
    user: User = Depends(require_writer),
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


@router.post("/import-url", status_code=201)
def import_url(payload: KbUrlImport, request: Request, user: User = Depends(require_writer),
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
def update_document(document_id: str, payload: KbUpdate, request: Request, user: User = Depends(require_writer),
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
def delete_document(document_id: str, request: Request, user: User = Depends(require_writer),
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
                        change_note: str = Form(default=""), user: User = Depends(require_writer),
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
def reindex_document(document_id: str, request: Request, user: User = Depends(require_writer),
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
    results = kb_service.search(
        db, q, top_k=top_k, categories=[category] if category else None, client=build_client(db)
    )
    return {"results": results}
