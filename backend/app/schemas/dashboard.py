"""Dashboard aggregation schemas."""

from datetime import date, datetime

from pydantic import BaseModel


class TodaySummary(BaseModel):
    total_employees: int
    checked_in: int
    late: int
    not_checked_in: int
    attendance_rate: float
    unknown_attempts: int


class TrendPoint(BaseModel):
    date: date
    present: int
    late: int


class DepartmentStat(BaseModel):
    name: str
    value: int


class RecentRecord(BaseModel):
    id: int
    employee_name: str
    employee_no: str
    department_name: str | None = None
    check_in_at: datetime | None = None
    check_out_at: datetime | None = None
    status: str
    status_label: str


class RecentLog(BaseModel):
    id: int
    predicted_name: str | None = None
    result: str
    result_label: str
    confidence: float
    created_at: datetime


class DashboardResponse(BaseModel):
    summary: TodaySummary
    trend: list[TrendPoint]
    departments: list[DepartmentStat]
    recent_records: list[RecentRecord]
    recent_logs: list[RecentLog]
