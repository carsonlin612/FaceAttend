"""Attendance business rules: check-in/out, duplicate suppression, status."""

from __future__ import annotations

from datetime import date, datetime, time, timedelta

from fastapi import HTTPException
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.core.constants import (
    ATTENDANCE_STATUS_LABELS,
    AttendanceStatus,
    EventType,
)
from app.models.attendance import AttendanceRecord
from app.models.employee import Department, Employee
from app.schemas.attendance import AttendanceOut
from app.services import settings_service


def _combine(day: date, value: time) -> datetime:
    return datetime.combine(day, value)


def compute_status(
    db: Session, check_in_at: datetime | None, check_out_at: datetime | None
) -> str:
    work_start = settings_service.get_time(db, "work_start")
    work_end = settings_service.get_time(db, "work_end")
    late_grace = timedelta(minutes=settings_service.get_int(db, "late_grace_minutes"))
    early_grace = timedelta(
        minutes=settings_service.get_int(db, "early_leave_grace_minutes")
    )

    late = False
    early = False
    if check_in_at is not None:
        late_cutoff = _combine(check_in_at.date(), work_start) + late_grace
        late = check_in_at > late_cutoff
    if check_out_at is not None:
        early_cutoff = _combine(check_out_at.date(), work_end) - early_grace
        early = check_out_at < early_cutoff

    if late and early:
        return AttendanceStatus.LATE_AND_EARLY_LEAVE.value
    if late:
        return AttendanceStatus.LATE.value
    if early:
        return AttendanceStatus.EARLY_LEAVE.value
    return AttendanceStatus.PRESENT.value


def get_record(db: Session, employee_id: int, work_date: date) -> AttendanceRecord | None:
    return db.scalar(
        select(AttendanceRecord).where(
            AttendanceRecord.employee_id == employee_id,
            AttendanceRecord.work_date == work_date,
        )
    )


def _ensure_employee(db: Session, employee_id: int) -> Employee:
    employee = db.get(Employee, employee_id)
    if employee is None:
        raise HTTPException(status_code=404, detail="员工不存在")
    if employee.status != "active":
        raise HTTPException(status_code=400, detail="该员工已停用，无法打卡")
    return employee


def mark_attendance(
    db: Session,
    employee_id: int,
    event_type: str,
    confidence: float,
    liveness_passed: bool,
    source: str = "kiosk",
    now: datetime | None = None,
) -> tuple[str, AttendanceRecord, str]:
    """Record a check-in / check-out.

    Returns (action, record, message) where action is one of
    checked_in / checked_out / duplicate.
    """
    employee = _ensure_employee(db, employee_id)
    now = now or datetime.now()
    work_date = now.date()
    record = get_record(db, employee_id, work_date)
    interval = timedelta(minutes=settings_service.get_int(db, "duplicate_interval_minutes"))
    work_end = settings_service.get_time(db, "work_end")

    if event_type == EventType.AUTO.value:
        if record is None or record.check_in_at is None:
            event_type = EventType.CHECK_IN.value
        elif now.time() >= (datetime.combine(work_date, work_end) - timedelta(hours=1)).time():
            event_type = EventType.CHECK_OUT.value
        else:
            event_type = EventType.CHECK_IN.value

    if event_type == EventType.CHECK_IN.value:
        if record and record.check_in_at:
            if interval.total_seconds() > 0 and now - record.check_in_at < interval:
                return "duplicate", record, f"{employee.name} 今日已签到"
            # Keep the earliest check-in, but refresh the match quality.
            if confidence > record.confidence:
                record.confidence = confidence
                record.liveness_passed = record.liveness_passed or liveness_passed
                db.commit()
                db.refresh(record)
            return "duplicate", record, f"{employee.name} 今日已签到"
        if record is None:
            record = AttendanceRecord(
                employee_id=employee_id,
                work_date=work_date,
                check_in_at=now,
                confidence=confidence,
                liveness_passed=liveness_passed,
                source=source,
            )
            db.add(record)
        else:
            record.check_in_at = now
            record.confidence = confidence
            record.liveness_passed = liveness_passed
            record.source = source
        record.status = compute_status(db, record.check_in_at, record.check_out_at)
        db.commit()
        db.refresh(record)
        return "checked_in", record, f"{employee.name} 签到成功"

    # CHECK_OUT
    if record and record.check_out_at:
        if interval.total_seconds() > 0 and now - record.check_out_at < interval:
            return "duplicate", record, f"{employee.name} 今日已签退"
    if record is None:
        record = AttendanceRecord(
            employee_id=employee_id,
            work_date=work_date,
            check_out_at=now,
            confidence=confidence,
            liveness_passed=liveness_passed,
            source=source,
        )
        db.add(record)
    else:
        record.check_out_at = now
        record.confidence = max(record.confidence, confidence)
        record.liveness_passed = record.liveness_passed or liveness_passed
    record.status = compute_status(db, record.check_in_at, record.check_out_at)
    db.commit()
    db.refresh(record)
    return "checked_out", record, f"{employee.name} 签退成功"


