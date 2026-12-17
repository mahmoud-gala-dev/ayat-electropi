"""Safe ZIP import for the knowledge base.

A knowledge-base upload is untrusted input: an archive can carry paths that climb out of the
extraction root, entries that expand to gigabytes, or thousands of tiny files. Everything here is
about reading the archive inside limits and refusing the rest with a reason a person can act on.
The archive is never written to disk: entries are read into memory, checked, and handed to the same
extraction and chunking path a single upload uses.
"""
from __future__ import annotations

import io
import posixpath
import zipfile
from dataclasses import dataclass, field
from typing import Iterable

MAX_ARCHIVE_BYTES = 25 * 1024 * 1024      # the .zip itself
MAX_EXPANDED_BYTES = 150 * 1024 * 1024    # everything inside, uncompressed
MAX_ENTRIES = 300                          # files we are willing to look at
MAX_ENTRY_BYTES = 20 * 1024 * 1024         # one file inside, the same cap a single upload has
MAX_DEPTH = 8                              # nested folders

# Folder names that map straight onto a knowledge-base category, so a folder tree arrives organised
# instead of dumped in one bucket.
FOLDER_CATEGORY_ALIASES = {
    "company": "company_profile",
    "company_profile": "company_profile",
    "profile": "company_profile",
    "products": "products_services",
    "product": "products_services",
    "services": "products_services",
    "products_services": "products_services",
    "capabilities": "technical_capabilities",
    "technical": "technical_capabilities",
    "technical_capabilities": "technical_capabilities",
    "case_studies": "case_studies",
    "cases": "case_studies",
    "projects": "previous_projects",
    "previous_projects": "previous_projects",
    "pricing": "pricing",
    "industries": "target_industries",
    "target_industries": "target_industries",
    "advantages": "competitive_advantages",
    "competitive_advantages": "competitive_advantages",
    "marketing": "marketing_materials",
    "marketing_materials": "marketing_materials",
    "docs": "technical_documentation",
    "documentation": "technical_documentation",
    "technical_documentation": "technical_documentation",
}


class ArchiveError(Exception):
    """An archive we refuse outright, with the HTTP status the caller should answer with."""

    def __init__(self, message: str, status: int = 422):
        super().__init__(message)
        self.status = status


@dataclass
class Member:
    path: str
    name: str
    data: bytes = field(repr=False)
    category: str = ""


@dataclass
class Rejected:
    path: str
    reason: str


def _safe_path(raw: str) -> str:
    """Normalise an entry name and refuse anything that could escape the archive root."""
    name = raw.replace("\\", "/").strip()
    if not name:
        raise ArchiveError("An entry in the archive has an empty name")
    if name.startswith("/") or (len(name) > 1 and name[1] == ":"):
        raise ArchiveError(f"Refused an absolute path inside the archive: {raw[:120]}")
    if "\x00" in name:
        raise ArchiveError("Refused an entry with a null byte in its name")
    parts = [part for part in name.split("/") if part not in ("", ".")]
    if any(part == ".." for part in parts):
        raise ArchiveError(f"Refused a path that climbs out of the archive: {raw[:120]}")
    if len(parts) > MAX_DEPTH:
        raise ArchiveError(f"Refused an archive nested deeper than {MAX_DEPTH} folders: {raw[:120]}")
    normalised = posixpath.normpath("/".join(parts))
    if normalised.startswith("..") or normalised.startswith("/"):
        raise ArchiveError(f"Refused a path that escapes the archive root: {raw[:120]}")
    return normalised


def _category_for(path: str, default: str, valid_categories: Iterable[str]) -> str:
    """Top folder wins when it names a category, otherwise the caller's default applies."""
    valid = set(valid_categories)
    parts = path.split("/")
    if len(parts) > 1:
        alias = FOLDER_CATEGORY_ALIASES.get(parts[0].strip().lower().replace(" ", "_"))
        if alias and alias in valid:
            return alias
        if parts[0].strip().lower().replace(" ", "_") in valid:
            return parts[0].strip().lower().replace(" ", "_")
    return default


def read_archive(
    blob: bytes,
    *,
    allowed_extensions: tuple[str, ...],
    default_category: str,
    valid_categories: Iterable[str],
) -> tuple[list[Member], list[Rejected]]:
    """Read a zip inside every limit. Returns the importable members and the entries skipped with a reason."""
    if len(blob) > MAX_ARCHIVE_BYTES:
        raise ArchiveError(
            f"The archive is {len(blob) // (1024 * 1024)} MB; the limit is {MAX_ARCHIVE_BYTES // (1024 * 1024)} MB",
            status=413,
        )
    try:
        archive = zipfile.ZipFile(io.BytesIO(blob))
    except zipfile.BadZipFile as exc:
        raise ArchiveError("That file is not a readable zip archive") from exc

    members: list[Member] = []
    rejected: list[Rejected] = []
    expanded = 0
    seen_paths: set[str] = set()

    infos = archive.infolist()
    files = [info for info in infos if not info.is_dir()]
    if len(files) > MAX_ENTRIES:
        raise ArchiveError(
            f"The archive holds {len(files)} files; the limit is {MAX_ENTRIES}", status=413
        )

    for info in files:
        # Symlinks and other special entries have no business in a document archive.
        if (info.external_attr >> 16) & 0o170000 == 0o120000:
            rejected.append(Rejected(path=info.filename, reason="symlink entries are not imported"))
            continue
        path = _safe_path(info.filename)
        if path in seen_paths:
            rejected.append(Rejected(path=path, reason="duplicate path inside the archive"))
            continue
        seen_paths.add(path)

        if info.file_size > MAX_ENTRY_BYTES:
            rejected.append(Rejected(path=path, reason=f"larger than the {MAX_ENTRY_BYTES // (1024 * 1024)} MB per-file limit"))
            continue
        expanded += info.file_size
        if expanded > MAX_EXPANDED_BYTES:
            raise ArchiveError(
                f"The archive expands past {MAX_EXPANDED_BYTES // (1024 * 1024)} MB, which is the limit",
                status=413,
            )

        lower = path.lower()
        if not lower.endswith(tuple(allowed_extensions)):
            rejected.append(Rejected(path=path, reason="unsupported file type"))
            continue

        with archive.open(info) as handle:
            data = handle.read(MAX_ENTRY_BYTES + 1)
        if len(data) > MAX_ENTRY_BYTES:
            rejected.append(Rejected(path=path, reason=f"larger than the {MAX_ENTRY_BYTES // (1024 * 1024)} MB per-file limit"))
            continue
        members.append(
            Member(
                path=path,
                name=posixpath.basename(path),
                data=data,
                category=_category_for(path, default_category, valid_categories),
            )
        )
    return members, rejected
