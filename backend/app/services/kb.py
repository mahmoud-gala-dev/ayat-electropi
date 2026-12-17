"""Knowledge base: parsing, chunking, embeddings, versioning and retrieval."""
from __future__ import annotations

import hashlib
import io
import re
from html.parser import HTMLParser
from typing import Iterable, Optional

import logging

from sqlalchemy import select, text
from sqlalchemy.orm import Session

from ..config import settings
from ..models import KbChunk, KbDocument, KbVersion
from .gemini import cosine, local_embed

logger = logging.getLogger("ayat.kb")

CHUNK_SIZE = 900
CHUNK_OVERLAP = 120
EMBED_BATCH = 32


class UnsupportedDocument(ValueError):
    pass


class _TextExtractor(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []
        self._skip = 0

    def handle_starttag(self, tag, attrs):
        if tag in {"script", "style", "noscript"}:
            self._skip += 1
        elif tag in {"p", "br", "div", "li", "h1", "h2", "h3", "tr"}:
            self.parts.append("\n")

    def handle_endtag(self, tag):
        if tag in {"script", "style", "noscript"} and self._skip:
            self._skip -= 1

    def handle_data(self, data):
        if not self._skip:
            self.parts.append(data)

    def text(self) -> str:
        return re.sub(r"\n{3,}", "\n\n", "".join(self.parts))


def html_to_text(html: str) -> str:
    parser = _TextExtractor()
    parser.feed(html)
    return parser.text()


def extract_text(filename: str, mime: str, data: bytes) -> str:
    name = (filename or "").lower()
    mime = (mime or "").lower()
    if name.endswith(".pdf") or "pdf" in mime:
        from pypdf import PdfReader

        reader = PdfReader(io.BytesIO(data))
        return "\n\n".join((page.extract_text() or "") for page in reader.pages)
    if name.endswith(".docx") or "wordprocessingml" in mime:
        import docx

        document = docx.Document(io.BytesIO(data))
        parts = [p.text for p in document.paragraphs]
        for table in document.tables:
            for row in table.rows:
                parts.append(" | ".join(cell.text for cell in row.cells))
        return "\n".join(parts)
    if name.endswith(".xlsx") or "spreadsheetml" in mime:
        import openpyxl

        workbook = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        lines: list[str] = []
        for sheet in workbook.worksheets:
            lines.append(f"# Sheet: {sheet.title}")
            for row in sheet.iter_rows(values_only=True):
                cells = [str(c) for c in row if c is not None]
                if cells:
                    lines.append(" | ".join(cells))
        return "\n".join(lines)
    if name.endswith(".pptx") or "presentationml" in mime:
        from pptx import Presentation

        presentation = Presentation(io.BytesIO(data))
        lines = []
        for index, slide in enumerate(presentation.slides, start=1):
            lines.append(f"# Slide {index}")
            for shape in slide.shapes:
                if shape.has_text_frame:
                    lines.append(shape.text_frame.text)
        return "\n".join(lines)
    if name.endswith((".html", ".htm")) or "html" in mime:
        return html_to_text(data.decode("utf-8", errors="ignore"))
    if name.endswith((".txt", ".md", ".csv", ".json", ".yaml", ".yml")) or mime.startswith("text/"):
        return data.decode("utf-8", errors="ignore")
    raise UnsupportedDocument(f"Unsupported document type: {filename or mime}")


def chunk_text(text: str, size: int = CHUNK_SIZE, overlap: int = CHUNK_OVERLAP) -> list[str]:
    normalized = re.sub(r"[ \t]+", " ", (text or "").strip())
    if not normalized:
        return []
    paragraphs = [p.strip() for p in re.split(r"\n{2,}", normalized) if p.strip()]
    chunks: list[str] = []
    current = ""
    for paragraph in paragraphs:
        if len(paragraph) > size:
            for start in range(0, len(paragraph), size - overlap):
                piece = paragraph[start:start + size]
                if piece.strip():
                    chunks.append(piece.strip())
            continue
        if len(current) + len(paragraph) + 2 <= size:
            current = f"{current}\n\n{paragraph}".strip()
        else:
            if current:
                chunks.append(current)
            current = paragraph
    if current:
        chunks.append(current)
    return chunks


def _embed(client, texts: list[str]) -> tuple[list[list[float]], str]:
    """The vectors, and the name of what actually produced them.

    The name matters: recording the chat model here made a knowledge base built by the local hasher
    claim embeddings from a model that produces none, which is how a stale index stayed invisible.
    """
    vectors: list[list[float]] = []
    source = ""
    for start in range(0, len(texts), EMBED_BATCH):
        batch = texts[start:start + EMBED_BATCH]
        try:
            produced = client.embed(batch)
            vectors.extend(produced)
            source = source or f"gemini:{getattr(client, 'embedding_model', '') or 'embedding'}"
        except Exception:  # noqa: BLE001 - keep ingestion working offline
            vectors.extend(local_embed(batch))
            source = "local-hash-256"
    return vectors, source


def create_document(
    db: Session,
    *,
    user_id: str,
    title: str,
    category: str,
    text: str,
    description: str = "",
    tags: Optional[list[str]] = None,
    language: str = "en",
    source_type: str = "text",
    source_ref: str = "",
    filename: str = "",
    checksum: str = "",
    client=None,
) -> KbDocument:
    document = KbDocument(
        title=title,
        category=category,
        description=description,
        tags=tags or [],
        language=language,
        source_type=source_type,
        source_ref=source_ref,
        created_by=user_id,
        status="processing",
        current_version=1,
    )
    db.add(document)
    db.flush()
    version = KbVersion(
        document_id=document.id,
        version=1,
        filename=filename,
        checksum=checksum,
        change_note="initial version",
        created_by=user_id,
    )
    db.add(version)
    db.flush()
    _index_version(db, document, version, text, client)
    db.commit()
    db.refresh(document)
    return document


def add_version(
    db: Session,
    document: KbDocument,
    *,
    user_id: str,
    text: str,
    filename: str = "",
    checksum: str = "",
    change_note: str = "",
    client=None,
) -> KbVersion:
    next_version = int(document.current_version or 1) + 1
    version = KbVersion(
        document_id=document.id,
        version=next_version,
        filename=filename,
        checksum=checksum,
        change_note=change_note or f"version {next_version}",
        created_by=user_id,
    )
    db.add(version)
    db.flush()
    document.current_version = next_version
    _index_version(db, document, version, text, client)
    db.commit()
    db.refresh(document)
    return version


def reindex(db: Session, document: KbDocument, *, client=None, text: Optional[str] = None) -> int:
    version = (
        db.execute(
            select(KbVersion)
            .where(KbVersion.document_id == document.id, KbVersion.version == document.current_version)
            .order_by(KbVersion.created_at.desc())
        ).scalars().first()
    )
    if text is None:
        text = ""
        stored = getattr(version, "text", "") if version is not None else ""
        if stored:
            text = stored
        elif version and version.text_path:
            try:
                with open(version.text_path, "r", encoding="utf-8") as handle:
                    text = handle.read()
            except OSError:
                text = ""
        if text:
            # The uploads directory does not survive a restart; keep the text in the row from now on.
            version.text = text
    if not text:
        # No text anywhere: keep the existing chunks and say so instead of zeroing the document.
        return -1
    _index_version(db, document, version, text, client)
    db.commit()
    return document.chunk_count or 0


def _index_version(db: Session, document: KbDocument, version: Optional[KbVersion], text: str, client) -> None:
    from .gemini import build_client  # local import avoids an import cycle

    client = client or build_client(db)
    chunks = chunk_text(text)
    db.query(KbChunk).filter(
        KbChunk.document_id == document.id, KbChunk.version == document.current_version
    ).delete()
    if version is not None:
        version.text = text
        settings.ensure_dirs()
        path = settings.data_dir / "uploads" / f"{document.id}-v{version.version}.txt"
        try:
            path.write_text(text, encoding="utf-8")
            version.text_path = str(path)
        except OSError:
            version.text_path = ""
    if not chunks:
        document.status = "failed"
        document.chunk_count = 0
        return
    vectors, model = _embed(client, chunks)
    for ordinal, (chunk, vector) in enumerate(zip(chunks, vectors)):
        db.add(
            KbChunk(
                document_id=document.id,
                version=document.current_version,
                ordinal=ordinal,
                text=chunk,
                tokens=len(chunk.split()),
                embedding=vector,
                embedding_model=model,
            )
        )
    document.chunk_count = len(chunks)
    document.embedding_model = model
    document.status = "ready"
    db.flush()
    created = (db.query(KbChunk)
               .filter(KbChunk.document_id == document.id, KbChunk.version == document.current_version)
               .order_by(KbChunk.ordinal).all())
    _persist_pg_vectors(db, [chunk.id for chunk in created], vectors)


def _persist_pg_vectors(db: Session, chunk_ids: list[str], vectors: list[list[float]]) -> None:
    """Mirror embeddings into the pgvector column when the database supports it.

    A failed statement aborts the whole Postgres transaction, so the mirror runs inside its own
    savepoint: the chunk rows and their JSON embeddings still commit when pgvector is missing.
    """
    if db.bind is None or db.bind.dialect.name != "postgresql":
        return
    try:
        with db.begin_nested():
            # The ids have to be the chunks that were just embedded, in the same order: picking the
            # newest rows by id silently wrote vectors onto the wrong chunks.
            for chunk_id, vector in zip(chunk_ids, vectors):
                db.execute(
                    text("UPDATE kb_chunks SET embedding_vec = CAST(:vec AS vector) WHERE id = :id"),
                    {"vec": "[" + ",".join(f"{v:.6f}" for v in vector) + "]", "id": chunk_id},
                )
    except Exception:  # noqa: BLE001 - pgvector is optional; JSON embeddings remain authoritative
        logger.warning("pgvector mirror failed; falling back to JSON embeddings", exc_info=False)


def _pg_search(db: Session, query_vector: list[float], limit: int,
               categories: Optional[Iterable[str]], document_ids: Optional[Iterable[str]]) -> list[dict]:
    if db.bind is None or db.bind.dialect.name != "postgresql":
        return []
    try:
        sql = (
            "SELECT c.id, c.document_id, c.version, c.ordinal, c.text, d.title, d.category, "
            "1 - (c.embedding_vec <=> CAST(:vec AS vector)) AS score "
            "FROM kb_chunks c JOIN kb_documents d ON d.id = c.document_id "
            "WHERE c.version = d.current_version AND c.embedding_vec IS NOT NULL "
        )
        params: dict = {"vec": "[" + ",".join(f"{v:.6f}" for v in query_vector) + "]", "limit": limit}
        if categories:
            sql += "AND d.category = ANY(:categories) "
            params["categories"] = list(categories)
        if document_ids:
            sql += "AND c.document_id = ANY(:documents) "
            params["documents"] = list(document_ids)
        sql += "ORDER BY c.embedding_vec <=> CAST(:vec AS vector) LIMIT :limit"
        rows = db.execute(text(sql), params).mappings().all()
        return [
            {
                "chunk_id": row["id"],
                "document_id": row["document_id"],
                "document_title": row["title"],
                "category": row["category"],
                "version": row["version"],
                "ordinal": row["ordinal"],
                "score": round(float(row["score"]), 4),
                "text": row["text"],
            }
            for row in rows
        ]
    except Exception as exc:  # noqa: BLE001
        # Postgres aborts the whole transaction when a statement fails, so the portable query that
        # follows would fail too ("current transaction is aborted"). Roll back first, otherwise the
        # caller gets a dead session and the run stalls with no error to show for it.
        db.rollback()
        logger.warning("pgvector query unavailable (%s); using portable cosine ranking", exc)
        return []


def latest_chunks(db: Session, document_id: str) -> list[KbChunk]:
    document = db.get(KbDocument, document_id)
    if document is None:
        return []
    return list(
        db.execute(
            select(KbChunk)
            .where(KbChunk.document_id == document_id, KbChunk.version == document.current_version)
            .order_by(KbChunk.ordinal)
        ).scalars()
    )


def search(
    db: Session,
    query: str,
    *,
    top_k: int = 8,
    categories: Optional[Iterable[str]] = None,
    document_ids: Optional[Iterable[str]] = None,
    client=None,
    meta: Optional[dict] = None,
) -> list[dict]:
    if not query.strip():
        return []
    from .gemini import build_client

    client = client or build_client(db)
    embedder = "gemini"
    embedder_error = ""
    try:
        query_vector = client.embed([query])[0]
    except Exception as exc:  # noqa: BLE001 - the reason travels back to the caller
        embedder = "local"
        embedder_error = f"{type(exc).__name__}: {exc}"[:300]
        query_vector = local_embed([query])[0]
    vector_results = _pg_search(db, query_vector, top_k, categories, document_ids)
    if meta is not None:
        meta.update({"embedder": embedder, "embedder_error": embedder_error,
                     "ranked_by": "pgvector" if vector_results else "portable cosine"})
    if vector_results:
        return vector_results
    statement = select(KbChunk).join(KbDocument, KbDocument.id == KbChunk.document_id)
    statement = statement.where(KbChunk.version == KbDocument.current_version)
    if categories:
        statement = statement.where(KbDocument.category.in_(list(categories)))
    if document_ids:
        statement = statement.where(KbChunk.document_id.in_(list(document_ids)))
    rows = list(db.execute(statement).scalars())
    scored = [(cosine(query_vector, chunk.embedding or []), chunk) for chunk in rows]
    scored.sort(key=lambda item: item[0], reverse=True)
    results = []
    for score, chunk in scored[:top_k]:
        document = db.get(KbDocument, chunk.document_id)
        results.append({
            "chunk_id": chunk.id,
            "document_id": chunk.document_id,
            "document_title": document.title if document else "",
            "category": document.category if document else "",
            "version": chunk.version,
            "ordinal": chunk.ordinal,
            "score": round(float(score), 4),
            "text": chunk.text,
        })
    return results
