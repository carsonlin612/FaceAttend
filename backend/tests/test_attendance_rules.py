"""Pure business-rule tests for attendance status and check-in/out."""

from __future__ import annotations

import uuid
from datetime import date, datetime

import pytest
from fastapi import HTTPException

from app.core.constants import AttendanceStatus, EventType
from app.models.employee import Employee
from app.services import attendance_service


def _employee(db, status: str = "active") -> Employee:
    employee = Employee(
        employee_no=f"R{uuid.uuid4().hex[:8]}",
        name="规则测试员工",
        status=status,
    )
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee


def test_compute_status_boundaries(db):
    assert (
        attendance_service.compute_status(
            db, datetime(2024, 3, 1, 9, 5), datetime(2024, 3, 1, 17, 55)
        )
        == AttendanceStatus.PRESENT.value
    )
    assert (
        attendance_service.compute_status(db, datetime(2024, 3, 1, 9, 6), None)
        == AttendanceStatus.LATE.value
    )
    assert (
        attendance_service.compute_status(db, None, datetime(2024, 3, 1, 17, 54))
        == AttendanceStatus.EARLY_LEAVE.value
    )
    assert (
        attendance_service.compute_status(
            db, datetime(2024, 3, 1, 9, 30), datetime(2024, 3, 1, 17, 0)
        )
        == AttendanceStatus.LATE_AND_EARLY_LEAVE.value
    )
    assert (
        attendance_service.compute_status(db, None, None)
        == AttendanceStatus.PRESENT.value
    )


def test_mark_check_in_and_duplicate_window(db):
    employee = _employee(db)
    first = datetime(2024, 3, 2, 9, 0)
    action, record, message = attendance_service.mark_attendance(
        db, employee.id, EventType.CHECK_IN.value, 95.0, True, now=first
    )
    assert action == "checked_in"
    assert record.check_in_at == first
    assert record.status == AttendanceStatus.PRESENT.value
    assert "签到成功" in message

    action, record, message = attendance_service.mark_attendance(
        db, employee.id, EventType.CHECK_IN.value, 97.0, True,
        now=datetime(2024, 3, 2, 9, 1),
    )
    assert action == "duplicate"
    assert record.check_in_at == first
    assert record.confidence == 95.0
    assert "已签到" in message

    # Outside the 5-minute duplicate window: the earliest check-in is kept,
    # but a better match quality is recorded.
    action, record, _ = attendance_service.mark_attendance(
        db, employee.id, EventType.CHECK_IN.value, 99.0, True,
        now=datetime(2024, 3, 2, 9, 10),
    )
    assert action == "duplicate"
    assert record.check_in_at == first
    assert record.confidence == 99.0

    rows, total = attendance_service.query_records(
        db, employee_id=employee.id, start_date=date(2024, 3, 2), end_date=date(2024, 3, 2)
    )
    assert total == 1
    assert rows[0].check_in_at == first


def test_check_out_and_duplicate_window(db):
    employee = _employee(db)
    attendance_service.mark_attendance(
        db, employee.id, EventType.CHECK_IN.value, 90.0, True,
        now=datetime(2024, 3, 3, 9, 0),
    )
    action, record, message = attendance_service.mark_attendance(
        db, employee.id, EventType.CHECK_OUT.value, 92.0, True,
        now=datetime(2024, 3, 3, 18, 0),
    )
    assert action == "checked_out"
    assert record.check_out_at == datetime(2024, 3, 3, 18, 0)
    assert record.status == AttendanceStatus.PRESENT.value
    assert "签退成功" in message

    action, record, message = attendance_service.mark_attendance(
        db, employee.id, EventType.CHECK_OUT.value, 93.0, True,
        now=datetime(2024, 3, 3, 18, 1),
    )
    assert action == "duplicate"
    assert record.check_out_at == datetime(2024, 3, 3, 18, 0)
    assert "已签退" in message


def test_auto_event_switches_to_check_in_then_check_out(db):
    employee = _employee(db)
    action, record, _ = attendance_service.mark_attendance(
        db, employee.id, EventType.AUTO.value, 90.0, True,
        now=datetime(2024, 3, 4, 10, 0),
    )
    assert action == "checked_in"
    assert record.check_in_at == datetime(2024, 3, 4, 10, 0)

    action, record, _ = attendance_service.mark_attendance(
        db, employee.id, EventType.AUTO.value, 90.0, True,
        now=datetime(2024, 3, 4, 17, 30),
    )
    assert action == "checked_out"
    assert record.check_out_at == datetime(2024, 3, 4, 17, 30)


def test_auto_event_without_record_is_check_in(db):
    employee = _employee(db)
    action, record, _ = attendance_service.mark_attendance(
        db, employee.id, EventType.AUTO.value, 90.0, True,
        now=datetime(2024, 3, 5, 17, 30),
    )
    assert action == "checked_in"
    assert record.check_in_at == datetime(2024, 3, 5, 17, 30)


def test_inactive_employee_cannot_check_in(db):
    employee = _employee(db, status="inactive")
    with pytest.raises(HTTPException) as exc:
        attendance_service.mark_attendance(
            db, employee.id, EventType.CHECK_IN.value, 90.0, True
        )
    assert exc.value.status_code == 400
    assert "已停用" in exc.value.detail


def test_check_in_for_missing_employee_is_404(db):
    with pytest.raises(HTTPException) as exc:
        attendance_service.mark_attendance(
            db, 999999, EventType.CHECK_IN.value, 90.0, True
        )
    assert exc.value.status_code == 404
