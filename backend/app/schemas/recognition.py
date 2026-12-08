"""Recognition and audit-log schemas."""

from datetime import datetime

from pydantic import BaseModel


class Box(BaseModel):
    x: int
    y: int
    width: int
    height: int


class FaceMatch(BaseModel):
    bbox: Box
    matched: bool
    employee_id: int | None = None
    employee_name: str | None = None
    employee_no: str | None = None
    confidence: float = 0.0
    similarity: float = 0.0
    engine: str = "sface"


class IdentifyResponse(BaseModel):
    faces: list[FaceMatch]
    faces_detected: int
    elapsed_ms: float


class IdentifyBase64Request(BaseModel):
    image_base64: str
    log: bool = True


class RecognitionLogOut(BaseModel):
    id: int
    employee_id: int | None = None
    predicted_name: str | None = None
    confidence: float
    distance: float
    liveness_passed: bool
    result: str
    result_label: str
    ip: str | None = None
    created_at: datetime
