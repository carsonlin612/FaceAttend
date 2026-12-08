"""Dashboard aggregation endpoint."""

from __future__ import annotations

from conftest import API


def test_dashboard_summary_shape(client, admin_headers):
    response = client.get(
        f"{API}/dashboard/summary", headers=admin_headers, params={"days": 7}
    )
    assert response.status_code == 200
    body = response.json()
    summary = body["summary"]
    assert summary["total_employees"] >= 2
    assert summary["checked_in"] >= 1
    assert summary["late"] >= 1
    assert 0 <= summary["attendance_rate"] <= 100
    assert summary["unknown_attempts"] >= 1
    assert len(body["trend"]) == 7
    assert all({"date", "present", "late"} <= set(point) for point in body["trend"])
    assert any(dept["name"] == "测试部" for dept in body["departments"])
    assert len(body["recent_records"]) >= 1
    assert len(body["recent_logs"]) >= 1


def test_dashboard_custom_window(client, admin_headers):
    response = client.get(
        f"{API}/dashboard/summary", headers=admin_headers, params={"days": 30}
    )
    assert response.status_code == 200
    assert len(response.json()["trend"]) == 30


def test_dashboard_invalid_window(client, admin_headers):
    assert (
        client.get(
            f"{API}/dashboard/summary", headers=admin_headers, params={"days": 0}
        ).status_code
        == 422
    )
    assert (
        client.get(
            f"{API}/dashboard/summary", headers=admin_headers, params={"days": 31}
        ).status_code
        == 422
    )


def test_dashboard_requires_login(client):
    assert client.get(f"{API}/dashboard/summary").status_code == 401


def test_employee_can_view_dashboard(client, employee_headers):
    response = client.get(f"{API}/dashboard/summary", headers=employee_headers)
    assert response.status_code == 200
    assert "summary" in response.json()
