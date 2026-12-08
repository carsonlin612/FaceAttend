"""Serve the offline evaluation report produced by scripts/evaluate_engines.py."""

from __future__ import annotations

import json
from pathlib import Path

from app.core.config import STATIC_DIR

EVAL_DIR = STATIC_DIR / "evaluation"
METRICS_FILE = EVAL_DIR / "metrics.json"


def metrics() -> dict:
    if not METRICS_FILE.exists():
        return {
            "generated_at": None,
            "dataset": {},
            "engines": [],
            "assets": [],
        }
    try:
        return json.loads(METRICS_FILE.read_text(encoding="utf-8"))
    except (OSError, json.JSONDecodeError):
        return {"generated_at": None, "dataset": {}, "engines": [], "assets": []}


def assets() -> list[str]:
    if not EVAL_DIR.exists():
        return []
    return sorted(p.name for p in EVAL_DIR.glob("*.png"))


def summary() -> dict:
    data = metrics()
    data["assets"] = assets()
    return data
