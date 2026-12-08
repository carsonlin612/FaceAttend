"""WebSocket kiosk: stream frames, run liveness + recognition, log attendance.

Protocol (JSON text frames):
    client -> {"type": "frame", "image": "data:image/jpeg;base64,..."}
    server -> {"type": "ready" | "status" | "success" | "duplicate" |
                      "unknown" | "liveness_failed" | "error", ...}

The client captures a frame every ~150 ms; the server detects the largest
face, matches it against the gallery, checks for a blink, and after three
consecutive successful frames writes the attendance record.
"""

from __future__ import annotations

import asyncio
import json
import time

from fastapi import APIRouter, HTTPException, Query, WebSocket, WebSocketDisconnect

from app.core.constants import EventType, RecognitionResult
from app.core.security import user_from_token
from app.db.session import SessionLocal
from app.schemas.recognition import FaceMatch
from app.services import attendance_service, recognition_service, settings_service
from app.services.face import face_index
from app.services.liveness import LivenessState, LivenessTracker

router = APIRouter(tags=["实时打卡"])

VALID_EVENTS = {EventType.CHECK_IN.value, EventType.CHECK_OUT.value, EventType.AUTO.value}


def _face_payload(face: FaceMatch) -> dict:
    return {
        "bbox": {
            "x": face.bbox.x,
            "y": face.bbox.y,
            "width": face.bbox.width,
            "height": face.bbox.height,
        },
        "matched": face.matched,
        "employee_id": face.employee_id,
        "employee_name": face.employee_name,
        "employee_no": face.employee_no,
        "confidence": round(face.confidence, 1),
        "similarity": round(face.similarity, 4),
    }


def _liveness_payload(state: LivenessState) -> dict:
    return {
        "required": state.required,
        "face_found": state.face_found,
        "ear": round(state.ear, 4) if state.ear is not None else None,
        "blinks": state.blinks,
        "passed": state.passed,
        "progress": round(state.progress, 2),
        "message": state.message,
    }


