"""Standalone worker entry point (Redis backed) used by docker compose."""
from __future__ import annotations

import logging

from .worker import run_forever

if __name__ == "__main__":
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s %(message)s")
    run_forever()
