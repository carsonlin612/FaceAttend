"""Attendance query / manual correction / export endpoints."""

from __future__ import annotations

import csv
import io
from datetime import date

from fastapi import APIRouter, Depends, HTTPException, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session

from app.core.constants import ATTENDANCE_STATUS_LABELS
from app.core.security import get_current_user, require_admin
from app.db.session import get_db
from app.models.attendance import AttendanceRecord
from app.models.employee import Employee
from app.models.user import User
from app.schemas.attendance import (
    AttendanceOut,
    AttendanceUpdate,
    ManualAttendanceCreate,
    TodayResponse,
)
from app.schemas.common import Message, Page
from app.services import attendance_service

router = APIRouter(prefix="/attendance", tags=["考勤"])


def _scope_employee(current: User, requested: int | None) -> int | None:
    if current.role == "admin":
        return requested
    if not current.employee_id:
        raise HTTPException(status_code=403, detail="当前账号未绑定员工")
    return current.employee_id


@router.get("/records", response_model=Page[AttendanceOut])
def records(
    start_date: date | None = None,
    end_date: date | None = None,
    employee_id: int | None = None,
    department_id: int | None = None,
    status: str | None = None,
    keyword: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    db: Session = Depends(get_db),
    current: User = Depends(get_current_user),
):
    employee_id = _scope_employee(current, employee_id)
    rows, total = attendance_service.query_records(
        db,
        start_date=start_date,
        end_date=end_date,
        employee_id=employee_id,
        department_id=department_id,
        status=status,
        keyword=keyword,
        page=page,
        page_size=page_size,
    )
    return Page(
        items=[attendance_service.record_to_out(r) for r in rows],
        total=total,
        page=page,
        page_size=page_size,
        pages=max(1, (total + page_size - 1) // page_size),
    )


@router.get("/today", response_model=TodayResponse)
def today(db: Session = Depends(get_db), current: User = Depends(get_current_user)):
    rows, total, checked_in, late, not_checked_in = attendance_service.today_overview(db)
    if current.role != "admin" and current.employee_id:
        rows = [r for r in rows if r.employee_id == current.employee_id]
    return TodayResponse(
        date=date.today(),
        total_employees=total,
        checked_in=checked_in,
        late=late,
        not_checked_in=not_checked_in,
        records=[attendance_service.record_to_out(r) for r in rows],
    )


@router.get("/my", response_model=list[AttendanceOut])
def my_records(
    limit: int = Query(30, ge=1, le=365),
    db: Session = Depends(get_db),
    current: User = Depends(get_current_user),
):
    if not current.employee_id:
        raise HTTPException(status_code=400, detail="当前账号未绑定员工")
    rows, _ = attendance_service.query_records(
        db, employee_id=current.employee_id, page=1, page_size=limit
    )
    return [attendance_service.record_to_out(r) for r in rows]


@router.post("/manual", response_model=AttendanceOut)
def create_manual(
    payload: ManualAttendanceCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    record = attendance_service.create_manual(db, payload)
    return attendance_service.record_to_out(record)


@router.put("/records/{record_id}", response_model=AttendanceOut)
def update_record(
    record_id: int,
    payload: AttendanceUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    record = db.get(AttendanceRecord, record_id)
    if record is None:
        raise HTTPException(status_code=404, detail="考勤记录不存在")
    record = attendance_service.update_manual(db, record, payload)
    return attendance_service.record_to_out(record)


@router.delete("/records/{record_id}", response_model=Message)
def delete_record(
    record_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    record = db.get(AttendanceRecord, record_id)
    if record is None:
        raise HTTPException(status_code=404, detail="考勤记录不存在")
    db.delete(record)
    db.commit()
    return Message(message="考勤记录已删除")


@router.get("/export")
def export_records(
    start_date: date | None = None,
    end_date: date | None = None,
    employee_id: int | None = None,
    department_id: int | None = None,
    status: str | None = None,
    keyword: str | None = None,
    fmt: str = Query("xlsx", pattern="^(xlsx|csv)$"),
    lang: str = Query("zh", pattern="^(zh|en)$"),
    db: Session = Depends(get_db),
    current: User = Depends(get_current_user),
):
    employee_id = _scope_employee(current, employee_id)
    rows, _ = attendance_service.query_records(
        db,
        start_date=start_date,
        end_date=end_date,
        employee_id=employee_id,
        department_id=department_id,
        status=status,
        keyword=keyword,
        page=1,
        page_size=100000,
    )
    if lang == "en":
        headers = [
            "Employee No.",
            "Name",
            "Department",
            "Date",
            "Check-in",
            "Check-out",
            "Status",
            "Confidence",
            "Liveness",
            "Source",
            "Note",
        ]
        status_labels = {
            "present": "Present",
            "late": "Late",
            "early_leave": "Early leave",
            "late_and_early_leave": "Late & early leave",
            "absent": "Absent",
        }
        liveness_pass, liveness_none = "Passed", "Not performed"
        sheet_title = "Attendance"
    else:
        headers = ["工号", "姓名", "部门", "日期", "签到时间", "签退时间", "状态", "置信度", "活体", "来源", "备注"]
        status_labels = ATTENDANCE_STATUS_LABELS
        liveness_pass, liveness_none = "通过", "未检测"
        sheet_title = "考勤记录"
    data = [
        [
            r.employee.employee_no,
            r.employee.name,
            r.employee.department.name if r.employee.department else "",
            r.work_date.isoformat(),
            r.check_in_at.strftime("%Y-%m-%d %H:%M:%S") if r.check_in_at else "",
            r.check_out_at.strftime("%Y-%m-%d %H:%M:%S") if r.check_out_at else "",
            status_labels.get(r.status, r.status),
            f"{r.confidence:.1f}",
            liveness_pass if r.liveness_passed else liveness_none,
            r.source,
            r.note or "",
        ]
        for r in rows
    ]
    filename = f"attendance_{date.today().isoformat()}"

    if fmt == "csv":
        buffer = io.StringIO()
        writer = csv.writer(buffer)
        writer.writerow(headers)
        writer.writerows(data)
        content = "﻿" + buffer.getvalue()
        return StreamingResponse(
            iter([content.encode("utf-8")]),
            media_type="text/csv; charset=utf-8",
            headers={"Content-Disposition": f'attachment; filename="{filename}.csv"'},
        )

    from openpyxl import Workbook
    from openpyxl.styles import Alignment, Font, PatternFill

    wb = Workbook()
    ws = wb.active
    ws.title = sheet_title
    ws.append(headers)
    for cell in ws[1]:
        cell.font = Font(bold=True, color="FFFFFF")
        cell.fill = PatternFill("solid", fgColor="4F46E5")
        cell.alignment = Alignment(horizontal="center")
    for row in data:
        ws.append(row)
    widths = [12, 14, 14, 12, 20, 20, 14, 10, 8, 12, 24]
    for idx, width in enumerate(widths, 1):
        ws.column_dimensions[ws.cell(row=1, column=idx).column_letter].width = width
    output = io.BytesIO()
    wb.save(output)
    output.seek(0)
    return StreamingResponse(
        output,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f'attachment; filename="{filename}.xlsx"'},
    )
