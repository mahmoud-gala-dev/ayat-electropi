"""Background job runner: inline thread pool by default, Redis queue when configured."""
from __future__ import annotations

import json
import logging
import threading
from concurrent.futures import ThreadPoolExecutor
from typing import Optional

from .config import settings

logger = logging.getLogger("ayat.worker")
QUEUE_KEY = "ayat:research:queue"


class InlineWorker:
    """Serialises research runs on a single background thread (SQLite friendly)."""

    def __init__(self) -> None:
        self._executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix="ayat-worker")
        self._active: set[str] = set()
        self._lock = threading.Lock()

    def submit(self, run_id: str) -> None:
        with self._lock:
            if run_id in self._active:
                return
            self._active.add(run_id)
        self._executor.submit(self._run, run_id)

    def _run(self, run_id: str) -> None:
        from .db import SessionLocal
        from .pipeline import start_run

        db = SessionLocal()
        try:
            start_run(db, run_id)
        except Exception:  # noqa: BLE001
            logger.exception("research run %s crashed", run_id)
        finally:
            db.close()
            with self._lock:
                self._active.discard(run_id)

    def active(self) -> list[str]:
        with self._lock:
            return sorted(self._active)


worker = InlineWorker()


def enqueue(run_id: str) -> str:
    if settings.redis_url:
        try:
            import redis

            client = redis.Redis.from_url(settings.redis_url)
            client.rpush(QUEUE_KEY, json.dumps({"run_id": run_id}))
            return "redis"
        except Exception:  # noqa: BLE001 - fall back to inline execution
            logger.warning("Redis enqueue failed; using inline worker")
    worker.submit(run_id)
    return "inline"


def run_forever() -> None:
    """Entry point for the docker worker service (Redis backed)."""
    import redis

    client = redis.Redis.from_url(settings.redis_url)
    logger.info("worker listening on %s", QUEUE_KEY)
    while True:
        item = client.blpop(QUEUE_KEY, timeout=5)
        if not item:
            continue
        try:
            payload = json.loads(item[1])
        except (ValueError, TypeError):
            continue
        run_id = payload.get("run_id")
        if not run_id:
            continue
        from .db import SessionLocal
        from .pipeline import start_run

        db = SessionLocal()
        try:
            start_run(db, run_id)
        except Exception:  # noqa: BLE001
            logger.exception("research run %s failed", run_id)
        finally:
            db.close()


def status() -> dict:
    return {
        "mode": "redis" if settings.redis_url else "inline",
        "active_runs": worker.active(),
    }
