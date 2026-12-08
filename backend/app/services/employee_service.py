"""Employee CRUD and face enrollment."""

from __future__ import annotations

import base64
import json
import uuid
from pathlib import Path

import cv2
import numpy as np
from fastapi import HTTPException, UploadFile
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.employee import Department, Employee
from app.models.face import FaceEmbedding
from app.schemas.employee import (
    DepartmentOut,
    EmployeeOut,
    EnrollFileResult,
    EnrollResult,
    FaceOut,
)
from app.services import settings_service
from app.services.face import face_index


def department_out(db: Session, department: Department) -> DepartmentOut:
    count = (
        db.scalar(
            select(func.count())
            .select_from(Employee)
            .where(Employee.department_id == department.id, Employee.status == "active")
        )
        or 0
    )
    return DepartmentOut(
        id=department.id,
        name=department.name,
        code=department.code,
        description=department.description,
        employee_count=int(count),
        created_at=department.created_at,
    )


def employee_out(db: Session, employee: Employee, include_avatar: bool = True) -> EmployeeOut:
    faces = sorted(employee.faces, key=lambda f: f.id)
    avatar = None
    if include_avatar and faces:
        avatar = thumbnail_base64(faces[0].thumbnail_path)
    return EmployeeOut(
        id=employee.id,
        employee_no=employee.employee_no,
        name=employee.name,
        department_id=employee.department_id,
        department_name=employee.department.name if employee.department else None,
        position=employee.position,
        email=employee.email,
        phone=employee.phone,
        hire_date=employee.hire_date,
        status=employee.status,
        face_count=len(faces),
        avatar_base64=avatar,
        created_at=employee.created_at,
    )


def thumbnail_base64(path: str | None) -> str | None:
    if not path:
        return None
    file_path = Path(path)
    if not file_path.exists():
        return None
    try:
        data = file_path.read_bytes()
        return "data:image/jpeg;base64," + base64.b64encode(data).decode("ascii")
    except OSError:
        return None


def face_out(face: FaceEmbedding) -> FaceOut:
    return FaceOut(
        id=face.id,
        quality=face.quality,
        image_base64=thumbnail_base64(face.thumbnail_path),
        created_at=face.created_at,
    )


def _save_thumbnail(image_bgr: np.ndarray, face, employee_id: int) -> str:
    x, y, w, h = face.x, face.y, face.width, face.height
    pad = int(0.18 * max(w, h))
    x0, y0 = max(0, x - pad), max(0, y - pad)
    x1 = min(image_bgr.shape[1], x + w + pad)
    y1 = min(image_bgr.shape[0], y + h + pad)
    crop = image_bgr[y0:y1, x0:x1]
    crop = cv2.resize(crop, (160, 160), interpolation=cv2.INTER_AREA)
    out_dir = Path(settings.faces_dir) / str(employee_id)
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / f"{uuid.uuid4().hex}.jpg"
    cv2.imwrite(str(path), crop, [int(cv2.IMWRITE_JPEG_QUALITY), 88])
    return str(path)


def _is_duplicate(db: Session, employee_id: int, embedding: np.ndarray, engine: str) -> bool:
    existing = db.scalars(
        select(FaceEmbedding).where(
            FaceEmbedding.employee_id == employee_id, FaceEmbedding.engine == engine
        )
    ).all()
    for row in existing:
        try:
            other = np.asarray(json.loads(row.embedding), dtype=np.float32)
        except (ValueError, json.JSONDecodeError):
            continue
        if engine == "dlib":
            if float(np.linalg.norm(other - embedding)) < 0.10:
                return True
        elif float(np.dot(other, embedding)) > 0.99:
            return True
    return False


def _decode_upload(data: bytes) -> np.ndarray | None:
    if not data:
        return None
    arr = np.frombuffer(data, dtype=np.uint8)
    return cv2.imdecode(arr, cv2.IMREAD_COLOR)


def enroll_faces(
    db: Session, employee: Employee, files: list[UploadFile]
) -> EnrollResult:
    engine = face_index.engine
    engine_name = face_index.engine_name
    min_pixels = settings.min_face_pixels
    results: list[EnrollFileResult] = []

    for upload in files:
        filename = upload.filename or "unnamed"
        data = upload.file.read()
        if len(data) > settings.max_upload_mb * 1024 * 1024:
            results.append(
                EnrollFileResult(
                    filename=filename, success=False,
                    message=f"文件超过 {settings.max_upload_mb}MB 限制",
                )
            )
            continue
        image = _decode_upload(data)
        if image is None:
            results.append(
                EnrollFileResult(filename=filename, success=False, message="无法解码图片")
            )
            continue

        faces = engine.detect_and_embed(image)
        if not faces:
            results.append(
                EnrollFileResult(filename=filename, success=False, message="未检测到人脸")
            )
            continue
        face = max(faces, key=lambda f: f.area)
        if face.width < min_pixels or face.height < min_pixels:
            results.append(
                EnrollFileResult(
                    filename=filename, success=False,
                    message=f"人脸过小（{face.width}×{face.height}px），请靠近摄像头",
                )
            )
            continue

        gray = cv2.cvtColor(image, cv2.COLOR_BGR2GRAY)
        blur = float(cv2.Laplacian(gray, cv2.CV_64F).var())
        if blur < settings.min_blur_variance:
            results.append(
                EnrollFileResult(
                    filename=filename, success=False,
                    message="图片模糊，请保持对焦清晰",
                )
            )
            continue

        embedding = face.embedding
        if embedding is None:
            results.append(
                EnrollFileResult(filename=filename, success=False, message="特征提取失败")
            )
            continue
        if _is_duplicate(db, employee.id, embedding, engine_name):
            results.append(
                EnrollFileResult(
                    filename=filename, success=True, duplicate=True,
                    message="与已有照片高度相似，已跳过", quality=round(face.score, 4),
                )
            )
            continue

        thumbnail_path = _save_thumbnail(image, face, employee.id)
        quality = min(1.0, (face.width / 160.0)) * float(face.score)
        db.add(
            FaceEmbedding(
                employee_id=employee.id,
                engine=engine_name,
                embedding=json.dumps([round(float(v), 8) for v in embedding.tolist()]),
                thumbnail_path=thumbnail_path,
                quality=round(quality, 4),
            )
        )
        db.commit()
        results.append(
            EnrollFileResult(
                filename=filename, success=True,
                message="录入成功", quality=round(face.score, 4),
            )
        )

    face_index.reload(db)
    saved = sum(1 for r in results if r.success and not r.duplicate)
    failed = sum(1 for r in results if not r.success)
    count = db.scalar(
        select(func.count()).select_from(FaceEmbedding).where(FaceEmbedding.employee_id == employee.id)
    ) or 0
    return EnrollResult(
        employee_id=employee.id,
        saved=saved,
        failed=failed,
        face_count=int(count),
        results=results,
    )


def delete_face(db: Session, employee: Employee, face: FaceEmbedding) -> None:
    if face.employee_id != employee.id:
        raise HTTPException(status_code=400, detail="人脸照片不属于该员工")
    if face.thumbnail_path:
        try:
            Path(face.thumbnail_path).unlink(missing_ok=True)
        except OSError:
            pass
    db.delete(face)
    db.commit()
    face_index.reload(db)


def validate_enrollment_count(db: Session, employee: Employee) -> int:
    minimum = settings_service.get_int(db, "min_enrollment_images")
    return minimum
