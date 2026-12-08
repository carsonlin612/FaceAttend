"""Attendance schemas."""

from datetime import date, datetime

from pydantic import BaseModel, Field


class AttendanceOut(BaseModel):
    id: int
    employee_id: int
    employee_name: str
    employee_no: str
    department_name: str | None = None
    work_date: date
    check_in_at: datetime | None = None
    check_out_at: datetime | None = None
    status: str
    status_label: str
    confidence: float
    liveness_passed: bool
    source: str
    note: str | None = None


class AttendanceUpdate(BaseModel):
    check_in_at: datetime | None = None
    check_out_at: datetime | None = None
    note: str | None = None


class ManualAttendanceCreate(BaseModel):
    employee_id: int
    work_date: date
    check_in_at: datetime | None = None
    check_out_at: datetime | None = None
    note: str | None = None


class AttendanceActionResponse(BaseModel):
    action: str  # checked_in / checked_out / duplicate
    message: str
    record: AttendanceOut


class TodayResponse(BaseModel):
    date: date
    total_employees: int
    checked_in: int
    late: int
    not_checked_in: int
    records: list[AttendanceOut]


class AttendanceQuery(BaseModel):
    start_date: date | None = None
    end_date: date | None = None
    employee_id: int | None = None
    department_id: int | None = None
    status: str | None = None
    keyword: str | None = None
    page: int = Field(default=1, ge=1)
    page_size: int = Field(default=20, ge=1, le=200)
