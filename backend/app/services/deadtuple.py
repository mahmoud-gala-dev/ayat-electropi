"""Read rows that were deleted but are still on a table's heap pages.

Used once, to get back the chunk text a re-index deleted after the uploads directory had already
been wiped by a restart. Postgres keeps a deleted row's bytes until vacuum touches the page, so the
heap is the only place that text still exists.
"""
from __future__ import annotations

import struct


class TupleError(ValueError):
    pass


def _varlena(data: bytes, pos: int) -> tuple[bytes, int]:
    if pos >= len(data):
        raise TupleError("past end")
    first = data[pos]
    if first == 0x01:
        total = first >> 1
        if total < 1 or pos + total > len(data):
            raise TupleError("bad short varlena")
        return data[pos + 1:pos + total], pos + total
    if pos + 4 > len(data):
        raise TupleError("short header")
    header = struct.unpack_from("<I", data, pos)[0]
    if header & 0x80000000:
        raise TupleError("external or compressed value")
    total = header & 0x3FFFFFFF
    if total < 4 or pos + total > len(data):
        raise TupleError("bad varlena length")
    return data[pos + 4:pos + total], pos + total


def _align(pos: int, boundary: int) -> int:
    return (pos + boundary - 1) // boundary * boundary


def parse_chunk_tuple(raw: bytes) -> dict:
    """id, document_id, version, ordinal, text, tokens are the leading non-null columns of
    kb_chunks, so they sit back to back from t_hoff with no null bitmap in the way."""
    if len(raw) < 24:
        raise TupleError("too short")
    pos = raw[22]  # t_hoff
    chunk_id, pos = _varlena(raw, pos)
    document_id, pos = _varlena(raw, pos)
    pos = _align(pos, 4)
    version = struct.unpack_from("<i", raw, pos)[0]
    pos += 4
    ordinal = struct.unpack_from("<i", raw, pos)[0]
    pos += 4
    text, pos = _varlena(raw, pos)
    pos = _align(pos, 4)
    tokens = struct.unpack_from("<i", raw, pos)[0]
    return {
        "id": chunk_id.decode("ascii", "replace"),
        "document_id": document_id.decode("ascii", "replace"),
        "version": version,
        "ordinal": ordinal,
        "text": text.decode("utf-8", "replace"),
        "tokens": tokens,
    }
