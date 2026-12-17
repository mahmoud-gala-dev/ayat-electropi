"""When the vector query fails, the search must still work and the session must stay usable.

Postgres aborts a transaction on the first failing statement, so a swallowed pgvector error used to
leave the caller with a dead session: the knowledge search returned 500, and a research run stalled
in knowledge retrieval with nothing recorded.
"""
from __future__ import annotations

from app.services import kb


class _Dialect:
    name = "postgresql"


class _Bind:
    dialect = _Dialect()


class FakeSession:
    bind = _Bind()

    def __init__(self):
        self.rolled_back = False

    def rollback(self):
        self.rolled_back = True


def test_a_failed_vector_query_rolls_the_transaction_back(monkeypatch):
    session = FakeSession()

    def explode(*_args, **_kwargs):
        raise RuntimeError("operator does not exist: vector <=> vector")

    monkeypatch.setattr(kb, "text", explode)
    assert kb._pg_search(session, [0.1, 0.2], 5, None, None) == []
    assert session.rolled_back is True
