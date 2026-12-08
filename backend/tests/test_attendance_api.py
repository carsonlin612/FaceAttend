"""Attendance query, manual correction and export endpoints."""

from __future__ import annotations

from conftest import API, SEED


def test_manual_attendance_create_query_update_and_duplicate(
    client, admin_headers
):
    payload = {
        "employee_id": SEED["employee_2_id"],
        "work_date": "2024-02-10",
        "check_in_at": "2024-02-10T09:20:00",
        "note": "补录",
    }
    created = client.post(
        f"{API}/attendance/manual", headers=admin_headers, json=payload
    )
    assert created.status_code == 200, created.text
    record = created.json()
    assert record["status"] == "late"
    assert record["status_label"] == "迟到"
    assert record["source"] == "manual"
    assert record["confidence"] == 100.0
    assert record["note"] == "补录"
    record_id = record["id"]

    duplicate = client.post(
        f"{API}/attendance/manual", headers=admin_headers, json=payload
    )
    assert duplicate.status_code == 400
    assert "已有考勤记录" in duplicate.json()["detail"]

    queried = client.get(
        f"{API}/attendance/records",
        headers=admin_headers,
        params={
            "start_date": "2024-02-10",
            "end_date": "2024-02-10",
            "employee_id": SEED["employee_2_id"],
        },
    )
    assert queried.status_code == 200
    assert queried.json()["total"] == 1

    updated = client.put(
        f"{API}/attendance/records/{record_id}",
        headers=admin_headers,
        json={
            "check_in_at": "2024-02-10T08:50:00",
            "check_out_at": "2024-02-10T18:10:00",
            "note": "已修正",
        },
    )
    assert updated.status_code == 200
    assert updated.json()["status"] == "present"
    assert updated.json()["note"] == "已修正"

    missing = client.put(
        f"{API}/attendance/records/999999",
        headers=admin_headers,
        json={"note": "x"},
    )
    assert missing.status_code == 404


def test_employee_cannot_create_manual_attendance(client, employee_headers):
    response = client.post(
        f"{API}/attendance/manual",
        headers=employee_headers,
        json={
            "employee_id": SEED["employee_id"],
            "work_date": "2024-02-20",
            "check_in_at": "2024-02-20T09:00:00",
        },
    )
    assert response.status_code == 403


def test_employee_records_are_scoped_to_self(client, employee_headers):
    # An explicit employee_id belonging to a colleague must be ignored.
    response = client.get(
        f"{API}/attendance/records",
        headers=employee_headers,
        params={"employee_id": SEED["employee_2_id"], "page_size": 200},
    )
    assert response.status_code == 200
    rows = response.json()["items"]
    assert rows
    assert all(row["employee_id"] == SEED["employee_id"] for row in rows)


def test_my_attendance(client, employee_headers, admin_headers):
    response = client.get(f"{API}/attendance/my", headers=employee_headers)
    assert response.status_code == 200
    rows = response.json()
    assert rows
    assert all(row["employee_id"] == SEED["employee_id"] for row in rows)

    # The admin account is not bound to an employee.
    admin_response = client.get(f"{API}/attendance/my", headers=admin_headers)
    assert admin_response.status_code == 400


def test_today_overview_shape(client, admin_headers):
    response = client.get(f"{API}/attendance/today", headers=admin_headers)
    assert response.status_code == 200
    body = response.json()
    assert set(body) >= {
        "date",
        "total_employees",
        "checked_in",
        "late",
        "not_checked_in",
        "records",
    }
    assert body["total_employees"] >= 2
    assert body["checked_in"] >= 1
    assert body["late"] >= 1


def test_export_csv(client, admin_headers):
    created = client.post(
        f"{API}/attendance/manual",
        headers=admin_headers,
        json={
            "employee_id": SEED["employee_2_id"],
            "work_date": "2024-02-14",
            "check_in_at": "2024-02-14T09:00:00",
            "check_out_at": "2024-02-14T18:00:00",
        },
    )
    assert created.status_code == 200
    response = client.get(
        f"{API}/attendance/export",
        headers=admin_headers,
        params={"start_date": "2024-02-14", "end_date": "2024-02-14", "fmt": "csv"},
    )
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    text = response.content.decode("utf-8-sig")
    assert "工号,姓名,部门" in text
    assert "测试员工二" in text
    assert "正常" in text


def test_export_csv_english(client, admin_headers):
    created = client.post(
        f"{API}/attendance/manual",
        headers=admin_headers,
        json={
            "employee_id": SEED["employee_2_id"],
            "work_date": "2024-02-16",
            "check_in_at": "2024-02-16T09:00:00",
            "check_out_at": "2024-02-16T18:00:00",
        },
    )
    assert created.status_code == 200
    response = client.get(
        f"{API}/attendance/export",
        headers=admin_headers,
        params={
            "start_date": "2024-02-16",
            "end_date": "2024-02-16",
            "fmt": "csv",
            "lang": "en",
        },
    )
    assert response.status_code == 200
    assert "text/csv" in response.headers["content-type"]
    text = response.content.decode("utf-8-sig")
    assert "Employee No.,Name,Department" in text
    assert "Present" in text
    assert "工号,姓名,部门" not in text


def test_export_xlsx(client, admin_headers):
    created = client.post(
        f"{API}/attendance/manual",
        headers=admin_headers,
        json={
            "employee_id": SEED["employee_2_id"],
            "work_date": "2024-02-15",
            "check_in_at": "2024-02-15T09:00:00",
        },
    )
    assert created.status_code == 200
    response = client.get(
        f"{API}/attendance/export",
        headers=admin_headers,
        params={"start_date": "2024-02-15", "end_date": "2024-02-15", "fmt": "xlsx"},
    )
    assert response.status_code == 200
    assert "spreadsheetml" in response.headers["content-type"]
    assert response.content[:2] == b"PK"


def test_delete_attendance_record(client, admin_headers):
    created = client.post(
        f"{API}/attendance/manual",
        headers=admin_headers,
        json={
            "employee_id": SEED["employee_2_id"],
            "work_date": "2024-02-11",
            "check_in_at": "2024-02-11T09:00:00",
        },
    )
    assert created.status_code == 200
    record_id = created.json()["id"]

    deleted = client.delete(
        f"{API}/attendance/records/{record_id}", headers=admin_headers
    )
    assert deleted.status_code == 200

    queried = client.get(
        f"{API}/attendance/records",
        headers=admin_headers,
        params={
            "start_date": "2024-02-11",
            "end_date": "2024-02-11",
            "employee_id": SEED["employee_2_id"],
        },
    )
    assert queried.json()["total"] == 0
    assert client.delete(
        f"{API}/attendance/records/{record_id}", headers=admin_headers
    ).status_code == 404


def test_invalid_export_format_is_422(client, admin_headers):
    response = client.get(
        f"{API}/attendance/export", headers=admin_headers, params={"fmt": "pdf"}
    )
    assert response.status_code == 422


def test_manual_attendance_for_inactive_employee(client, admin_headers):
    response = client.post(
        f"{API}/attendance/manual",
        headers=admin_headers,
        json={
            "employee_id": SEED["inactive_employee_id"],
            "work_date": "2024-02-16",
            "check_in_at": "2024-02-16T09:00:00",
        },
    )
    assert response.status_code == 400
    assert "已停用" in response.json()["detail"]
