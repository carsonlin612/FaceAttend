"""Department / employee / face-enrollment schemas."""

from datetime import date, datetime

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class DepartmentCreate(BaseModel):
    name: str = Field(min_length=1, max_length=64)
    code: str = Field(min_length=1, max_length=32)
    description: str | None = None


class DepartmentUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=64)
    code: str | None = Field(default=None, min_length=1, max_length=32)
    description: str | None = None


class DepartmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    code: str
    description: str | None = None
    employee_count: int = 0
    created_at: datetime


class EmployeeCreate(BaseModel):
    employee_no: str = Field(min_length=1, max_length=32)
    name: str = Field(min_length=1, max_length=64)
    department_id: int | None = None
    position: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    hire_date: date | None = None
    status: str = "active"


class EmployeeUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=64)
    department_id: int | None = None
    position: str | None = None
    email: EmailStr | None = None
    phone: str | None = None
    hire_date: date | None = None
    status: str | None = None


class EmployeeOut(BaseModel):
    id: int
    employee_no: str
    name: str
    department_id: int | None = None
    department_name: str | None = None
    position: str | None = None
    email: str | None = None
    phone: str | None = None
    hire_date: date | None = None
    status: str
    face_count: int = 0
    avatar_base64: str | None = None
    created_at: datetime


class FaceOut(BaseModel):
    id: int
    quality: float
    image_base64: str | None = None
    created_at: datetime


class EnrollFileResult(BaseModel):
    filename: str
    success: bool
    message: str
    quality: float = 0.0
    duplicate: bool = False


class EnrollResult(BaseModel):
    employee_id: int
    saved: int
    failed: int
    face_count: int
    results: list[EnrollFileResult]