def record_to_out(record: AttendanceRecord) -> AttendanceOut:
    employee = record.employee
    department = employee.department if employee else None
    return AttendanceOut(
        id=record.id,
        employee_id=record.employee_id,
        employee_name=employee.name if employee else "",
        employee_no=employee.employee_no if employee else "",
        department_name=department.name if department else None,
        work_date=record.work_date,
        check_in_at=record.check_in_at,
        check_out_at=record.check_out_at,
        status=record.status,
        status_label=ATTENDANCE_STATUS_LABELS.get(record.status, record.status),
        confidence=record.confidence,
        liveness_passed=record.liveness_passed,
        source=record.source,
        note=record.note,
    )


def query_records(
    db: Session,
    *,
    start_date: date | None = None,
    end_date: date | None = None,
    employee_id: int | None = None,
    department_id: int | None = None,
    status: str | None = None,
    keyword: str | None = None,
    page: int = 1,
    page_size: int = 20,
) -> tuple[list[AttendanceRecord], int]:
    conditions = []
    if start_date:
        conditions.append(AttendanceRecord.work_date >= start_date)
    if end_date:
        conditions.append(AttendanceRecord.work_date <= end_date)
    if employee_id:
        conditions.append(AttendanceRecord.employee_id == employee_id)
    if status:
        conditions.append(AttendanceRecord.status == status)
    if department_id:
        conditions.append(Employee.department_id == department_id)
    if keyword:
        like = f"%{keyword.strip()}%"
        conditions.append(or_(Employee.name.like(like), Employee.employee_no.like(like)))

    stmt = (
        select(AttendanceRecord)
        .join(Employee, AttendanceRecord.employee_id == Employee.id)
        .options(joinedload(AttendanceRecord.employee).joinedload(Employee.department))
        .where(*conditions)
    )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = (
        db.scalars(
            stmt.order_by(
                AttendanceRecord.work_date.desc(),
                AttendanceRecord.check_in_at.desc(),
                AttendanceRecord.id.desc(),
            )
            .offset((page - 1) * page_size)
            .limit(page_size)
        )
        .unique()
        .all()
    )
    return list(rows), int(total)


def today_overview(db: Session) -> tuple[list[AttendanceRecord], int, int, int, int]:
    today = date.today()
    total_employees = (
        db.scalar(select(func.count()).select_from(Employee).where(Employee.status == "active"))
        or 0
    )
    records = (
        db.scalars(
            select(AttendanceRecord)
            .options(joinedload(AttendanceRecord.employee).joinedload(Employee.department))
            .where(AttendanceRecord.work_date == today)
            .order_by(AttendanceRecord.check_in_at.desc())
        )
        .unique()
        .all()
    )
    checked_in = sum(1 for r in records if r.check_in_at is not None)
    late = sum(1 for r in records if r.status in {"late", "late_and_early_leave"})
    not_checked_in = max(0, total_employees - checked_in)
    return list(records), total_employees, checked_in, late, not_checked_in


def create_manual(db: Session, payload) -> AttendanceRecord:
    employee = _ensure_employee(db, payload.employee_id)
    existing = get_record(db, payload.employee_id, payload.work_date)
    if existing:
        raise HTTPException(status_code=400, detail="该员工当天已有考勤记录，请直接编辑")
    record = AttendanceRecord(
        employee_id=employee.id,
        work_date=payload.work_date,
        check_in_at=payload.check_in_at,
        check_out_at=payload.check_out_at,
        status=compute_status(db, payload.check_in_at, payload.check_out_at),
        confidence=100.0,
        liveness_passed=True,
        source="manual",
        note=payload.note,
    )
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


def update_manual(db: Session, record: AttendanceRecord, payload) -> AttendanceRecord:
    if payload.check_in_at is not None:
        record.check_in_at = payload.check_in_at
    if payload.check_out_at is not None:
        record.check_out_at = payload.check_out_at
    if payload.note is not None:
        record.note = payload.note
    record.status = compute_status(db, record.check_in_at, record.check_out_at)
    db.commit()
    db.refresh(record)
    return record
