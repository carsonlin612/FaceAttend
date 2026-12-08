"""Login / current-user endpoints."""

from collections import defaultdict, deque
from datetime import datetime, timedelta

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.security import (
    create_access_token,
    get_current_user,
    hash_password,
    verify_password,
)
from app.db.session import get_db
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    LoginRequest,
    TokenResponse,
    UserOut,
)

router = APIRouter(prefix="/auth", tags=["认证"])

_failed_attempts: dict[str, deque[datetime]] = defaultdict(deque)
MAX_ATTEMPTS = 6
WINDOW = timedelta(minutes=5)


def user_out(user: User) -> UserOut:
    employee = user.employee
    return UserOut(
        id=user.id,
        username=user.username,
        role=user.role,
        employee_id=user.employee_id,
        employee_name=employee.name if employee else None,
        department_name=employee.department.name if employee and employee.department else None,
        is_active=user.is_active,
        last_login_at=user.last_login_at,
    )


def _check_rate_limit(key: str) -> None:
    now = datetime.now()
    attempts = _failed_attempts[key]
    while attempts and now - attempts[0] > WINDOW:
        attempts.popleft()
    if len(attempts) >= MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="登录失败次数过多，请 5 分钟后再试",
        )


@router.post("/login", response_model=TokenResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    key = f"{payload.username}:{client_ip}"
    _check_rate_limit(key)

    user = db.query(User).filter(User.username == payload.username).first()
    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        _failed_attempts[key].append(datetime.now())
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED, detail="用户名或密码错误"
        )

    _failed_attempts.pop(key, None)
    user.last_login_at = datetime.now()
    db.commit()
    db.refresh(user)
    return TokenResponse(
        access_token=create_access_token(user),
        expires_in=settings.access_token_expire_minutes * 60,
        user=user_out(user),
    )


@router.get("/me", response_model=UserOut)
def me(current: User = Depends(get_current_user)):
    return user_out(current)


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.old_password, current.password_hash):
        raise HTTPException(status_code=400, detail="原密码不正确")
    current.password_hash = hash_password(payload.new_password)
    db.commit()
    return {"message": "密码修改成功"}
