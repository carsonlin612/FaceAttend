"""Department and employee management endpoints."""

from __future__ import annotations

from conftest import API, SEED


def test_list_departments_includes_seeded_rows(client, admin_headers):
    response = client.get(f"{API}/departments", headers=admin_headers)
    assert response.status_code == 200
    names = {item["name"] for item in response.json()}
    assert {"测试部", "空部门"} <= names


def test_department_crud_and_delete_guard(client, admin_headers, unique):
    created = client.post(
        f"{API}/departments",
        headers=admin_headers,
        json={"name": f"临时部门{unique}", "code": f"D{unique}", "description": "test"},
    )
    assert created.status_code == 200
    department = created.json()
    assert department["employee_count"] == 0
    department_id = department["id"]

    updated = client.put(
        f"{API}/departments/{department_id}",
        headers=admin_headers,
        json={"description": "已更新"},
    )
    assert updated.status_code == 200
    assert updated.json()["description"] == "已更新"

    employee = client.post(
        f"{API}/employees",
        headers=admin_headers,
        json={
            "employee_no": f"E{unique}",
            "name": "部门删除保护",
            "department_id": department_id,
        },
    )
    assert employee.status_code == 200
    employee_id = employee.json()["id"]

    blocked = client.delete(f"{API}/departments/{department_id}", headers=admin_headers)
    assert blocked.status_code == 400
    assert "仍有员工" in blocked.json()["detail"]

    # Move the employee out and deactivate it, then the department can go.
    moved = client.put(
        f"{API}/employees/{employee_id}",
        headers=admin_headers,
        json={"department_id": None, "status": "inactive"},
    )
    assert moved.status_code == 200
    deleted = client.delete(f"{API}/departments/{department_id}", headers=admin_headers)
    assert deleted.status_code == 200


def test_duplicate_department_name_is_rejected(client, admin_headers):
    response = client.post(
        f"{API}/departments",
        headers=admin_headers,
        json={"name": "测试部", "code": "ANOTHER"},
    )
    assert response.status_code == 400
    assert "名称已存在" in response.json()["detail"]


def test_employee_cannot_create_department(client, employee_headers, unique):
    response = client.post(
        f"{API}/departments",
        headers=employee_headers,
        json={"name": f"越权部门{unique}", "code": f"X{unique}"},
    )
    assert response.status_code == 403


def test_employee_create_search_update_and_deactivate(
    client, admin_headers, unique
):
    employee_no = f"EMP{unique}"
    created = client.post(
        f"{API}/employees",
        headers=admin_headers,
        json={
            "employee_no": employee_no,
            "name": f"新员工{unique}",
            "department_id": SEED["department_id"],
            "position": "实习生",
            "email": f"{unique}@example.com",
            "phone": "13800000000",
            "hire_date": "2026-01-05",
        },
    )
    assert created.status_code == 200, created.text
    employee = created.json()
    assert employee["employee_no"] == employee_no
    assert employee["face_count"] == 0
    assert employee["avatar_base64"] is None
    employee_id = employee["id"]

    found = client.get(
        f"{API}/employees", headers=admin_headers, params={"search": employee_no}
    )
    assert found.status_code == 200
    assert found.json()["total"] == 1
    assert found.json()["items"][0]["id"] == employee_id

    detail = client.get(f"{API}/employees/{employee_id}", headers=admin_headers)
    assert detail.status_code == 200
    assert detail.json()["department_name"] == "测试部"

    updated = client.put(
        f"{API}/employees/{employee_id}",
        headers=admin_headers,
        json={"position": "正式员工", "status": "active"},
    )
    assert updated.status_code == 200
    assert updated.json()["position"] == "正式员工"

    faces = client.get(f"{API}/employees/{employee_id}/faces", headers=admin_headers)
    assert faces.status_code == 200
    assert faces.json() == []

    deactivated = client.delete(
        f"{API}/employees/{employee_id}", headers=admin_headers
    )
    assert deactivated.status_code == 200
    after = client.get(f"{API}/employees/{employee_id}", headers=admin_headers)
    assert after.status_code == 200
    assert after.json()["status"] == "inactive"


def test_duplicate_employee_no_is_rejected(client, admin_headers):
    response = client.post(
        f"{API}/employees",
        headers=admin_headers,
        json={"employee_no": "T0001", "name": "重复工号"},
    )
    assert response.status_code == 400
    assert "工号已存在" in response.json()["detail"]


def test_employee_with_missing_department_is_rejected(client, admin_headers, unique):
    response = client.post(
        f"{API}/employees",
        headers=admin_headers,
        json={"employee_no": f"M{unique}", "name": "无部门", "department_id": 999999},
    )
    assert response.status_code == 400
    assert "部门不存在" in response.json()["detail"]


def test_missing_employee_is_404(client, admin_headers):
    assert client.get(f"{API}/employees/999999", headers=admin_headers).status_code == 404
    assert client.put(
        f"{API}/employees/999999", headers=admin_headers, json={"name": "x"}
    ).status_code == 404
    assert client.delete(
        f"{API}/employees/999999", headers=admin_headers
    ).status_code == 404


def test_employee_cannot_deactivate_employee(client, employee_headers):
    response = client.delete(
        f"{API}/employees/{SEED['employee_2_id']}", headers=employee_headers
    )
    assert response.status_code == 403


def test_department_filters_employees(client, admin_headers):
    response = client.get(
        f"{API}/employees",
        headers=admin_headers,
        params={"department_id": SEED["department_id"], "status": "active"},
    )
    assert response.status_code == 200
    assert response.json()["total"] >= 2
    assert all(
        row["department_id"] == SEED["department_id"]
        for row in response.json()["items"]
    )
    assert all(row["status"] == "active" for row in response.json()["items"])


def test_pagination_metadata(client, admin_headers):
    response = client.get(
        f"{API}/employees",
        headers=admin_headers,
        params={"page": 1, "page_size": 2},
    )
    assert response.status_code == 200
    body = response.json()
    assert body["page"] == 1
    assert body["page_size"] == 2
    assert len(body["items"]) <= 2
    assert body["pages"] >= 1
