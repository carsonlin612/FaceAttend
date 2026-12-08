"""One-shot recognition and recognition audit log endpoints."""

from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.constants import RecognitionResult
from app.core.security import get_current_user
from app.db.session import get_db
from app.models.recognition import RecognitionLog
from app.models.user import User
from app.schemas.common import Page
from app.schemas.recognition import (
    IdentifyBase64Request,
    IdentifyResponse,
    RecognitionLogOut,
)
from app.services import recognition_service
from app.services.dashboard_service import log_to_out
from app.services.face import face_index

router = APIRouter(prefix="/recognition", tags=["识别"])


def _log_faces(db: Session, result: IdentifyResponse, ip: str | None, log: bool) -> None:
    if not log:
        return
    for face in result.faces:
        if face.matched:
            recognition_service.log_recognition(
                db,
                result=RecognitionResult.SUCCESS.value,
                employee_id=face.employee_id,
                employee_name=face.employee_name,
                confidence=face.confidence,
                distance=1 - face.similarity,
                liveness_passed=False,
                ip=ip,
            )
        else:
            recognition_service.log_recognition(
                db,
                result=RecognitionResult.UNKNOWN.value,
                predicted_name="Unknown",
                confidence=0.0,
                distance=1 - face.similarity,
                liveness_passed=False,
                ip=ip,
            )


@router.post("/identify", response_model=IdentifyResponse)
def identify(
    file: UploadFile = File(...),
    log: bool = True,
    db: Session = Depends(get_db),
    current: User = Depends(get_current_user),
):
    data = file.file.read()
    if len(data) > settings.max_upload_mb * 1024 * 1024:
        raise HTTPException(status_code=413, detail="图片过大")
    image = recognition_service.decode_image_bytes(data)
    if image is None:
        raise HTTPException(status_code=400, detail="无法解码图片")
    result = recognition_service.recognize_image(db, image)
    _log_faces(db, result, None, log)
    return result


@router.post("/identify-base64", response_model=IdentifyResponse)
def identify_base64(
    payload: IdentifyBase64Request,
    db: Session = Depends(get_db),
    current: User = Depends(get_current_user),
):
    if len(payload.image_base64) > settings.max_upload_mb * 1024 * 1024 * 2:
        raise HTTPException(status_code=413, detail="图片过大")
    image = recognition_service.decode_base64_image(payload.image_base64)
    if image is None:
        raise HTTPException(status_code=400, detail="无法解码图片")
    result = recognition_service.recognize_image(db, image)
    _log_faces(db, result, None, payload.log)
    return result


@router.get("/engine")
def engine_info():
    return {
        "engine": face_index.engine_name,
        "gallery_faces": len(face_index.entries),
        "engine_loaded": True,
    }


@router.get("/logs", response_model=Page[RecognitionLogOut])
def logs(
    result: str | None = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=200),
    db: Session = Depends(get_db),
    _: User = Depends(get_current_user),
):
    conditions = []
    if result:
        conditions.append(RecognitionLog.result == result)
    stmt = select(RecognitionLog).where(*conditions).order_by(
        RecognitionLog.created_at.desc(), RecognitionLog.id.desc()
    )
    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    rows = db.scalars(stmt.offset((page - 1) * page_size).limit(page_size)).all()
    return Page(
        items=[log_to_out(r) for r in rows],
        total=int(total),
        page=page,
        page_size=page_size,
        pages=max(1, (int(total) + page_size - 1) // page_size),
    )