@router.websocket("/ws/kiosk")
async def kiosk(
    websocket: WebSocket,
    token: str = Query(default=""),
    event_type: str = Query(default="check_in"),
):
    await websocket.accept()
    if event_type not in VALID_EVENTS:
        event_type = EventType.CHECK_IN.value

    db = SessionLocal()
    try:
        try:
            user_from_token(db, token)
        except HTTPException as exc:
            await websocket.send_json({"type": "error", "message": exc.detail})
            await websocket.close(code=1008)
            return

        liveness_required = settings_service.get_bool(db, "liveness_required")
        company = settings_service.get_value(db, "company_name")
        face_index.ensure_loaded(db)
        tracker = LivenessTracker(required=liveness_required)
        ip = websocket.client.host if websocket.client else None

        await websocket.send_json(
            {
                "type": "ready",
                "engine": face_index.engine_name,
                "gallery_faces": len(face_index.entries),
                "liveness_required": liveness_required,
                "event_type": event_type,
                "company_name": company,
            }
        )

        stable_employee_id: int | None = None
        stable_count = 0
        cooldown_until = 0.0
        unknown_since: float | None = None
        unknown_logged = False
        liveness_failed = False

        while True:
            try:
                raw = await websocket.receive_text()
            except WebSocketDisconnect:
                break
            try:
                message = json.loads(raw)
            except json.JSONDecodeError:
                continue

            msg_type = message.get("type")
            if msg_type == "ping":
                await websocket.send_json({"type": "pong", "ts": time.time()})
                continue
            if msg_type == "reset":
                tracker.reset()
                stable_employee_id = None
                stable_count = 0
                unknown_since = None
                unknown_logged = False
                liveness_failed = False
                cooldown_until = 0.0
                await websocket.send_json({"type": "reset_ok"})
                continue
            if msg_type != "frame":
                continue

            image = recognition_service.decode_base64_image(message.get("image", ""))
            if image is None:
                await websocket.send_json({"type": "error", "message": "无法解码视频帧"})
                continue

            try:
                result = recognition_service.recognize_image(db, image)
            except Exception as exc:  # keep the kiosk alive on a bad frame
                await websocket.send_json({"type": "error", "message": f"识别失败: {exc}"})
                continue

            largest = (
                max(result.faces, key=lambda f: f.bbox.width * f.bbox.height)
                if result.faces
                else None
            )
            if largest is not None:
                bbox = (largest.bbox.x, largest.bbox.y, largest.bbox.width, largest.bbox.height)
            else:
                bbox = (0, 0, 0, 0)
            liveness = tracker.update(image, bbox)

            await websocket.send_json(
                {
                    "type": "status",
                    "faces": [_face_payload(f) for f in result.faces],
                    "largest_face_index": result.faces.index(largest) if largest else None,
                    "liveness": _liveness_payload(liveness),
                    "elapsed_ms": result.elapsed_ms,
                }
            )

            now = time.monotonic()
            if now < cooldown_until:
                stable_count = 0
                continue

            if largest is not None and largest.matched and liveness.passed:
                if stable_employee_id == largest.employee_id:
                    stable_count += 1
                else:
                    stable_employee_id = largest.employee_id
                    stable_count = 1

                if stable_count >= 3:
                    try:
                        action, record, text = attendance_service.mark_attendance(
                            db,
                            employee_id=largest.employee_id,
                            event_type=event_type,
                            confidence=largest.confidence,
                            liveness_passed=liveness.passed,
                            source="kiosk",
                        )
                    except HTTPException as exc:
                        await websocket.send_json({"type": "error", "message": exc.detail})
                        stable_count = 0
                        continue

                    record_payload = attendance_service.record_to_out(record).model_dump(
                        mode="json"
                    )
                    employee_payload = {
                        "id": largest.employee_id,
                        "name": largest.employee_name,
                        "employee_no": largest.employee_no,
                        "confidence": largest.confidence,
                    }
                    if action == "duplicate":
                        recognition_service.log_recognition(
                            db,
                            result=RecognitionResult.DUPLICATE.value,
                            employee_id=largest.employee_id,
                            employee_name=largest.employee_name,
                            confidence=largest.confidence,
                            distance=1 - largest.similarity,
                            liveness_passed=liveness.passed,
                            ip=ip,
                        )
                        await websocket.send_json(
                            {
                                "type": "duplicate",
                                "action": action,
                                "message": text,
                                "employee": employee_payload,
                                "record": record_payload,
                            }
                        )
                    else:
                        recognition_service.log_recognition(
                            db,
                            result=RecognitionResult.SUCCESS.value,
                            employee_id=largest.employee_id,
                            employee_name=largest.employee_name,
                            confidence=largest.confidence,
                            distance=1 - largest.similarity,
                            liveness_passed=liveness.passed,
                            ip=ip,
                        )
                        await websocket.send_json(
                            {
                                "type": "success",
                                "action": action,
                                "message": text,
                                "employee": employee_payload,
                                "record": record_payload,
                            }
                        )
                    tracker.reset()
                    stable_employee_id = None
                    stable_count = 0
                    unknown_since = None
                    unknown_logged = False
                    cooldown_until = now + 2.5
                continue

            # --- no successful match this frame ---
            stable_employee_id = None
            stable_count = 0

            if largest is not None and not largest.matched:
                if unknown_since is None:
                    unknown_since = now
                elif now - unknown_since > 4.0 and not unknown_logged:
                    recognition_service.log_recognition(
                        db,
                        result=RecognitionResult.UNKNOWN.value,
                        predicted_name="Unknown",
                        distance=1 - largest.similarity,
                        liveness_passed=liveness.passed,
                        ip=ip,
                    )
                    await websocket.send_json(
                        {
                            "type": "unknown",
                            "message": "未识别到已登记员工，请先录入人脸",
                        }
                    )
                    unknown_logged = True
            else:
                unknown_since = None
                unknown_logged = False

            if (
                liveness.required
                and not liveness.passed
                and "超时" in liveness.message
                and not liveness_failed
            ):
                recognition_service.log_recognition(
                    db,
                    result=RecognitionResult.SPOOF.value,
                    predicted_name=largest.employee_name if largest else None,
                    confidence=largest.confidence if largest else 0.0,
                    distance=(1 - largest.similarity) if largest else 0.0,
                    liveness_passed=False,
                    ip=ip,
                )
                await websocket.send_json(
                    {
                        "type": "liveness_failed",
                        "message": "活体检测未通过：未检测到眨眼，请重试",
                    }
                )
                liveness_failed = True
                tracker.reset()
                cooldown_until = now + 1.5

            await asyncio.sleep(0)
    finally:
        db.close()
