"""Runtime settings endpoints."""

from __future__ import annotations

import pytest

from conftest import API


@pytest.fixture()
def restore_settings(client, admin_headers):
    original = client.get(f"{API}/settings", headers=admin_headers).json()
    yield
    restored = client.put(
        f"{API}/settings", headers=admin_headers, json=original
    )
    assert restored.status_code == 200


def test_get_settings_defaults(client, admin_headers):
    response = client.get(f"{API}/settings", headers=admin_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["work_start"] == "09:00"
    assert body["work_end"] == "18:00"
    assert body["late_grace_minutes"] == 5
    assert body["early_leave_grace_minutes"] == 5
    assert body["duplicate_interval_minutes"] == 5
    assert 0.1 <= body["match_threshold_sface"] <= 0.9
    assert isinstance(body["liveness_required"], bool)


def test_update_settings(client, admin_headers, restore_settings):
    response = client.put(
        f"{API}/settings",
        headers=admin_headers,
        json={
            "company_name": "测试公司",
            "work_start": "08:30",
            "work_end": "17:30",
            "late_grace_minutes": 10,
            "liveness_required": False,
        },
    )
    assert response.status_code == 200
    body = response.json()
    assert body["company_name"] == "测试公司"
    assert body["work_start"] == "08:30"
    assert body["work_end"] == "17:30"
    assert body["late_grace_minutes"] == 10
    assert body["liveness_required"] is False

    fetched = client.get(f"{API}/settings", headers=admin_headers).json()
    assert fetched["company_name"] == "测试公司"


def test_work_start_must_precede_work_end(client, admin_headers, restore_settings):
    response = client.put(
        f"{API}/settings",
        headers=admin_headers,
        json={"work_start": "18:00", "work_end": "09:00"},
    )
    assert response.status_code == 400
    assert "必须早于" in response.json()["detail"]


def test_settings_range_validation(client, admin_headers):
    response = client.put(
        f"{API}/settings",
        headers=admin_headers,
        json={"late_grace_minutes": 999},
    )
    assert response.status_code == 422


def test_employee_cannot_update_settings(client, employee_headers):
    response = client.put(
        f"{API}/settings",
        headers=employee_headers,
        json={"company_name": "越权修改"},
    )
    assert response.status_code == 403


def test_employee_can_read_settings(client, employee_headers):
    response = client.get(f"{API}/settings", headers=employee_headers)
    assert response.status_code == 200
    assert "work_start" in response.json()
