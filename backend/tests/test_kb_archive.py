"""ZIP import: safe paths, hard limits, folder structure, dedupe, and a per-file verdict."""
from __future__ import annotations

import io
import zipfile

import pytest
from fastapi.testclient import TestClient

from app.services import kb_archive


def build_zip(entries: dict[str, bytes]) -> bytes:
    buffer = io.BytesIO()
    with zipfile.ZipFile(buffer, "w", zipfile.ZIP_DEFLATED) as archive:
        for name, data in entries.items():
            archive.writestr(name, data)
    return buffer.getvalue()


DOC = b"ElectroPi provides maintenance planning and CMMS implementation for food factories. " * 4


def test_nested_folders_import_with_their_category():
    blob = build_zip({
        "pricing/2026-price-list.txt": DOC,
        "case_studies/vezeeta/vezeeta-case.md": DOC,
        "notes/readme.pdf": b"%PDF-1.4 not really",
        "images/photo.png": b"\x89PNG\r\n",
    })
    members, rejected = kb_archive.read_archive(
        blob, allowed_extensions=(".pdf", ".txt", ".md"), default_category="company_profile",
        valid_categories=("company_profile", "pricing", "case_studies"),
    )
    by_path = {member.path: member for member in members}
    assert set(by_path) == {"pricing/2026-price-list.txt", "case_studies/vezeeta/vezeeta-case.md", "notes/readme.pdf"}
    assert by_path["pricing/2026-price-list.txt"].category == "pricing"
    assert by_path["case_studies/vezeeta/vezeeta-case.md"].category == "case_studies"
    assert by_path["notes/readme.pdf"].category == "company_profile"  # unknown folder falls back
    assert [entry.path for entry in rejected] == ["images/photo.png"]
    assert "unsupported" in rejected[0].reason


@pytest.mark.parametrize("hostile", ["../../etc/passwd", "/etc/passwd", "docs/../../escape.txt", "C:/windows/x.txt"])
def test_paths_that_escape_the_archive_are_refused(hostile):
    blob = build_zip({hostile: DOC})
    with pytest.raises(kb_archive.ArchiveError) as error:
        kb_archive.read_archive(blob, allowed_extensions=(".txt",), default_category="company_profile",
                                valid_categories=("company_profile",))
    assert "Refused" in str(error.value)


def test_archive_size_cap_is_enforced_before_reading():
    blob = b"PK" + b"\0" * (kb_archive.MAX_ARCHIVE_BYTES + 10)
    with pytest.raises(kb_archive.ArchiveError) as error:
        kb_archive.read_archive(blob, allowed_extensions=(".txt",), default_category="company_profile",
                                valid_categories=("company_profile",))
    assert error.value.status == 413


def test_expanded_size_cap_stops_a_zip_bomb(monkeypatch):
    # Each entry fits the per-file cap, but together they expand past the archive budget.
    monkeypatch.setattr(kb_archive, "MAX_EXPANDED_BYTES", 4096)
    monkeypatch.setattr(kb_archive, "MAX_ENTRY_BYTES", 4096)
    blob = build_zip({f"docs/{index}.txt": b"a" * 3000 for index in range(3)})
    with pytest.raises(kb_archive.ArchiveError) as error:
        kb_archive.read_archive(blob, allowed_extensions=(".txt",), default_category="company_profile",
                                valid_categories=("company_profile",))
    assert error.value.status == 413


def test_file_count_cap():
    blob = build_zip({f"docs/file-{index}.txt": b"tiny" for index in range(kb_archive.MAX_ENTRIES + 5)})
    with pytest.raises(kb_archive.ArchiveError) as error:
        kb_archive.read_archive(blob, allowed_extensions=(".txt",), default_category="company_profile",
                                valid_categories=("company_profile",))
    assert error.value.status == 413


