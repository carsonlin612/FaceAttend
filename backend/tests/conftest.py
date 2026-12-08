"""Shared pytest fixtures.

The app builds its SQLAlchemy engine and face gallery at import time, so the
test database / upload paths must be redirected through environment variables
*before* any `app.*` module is imported.  Each test session therefore uses an
isolated temporary SQLite database and face directory.
"""

from __future__ import annotations

import os
import shutil
import sys
import tempfile
import uuid
from datetime import date, datetime, time
from pathlib import Path

import pytest

BACKEND_DIR = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_DIR))

_TEST_ROOT = Path(tempfile.mkdtemp(prefix="faceattend-tests-"))
os.environ.update(
    {
        "DATABASE_URL": f"sqlite:///{(_TEST_ROOT / 'test.db').as_posix()}",
        "DATA_DIR": str(_TEST_ROOT),
        "FACES_DIR": str(_TEST_ROOT / "faces"),
        "JWT_SECRET": "test-secret-do-not-use-in-production",
        "FACE_ENGINE": "sface",
    }
)

from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from app.core.constants import AttendanceStatus, Role  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.session import SessionLocal, engine  # noqa: E402
from app.main import app  # noqa: E402
from app.models.attendance import AttendanceRecord  # noqa: E402
from app.models.employee import Department, Employee  # noqa: E402
from app.models.recognition import RecognitionLog  # noqa: E402
from app.models.user import User  # noqa: E402

API = "/api/v1"

ADMIN_USERNAME = "admin"
ADMIN_PASSWORD = "Admin@123"
EMPLOYEE_USERNAME = "tester"
EMPLOYEE_PASSWORD = "Employee@123"

# Seeded ids are exposed for tests that need a known employee / department.
SEED = {
    "department_id": None,
    "empty_department_id": None,
    "employee_id": None,
    "employee_2_id": None,
    "inactive_employee_id": None,
}


def _seed_database() -> None:
    """Create a small, deterministic data set once per test session."""
    with SessionLocal() as db:
        tech = Department(name="测试部", code="TEST", description="自动化测试部门")
        empty = Department(name="空部门", code="EMPTY", description="用于删除测试")
        db.add_all([tech, empty])
        db.flush()

        e1 = Employee(
            employee_no="T0001",
            name="测试员工",
            department_id=tech.id,
            position="后端工程师",
            email="tester@example.com",
            hire_date=date(2024, 1, 2),
            status="active",
        )
        e2 = Employee(
            employee_no="T0002",
            name="测试员工二",
            department_id=tech.id,
            position="产品经理",
            status="active",
        )
        e3 = Employee(
            employee_no="T0003",
            name="已停用员工",
            department_id=tech.id,
            status="inactive",
        )
        db.add_all([e1, e2, e3])
        db.flush()

        db.add_all(
            [
                User(
                    username=ADMIN_USERNAME,
                    password_hash=hash_password(ADMIN_PASSWORD),
                    role=Role.ADMIN.value,
                    employee_id=None,
                    is_active=True,
                ),
                User(
                    username=EMPLOYEE_USERNAME,
                    password_hash=hash_password(EMPLOYEE_PASSWORD),
                    role=Role.EMPLOYEE.value,
                    employee_id=e1.id,
                    is_active=True,
                ),
            ]
        )

        today = date.today()
        db.add(
            AttendanceRecord(
                employee_id=e1.id,
                work_date=today,
                check_in_at=datetime.combine(today, time(9, 10)),
                status=AttendanceStatus.LATE.value,
                confidence=96.5,
                liveness_passed=True,
                source="kiosk",
            )
        )
        db.add_all(
            [
                RecognitionLog(
                    employee_id=e1.id,
                    predicted_name=e1.name,
                    confidence=96.5,
                    distance=0.12,
                    liveness_passed=True,
                    result="success",
                    ip="127.0.0.1",
                ),
                RecognitionLog(
                    employee_id=None,
                    predicted_name=None,
                    confidence=0.0,
                    distance=0.61,
                    liveness_passed=False,
                    result="unknown",
                    ip="127.0.0.1",
                ),
            ]
        )
        db.commit()

        SEED.update(
            department_id=tech.id,
            empty_department_id=empty.id,
            employee_id=e1.id,
            employee_2_id=e2.id,
            inactive_employee_id=e3.id,
        )


@pytest.fixture(scope="session")
def client():
    """A TestClient whose lifespan creates the schema, plus seeded demo data."""
    with TestClient(app) as test_client:
        _seed_database()
        yield test_client
    engine.dispose()
    shutil.rmtree(_TEST_ROOT, ignore_errors=True)


@pytest.fixture()
def db() -> Session:
    session = SessionLocal()
    try:
        yield session
    finally:
        session.rollback()
        session.close()


def _login(client: TestClient, username: str, password: str) -> dict[str, str]:
    response = client.post(
        f"{API}/auth/login", json={"username": username, "password": password}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['access_token']}"}


@pytest.fixture(scope="session")
def admin_headers(client: TestClient) -> dict[str, str]:
    return _login(client, ADMIN_USERNAME, ADMIN_PASSWORD)


@pytest.fixture(scope="session")
def employee_headers(client: TestClient) -> dict[str, str]:
    return _login(client, EMPLOYEE_USERNAME, EMPLOYEE_PASSWORD)


@pytest.fixture()
def unique() -> str:
    return uuid.uuid4().hex[:8]
