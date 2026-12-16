"""Shared test helpers."""
from __future__ import annotations

import time


def wait_for_run(client, headers, run_id: str, timeout: float = 90.0) -> dict:
    deadline = time.time() + timeout
    payload = {}
    while time.time() < deadline:
        payload = client.get(f"/api/research/runs/{run_id}", headers=headers).json()
        if payload.get("status") in {"completed", "completed_with_warnings", "failed", "blocked", "canceled"}:
            return payload
        time.sleep(0.25)
    raise AssertionError(f"run {run_id} did not finish: {payload.get('status')}")
