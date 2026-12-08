"""Aggregate all v1 routers."""

from fastapi import APIRouter

from app.api.v1 import (
    attendance,
    auth,
    dashboard,
    departments,
    employees,
    evaluation,
    recognition,
    settings,
    ws,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(departments.router)
api_router.include_router(employees.router)
api_router.include_router(attendance.router)
api_router.include_router(recognition.router)
api_router.include_router(dashboard.router)
api_router.include_router(settings.router)
api_router.include_router(evaluation.router)
api_router.include_router(ws.router)
