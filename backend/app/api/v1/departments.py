"""Department management."""

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import get_current_user, require_admin
from app.db.session import get_db
from app.models.employee import Department, Employee
from app.models.user import User
from app.schemas.employee import DepartmentCreate, DepartmentOut, DepartmentUpdate
from app.services.employee_service import department_out

router = APIRouter(prefix="/departments", tags=["部门"])


@router.get("", response_model=list[DepartmentOut])
def list_departments(
    db: Session = Depends(get_db), _: User = Depends(get_current_user)
):
    departments = db.scalars(select(Department).order_by(Department.id)).all()
    return [department_out(db, d) for d in departments]


@router.post("", response_model=DepartmentOut)
def create_department(
    payload: DepartmentCreate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    if db.scalar(select(Department).where(Department.name == payload.name)):
        raise HTTPException(status_code=400, detail="部门名称已存在")
    if db.scalar(select(Department).where(Department.code == payload.code)):
        raise HTTPException(status_code=400, detail="部门编码已存在")
    department = Department(**payload.model_dump())
    db.add(department)
    db.commit()
    db.refresh(department)
    return department_out(db, department)


@router.put("/{department_id}", response_model=DepartmentOut)
def update_department(
    department_id: int,
    payload: DepartmentUpdate,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    department = db.get(Department, department_id)
    if department is None:
        raise HTTPException(status_code=404, detail="部门不存在")
    for key, value in payload.model_dump(exclude_unset=True).items():
        setattr(department, key, value)
    db.commit()
    db.refresh(department)
    return department_out(db, department)


@router.delete("/{department_id}")
def delete_department(
    department_id: int,
    db: Session = Depends(get_db),
    _: User = Depends(require_admin),
):
    department = db.get(Department, department_id)
    if department is None:
        raise HTTPException(status_code=404, detail="部门不存在")
    count = db.scalar(
        select(Employee).where(Employee.department_id == department_id).limit(1)
    )
    if count:
        raise HTTPException(status_code=400, detail="该部门下仍有员工，无法删除")
    db.delete(department)
    db.commit()
    return {"message": "部门已删除"}
