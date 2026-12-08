"""Aggregations for the admin dashboard."""

from __future__ import annotations

from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.core.constants import ATTENDANCE_STATUS_LABELS, AttendanceStatus
from app.models.attendance import AttendanceRecord
from app.models.employee import Department, Employee
from app.models.recognition import RecognitionLog
from app.schemas.dashboard import (
    DashboardResponse,
    DepartmentStat,
    RecentLog,
    RecentRecord,
    TodaySummary,
    TrendPoint,
)
from app.schemas.recognition import RecognitionLogOut
from app.services.recognition_service import RESULT_LABELS
from app.services.attendance_service import today_overview


def _active_employee_count(db: Session) -> int:
    return int(
        db.scalar(
            select(func.count()).select_from(Employee).where(Employee.status == "active")
        )
        or 0
    )


def build_dashboard(db: Session, days: int = 7) -> DashboardResponse:
    today = date.today()
    records, total_employees, checked_in, late, not_checked_in = today_overview(db)

    unknown_attempts = int(
        db.scalar(
            select(func.count())
            .select_from(RecognitionLog)
            .where(
                func.date(RecognitionLog.created_at) == today.isoformat(),
                RecognitionLog.result.in_(["unknown", "spoof"]),
            )
        )
        or 0
    )
    rate = round(checked_in / total_employees * 100, 1) if total_employees else 0.0

    trend: list[TrendPoint] = []
    for offset in range(days - 1, -1, -1):
        day = today - timedelta(days=offset)
        day_records = db.scalars(
            select(AttendanceRecord).where(AttendanceRecord.work_date == day)
        ).all()
        present = sum(1 for r in day_records if r.check_in_at is not None)
        late_count = sum(
            1 for r in day_records if r.status in {"late", "late_and_early_leave"}
        )
        trend.append(TrendPoint(date=day, present=present, late=late_count))

    departments: list[DepartmentStat] = []
    for dept in db.scalars(select(Department).order_by(Department.id)).all():
        count = int(
            db.scalar(
                select(func.count())
                .select_from(Employee)
                .where(Employee.department_id == dept.id, Employee.status == "active")
            )
            or 0
        )
        departments.append(DepartmentStat(name=dept.name, value=count))
    unassigned = int(
        db.scalar(
            select(func.count())
            .select_from(Employee)
            .where(Employee.department_id.is_(None), Employee.status == "active")
        )
        or 0
    )
    if unassigned:
        departments.append(DepartmentStat(name="未分配部门", value=unassigned))

    recent = db.scalars(
        select(AttendanceRecord)
        .options(joinedload(AttendanceRecord.employee).joinedload(Employee.department))
        .order_by(AttendanceRecord.updated_at.desc(), AttendanceRecord.id.desc())
        .limit(8)
    ).unique().all()
    recent_records = [
        RecentRecord(
            id=r.id,
            employee_name=r.employee.name,
            employee_no=r.employee.employee_no,
            department_name=r.employee.department.name if r.employee.department else None,
            check_in_at=r.check_in_at,
            check_out_at=r.check_out_at,
            status=r.status,
            status_label=ATTENDANCE_STATUS_LABELS.get(r.status, r.status),
        )
        for r in recent
    ]

    logs = db.scalars(
        select(RecognitionLog)
        .order_by(RecognitionLog.created_at.desc(), RecognitionLog.id.desc())
        .limit(8)
    ).all()
    recent_logs = [
        RecentLog(
            id=log.id,
            predicted_name=log.predicted_name,
            result=log.result,
            result_label=RESULT_LABELS.get(log.result, log.result),
            confidence=log.confidence,
            created_at=log.created_at,
        )
        for log in logs
    ]

    return DashboardResponse(
        summary=TodaySummary(
            total_employees=total_employees,
            checked_in=checked_in,
            late=late,
            not_checked_in=not_checked_in,
            attendance_rate=rate,
            unknown_attempts=unknown_attempts,
        ),
        trend=trend,
        departments=departments,
        recent_records=recent_records,
        recent_logs=recent_logs,
    )


def log_to_out(log: RecognitionLog) -> RecognitionLogOut:
    return RecognitionLogOut(
        id=log.id,
        employee_id=log.employee_id,
        predicted_name=log.predicted_name,
        confidence=log.confidence,
        distance=log.distance,
        liveness_passed=log.liveness_passed,
        result=log.result,
        result_label=RESULT_LABELS.get(log.result, log.result),
        ip=log.ip,
        created_at=log.created_at,
    )
