"""Offline model-evaluation report endpoint."""

from fastapi import APIRouter, Depends

from app.core.security import get_current_user
from app.models.user import User
from app.services import evaluation_service

router = APIRouter(prefix="/evaluation", tags=["模型评估"])


@router.get("/summary")
def summary(_: User = Depends(get_current_user)):
    return evaluation_service.summary()