def test_duplicate_paths_inside_one_archive_are_skipped():
    blob = build_zip({"docs/a.txt": DOC, "docs/./a.txt": DOC})
    members, rejected = kb_archive.read_archive(blob, allowed_extensions=(".txt",),
                                                default_category="company_profile",
                                                valid_categories=("company_profile",))
    assert len(members) == 1
    assert rejected and "duplicate path" in rejected[0].reason


def test_endpoint_imports_an_archive_and_skips_the_duplicate_on_re_upload(client: TestClient, admin_headers):
    blob = build_zip({
        "pricing/2026-price-list.txt": DOC + b" price list edition A",
        "case_studies/vezeeta.md": DOC + b" vezeeta case study",
        "images/photo.png": b"\x89PNG\r\n",
    })
    response = client.post(
        "/api/kb/upload-archive",
        files={"file": ("bundle.zip", blob, "application/zip")},
        data={"category": "company_profile"},
        headers=admin_headers,
    )
    assert response.status_code == 201, response.text
    payload = response.json()
    assert payload["summary"]["imported"] == 2
    assert payload["summary"]["skipped"] >= 1
    imported = [row for row in payload["results"] if row["status"] == "imported"]
    assert {row["category"] for row in imported} == {"pricing", "case_studies"}
    assert all(row["path"].startswith(("pricing/", "case_studies/")) for row in imported)

    # Uploading the same archive again must not double the knowledge base.
    again = client.post(
        "/api/kb/upload-archive",
        files={"file": ("bundle.zip", blob, "application/zip")},
        data={"category": "company_profile"},
        headers=admin_headers,
    )
    assert again.status_code == 201
    assert again.json()["summary"]["imported"] == 0
    documents = [row for row in again.json()["results"] if row["path"].endswith((".txt", ".md"))]
    assert documents and all("already in the knowledge base" in row.get("reason", "") for row in documents)


def test_endpoint_rejects_a_hostile_archive(client: TestClient, admin_headers):
    blob = build_zip({"../../etc/passwd": DOC})
    response = client.post(
        "/api/kb/upload-archive",
        files={"file": ("evil.zip", blob, "application/zip")},
        data={"category": "company_profile"},
        headers=admin_headers,
    )
    assert response.status_code == 422
    assert "Refused" in response.json()["detail"]


def test_batch_upload_reports_each_file(client: TestClient, admin_headers):
    response = client.post(
        "/api/kb/upload-batch",
        files=[
            ("files", ("a.txt", DOC + b" batch file one", "text/plain")),
            ("files", ("b.txt", DOC + b" batch file two", "text/plain")),
            ("files", ("c.exe", b"MZ", "application/octet-stream")),
        ],
        data={"category": "case_studies"},
        headers=admin_headers,
    )
    assert response.status_code == 201, response.text
    summary = response.json()["summary"]
    assert summary["imported"] == 2
    assert summary["skipped"] == 1
    assert summary["categories"] == ["case_studies"]


def test_unreadable_document_is_a_failed_row_with_no_exception_text(client: TestClient, admin_headers):
    """A file we cannot parse is a failed row that reads like a sentence, not a traceback."""
    broken = b"this is plain text wearing a .docx name, so python-docx cannot open it"
    blob = build_zip({"notes/draft.docx": broken, "notes/real.md": DOC + b" unreadable sibling test"})
    response = client.post(
        "/api/kb/upload-archive",
        files={"file": ("mixed.zip", blob, "application/zip")},
        data={"category": "case_studies"},
        headers=admin_headers,
    )
    assert response.status_code == 201, response.text
    rows = {row["path"]: row for row in response.json()["results"]}
    bad = rows["notes/draft.docx"]
    assert bad["status"] == "failed"
    assert "BadZipFile" not in bad["reason"]
    assert "Traceback" not in bad["reason"]
    assert bad["reason"] == "could not be read as a .docx document"
    assert rows["notes/real.md"]["status"] == "imported"
    assert response.json()["summary"]["failed"] == 1
    assert response.json()["summary"]["imported"] == 1
