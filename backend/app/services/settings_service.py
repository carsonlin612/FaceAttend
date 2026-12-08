"""Typed access to the key/value settings table."""

from datetime import time

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.setting import Setting

DEFAULTS: dict[str, str] = {
    "company_name": "FaceAttend 科技有限公司",
    "work_start": "09:00",
    "work_end": "18:00",
    "late_grace_minutes": "5",
    "early_leave_grace_minutes": "5",
    "duplicate_interval_minutes": "5",
    "match_threshold_sface": "0.363",
    "match_threshold_dlib": "0.50",
    "liveness_required": "true",
    "min_enrollment_images": "5",
}

EDITABLE_KEYS = set(DEFAULTS)


def ensure_defaults(db: Session) -> None:
    existing = {row.key for row in db.scalars(select(Setting)).all()}
    for key, value in DEFAULTS.items():
        if key not in existing:
            db.add(Setting(key=key, value=value))
    db.commit()


def get_all(db: Session) -> dict[str, str]:
    ensure_defaults(db)
    rows = db.scalars(select(Setting)).all()
    merged = dict(DEFAULTS)
    merged.update({row.key: row.value for row in rows})
    return merged


def get_value(db: Session, key: str) -> str:
    row = db.get(Setting, key)
    return row.value if row else DEFAULTS[key]


def get_int(db: Session, key: str) -> int:
    return int(float(get_value(db, key)))


def get_float(db: Session, key: str) -> float:
    return float(get_value(db, key))


def get_bool(db: Session, key: str) -> bool:
    return get_value(db, key).strip().lower() in {"1", "true", "yes", "on"}


def get_time(db: Session, key: str) -> time:
    hour, minute = get_value(db, key).split(":")[:2]
    return time(int(hour), int(minute))


def update_settings(db: Session, values: dict) -> dict[str, str]:
    ensure_defaults(db)
    for key, value in values.items():
        if key not in EDITABLE_KEYS or value is None:
            continue
        if isinstance(value, bool):
            value = "true" if value else "false"
        row = db.get(Setting, key)
        if row:
            row.value = str(value)
        else:
            db.add(Setting(key=key, value=str(value)))
    db.commit()
    return get_all(db)


def match_threshold(db: Session, engine: str) -> float:
    key = "match_threshold_dlib" if engine == "dlib" else "match_threshold_sface"
    return get_float(db, key)
