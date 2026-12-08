"""Runtime settings schemas."""

from pydantic import BaseModel, Field


class SettingsOut(BaseModel):
    company_name: str
    work_start: str
    work_end: str
    late_grace_minutes: int
    early_leave_grace_minutes: int
    duplicate_interval_minutes: int
    match_threshold_sface: float
    match_threshold_dlib: float
    liveness_required: bool
    min_enrollment_images: int


class SettingsUpdate(BaseModel):
    company_name: str | None = None
    work_start: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    work_end: str | None = Field(default=None, pattern=r"^\d{2}:\d{2}$")
    late_grace_minutes: int | None = Field(default=None, ge=0, le=120)
    early_leave_grace_minutes: int | None = Field(default=None, ge=0, le=120)
    duplicate_interval_minutes: int | None = Field(default=None, ge=0, le=1440)
    match_threshold_sface: float | None = Field(default=None, ge=0.1, le=0.9)
    match_threshold_dlib: float | None = Field(default=None, ge=0.1, le=0.9)
    liveness_required: bool | None = None
    min_enrollment_images: int | None = Field(default=None, ge=1, le=50)


class EvaluationSummary(BaseModel):
    generated_at: str | None = None
    dataset: dict
    engines: list[dict]
    assets: list[str]
