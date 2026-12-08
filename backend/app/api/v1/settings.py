"""Runtime settings endpoints."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.core.security import get_current_user, require_admin
from app.db.session import get_db
from app.models.user import User
from app.schemas.setting import SettingsOut, SettingsUpdate
from app.services import settings_service

router = APIRouter(prefix="/settings", tags=["设置"])


def _to_out(values: dict[str, str]) -> SettingsOut:
    return SettingsOut(
        company_name=values["company_name"],
        work_start=values["work_start"],
        work_end=values["work_end"],
        late_grace_minutes=int(values["late_grace_minutes"]),
        early_leave_grace_minutes=int(values["early_leave_grace_minutes"]),
        duplicate_interval_minutes=int(values["duplicate_interval_minutes"]),
        match_threshold_sface=float(values["match_threshold_sface"]),
        match_threshold_dlib=float(values["match_threshold_dlib"]),
        liveness_required=values["liveness_required"].lower() in {"1", "true", "yes", "on"},
        min_enrollment_images=int(values["min_enrollment_images"]),
    )


@router.get("", response_model=SettingsOut)
def get_settings(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
):
    return _to_out(settings_service.get_all(db))


@router.put("", response_model=SettingsOut)
def update_settings(
    payload: SettingsUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    values = payload.model_dump(exclude_unset=True)
    if values.get("work_start") and values.get("work_end"):
        if values["work_start"] >= values["work_end"]:
            raise HTTPException(status_code=400, detail="上班时间必须早于下班时间")
    updated = settings_service.update_settings(db, values)
    return _to_out(updated)
