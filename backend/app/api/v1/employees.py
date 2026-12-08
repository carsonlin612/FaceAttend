"""Employee CRUD and face enrollment endpoints."""

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload, selectinload

from app.core.security import get_current_user, require_admin
from app.db.session import get_db
from app.models.employee import Department, Employee
from app.models.face import FaceEmbedding
from app.models.user import User
from app.schemas.common import Message, Page
from app.schemas.employee import (
    EmployeeCreate,
    EmployeeOut,
    EmployeeUpdate,
    EnrollResult,
    FaceOut,
)
from app.services import employee_service
from app.services.face import face_index

router = APIRouter(prefix="/employees", tags=["员工"])


@router.get("", response_model=Page[EmployeeOut])
def list_employees(
    search: str | None = None,
    department_id: int | None = None,
    status: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    conditions = []
    if search:
        like = f"%{search.strip()}%"
        conditions.append(or_(Employee.name.like(like), Employee.employee_no.like(like)))
    if department_id:
        conditions.append(Employee.department_id == department_id)
    if status:
        conditions.append(Employee.status == status)

    stmt = (
        select(Employee)
        .options(
            joinedload(Employee.department),
            selectinload(Employee.faces),
        )
        .where(*conditions)
        .order_by(Employee.employee_no)
    )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).unique().all()
    items = [employee_service.employee_out(db, e) for e in rows]
    return Page(
        items=items,
        total=int(total),
        page=page,
        page_size=page_size,
        pages=max(1, (int(total) + page_size - 1) // page_size),
    )


@router.post("", response_model=EmployeeOut)
def create_employee(
    payload: EmployeeCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    if db.scalar(select(Employee).where(Employee.employee_no == payload.employee_no)):
        raise HTTPException(status_code=400, detail="工号已存在")
    if payload.department_id and not db.get(Department, payload.department_id):
        raise HTTPException(status_code=400, detail="部门不存在")
    employee = Employee(**payload.model_dump())
    db.add(employee)
    db.commit()
    db.refresh(employee)
    return employee_service.employee_out(db, employee)


@router.get("/{employee_id}", response_model=EmployeeOut)
def get_employee(
    employee_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    employee = db.get(Employee, employee_id)
    if employee is None:
        raise HTTPException(status_code=404, detail="员工不存在")
    return employee_service.employee_out(db, employee)


@router.put("/{employee_id}", response_model=EmployeeOut)
def update_employee(
    employee_id: int,
    payload: EmployeeUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    employee = db.get(Employee, employee_id)
    if employee is None:
        raise HTTPException(status_code=404, detail="员工不存在")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(employee, key, value)
    db.commit()
    db.refresh(employee)
    return employee_service.employee_out(db, employee)


@router.delete("/{employee_id}", response_model=Message)
def deactivate_employee(
    employee_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    employee = db.get(Employee, employee_id)
    if employee is None:
        raise HTTPException(status_code=404, detail="员工不存在")
    employee.status = "inactive"
    db.commit()
    face_index.reload(db)
    return Message(message=f"{employee.name} 已停用（历史考勤记录保留）")


@router.get("/{employee_id}/faces", response_model=list[FaceOut])
def list_faces(
    employee_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    employee = db.get(Employee, employee_id)
    if employee is None:
        raise HTTPException(status_code=404, detail="员工不存在")
    faces = db.scalars(
        select(FaceEmbedding)
        .where(FaceEmbedding.employee_id == employee_id)
        .order_by(FaceEmbedding.id.desc())
    ).all()
    return [employee_service.face_out(f) for f in faces]


@router.post("/{employee_id}/faces", response_model=EnrollResult)
def enroll_faces(
    employee_id: int,
    files: list[UploadFile] = File(...),
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    employee = db.get(Employee, employee_id)
    if employee is None:
        raise HTTPException(status_code=404, detail="员工不存在")
    if not files:
        raise HTTPException(status_code=400, detail="请选择至少一张照片")
    return employee_service.enroll_faces(db, employee, files)


@router.delete("/{employee_id}/faces/{face_id}", response_model=Message)
def delete_face(
    employee_id: int,
    face_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    employee = db.get(Employee, employee_id)
    if employee is None:
        raise HTTPException(status_code=404, detail="员工不存在")
    face = db.get(FaceEmbedding, face_id)
    if face is None:
        raise HTTPException(status_code=404, detail="人脸照片不存在")
    employee_service.delete_face(db, employee, face)
    return Message(message="人脸照片已删除")
