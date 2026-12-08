"""Image decoding, multi-face recognition and audit logging."""

from __future__ import annotations

import base64
import binascii
import time

import cv2
import numpy as np
from sqlalchemy.orm import Session

from app.core.constants import RecognitionResult
from app.models.recognition import RecognitionLog
from app.schemas.recognition import Box, FaceMatch, IdentifyResponse
from app.services import settings_service
from app.services.face import face_index

RESULT_LABELS = {
    RecognitionResult.SUCCESS: "识别成功",
    RecognitionResult.UNKNOWN: "陌生人",
    RecognitionResult.DUPLICATE: "重复打卡",
    RecognitionResult.SPOOF: "活体未通过",
    RecognitionResult.ERROR: "识别异常",
}


def decode_image_bytes(data: bytes) -> np.ndarray | None:
    if not data:
        return None
    arr = np.frombuffer(data, dtype=np.uint8)
    return cv2.imdecode(arr, cv2.IMREAD_COLOR)


def decode_base64_image(value: str) -> np.ndarray | None:
    if not value:
        return None
    if "," in value:
        value = value.split(",", 1)[1]
    try:
        data = base64.b64decode(value, validate=False)
    except (binascii.Error, ValueError):
        return None
    return decode_image_bytes(data)


def recognize_image(db: Session, image_bgr: np.ndarray) -> IdentifyResponse:
    """Detect every face and match each one against the active gallery."""
    started = time.perf_counter()
    face_index.ensure_loaded(db)
    engine = face_index.engine
    engine_name = face_index.engine_name
    raw_threshold = settings_service.match_threshold(db, engine_name)
    min_similarity = engine.min_similarity(raw_threshold)

    faces = engine.detect_and_embed(image_bgr)
    results: list[FaceMatch] = []
    for face in faces:
        match = (
            face_index.search(face.embedding, engine_name, min_similarity)
            if face.embedding is not None
            else None
        )
        results.append(
            FaceMatch(
                bbox=Box(x=face.x, y=face.y, width=face.width, height=face.height),
                matched=bool(match and match.matched),
                employee_id=match.employee_id if match else None,
                employee_name=match.employee_name if match else None,
                employee_no=match.employee_no if match else None,
                confidence=match.confidence if match else 0.0,
                similarity=match.similarity if match else 0.0,
                engine=engine_name,
            )
        )
    elapsed_ms = (time.perf_counter() - started) * 1000
    return IdentifyResponse(
        faces=results,
        faces_detected=len(results),
        elapsed_ms=round(elapsed_ms, 2),
    )


def log_recognition(
    db: Session,
    *,
    result: str,
    employee_id: int | None = None,
    employee_name: str | None = None,
    predicted_name: str | None = None,
    confidence: float = 0.0,
    distance: float = 0.0,
    liveness_passed: bool = False,
    ip: str | None = None,
) -> RecognitionLog:
    log = RecognitionLog(
        employee_id=employee_id,
        predicted_name=predicted_name or employee_name,
        confidence=confidence,
        distance=distance,
        liveness_passed=liveness_passed,
        result=result,
        ip=ip,
    )
    db.add(log)
    db.commit()
    db.refresh(log)
    return log
