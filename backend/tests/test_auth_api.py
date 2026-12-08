"""Authentication, current-user and role-based access control."""

from __future__ import annotations

from conftest import API, EMPLOYEE_PASSWORD, EMPLOYEE_USERNAME


def test_health(client):
    response = client.get("/health")
    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["engine"] in {"sface", "dlib"}
    assert isinstance(body["gallery_faces"], int)


def test_root_describes_api(client):
    response = client.get("/")
    assert response.status_code == 200
    body = response.json()
    assert body["api"] == API
    assert body["docs"] == "/docs"


def test_login_success_returns_token_and_user(client):
    response = client.post(
        f"{API}/auth/login",
        json={"username": "admin", "password": "Admin@123"},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["token_type"] == "bearer"
    assert body["access_token"]
    assert body["expires_in"] > 0
    assert body["user"]["username"] == "admin"
    assert body["user"]["role"] == "admin"
    assert body["user"]["is_active"] is True


def test_login_wrong_password_is_401(client):
    response = client.post(
        f"{API}/auth/login",
        json={"username": EMPLOYEE_USERNAME, "password": "definitely-wrong"},
    )
    assert response.status_code == 401
    assert "用户名或密码错误" in response.json()["detail"]


def test_login_unknown_user_is_401(client):
    response = client.post(
        f"{API}/auth/login",
        json={"username": "no-such-user", "password": "whatever"},
    )
    assert response.status_code == 401


def test_me_returns_bound_employee(client, employee_headers):
    response = client.get(f"{API}/auth/me", headers=employee_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["username"] == EMPLOYEE_USERNAME
    assert body["role"] == "employee"
    assert body["employee_name"] == "测试员工"
    assert body["department_name"] == "测试部"


def test_me_requires_authentication(client):
    response = client.get(f"{API}/auth/me")
    assert response.status_code == 401


def test_me_rejects_invalid_token(client):
    response = client.get(
        f"{API}/auth/me", headers={"Authorization": "Bearer not-a-real-token"}
    )
    assert response.status_code == 401


def test_change_password_rejects_wrong_old_password(client, employee_headers):
    response = client.post(
        f"{API}/auth/change-password",
        headers=employee_headers,
        json={"old_password": "wrong", "new_password": "NewPass123"},
    )
    assert response.status_code == 400
    assert "原密码" in response.json()["detail"]


def test_employee_cannot_create_employee(client, employee_headers, unique):
    response = client.post(
        f"{API}/employees",
        headers=employee_headers,
        json={"employee_no": f"X{unique}", "name": "越权员工"},
    )
    assert response.status_code == 403
    assert "管理员" in response.json()["detail"]


def test_employee_can_read_employee_list(client, employee_headers):
    response = client.get(f"{API}/employees", headers=employee_headers)
    assert response.status_code == 200
    assert response.json()["total"] >= 3


def test_tampered_password_is_rejected_on_login(client):
    """Changing the stored hash invalidates the old password immediately."""
    from app.core.security import hash_password
    from app.db.session import SessionLocal
    from app.models.user import User

    with SessionLocal() as db:
        user = db.query(User).filter(User.username == EMPLOYEE_USERNAME).one()
        original_hash = user.password_hash
        user.password_hash = hash_password("Temporary@123")
        db.commit()
    try:
        old = client.post(
            f"{API}/auth/login",
            json={"username": EMPLOYEE_USERNAME, "password": EMPLOYEE_PASSWORD},
        )
        new = client.post(
            f"{API}/auth/login",
            json={"username": EMPLOYEE_USERNAME, "password": "Temporary@123"},
        )
        assert old.status_code == 401
        assert new.status_code == 200
    finally:
        with SessionLocal() as db:
            user = db.query(User).filter(User.username == EMPLOYEE_USERNAME).one()
            user.password_hash = original_hash
            db.commit()
