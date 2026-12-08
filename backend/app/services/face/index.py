"""In-memory face gallery with hot reload after enrollment changes."""

from __future__ import annotations

import json
import threading

import numpy as np
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.employee import Employee
from app.models.face import FaceEmbedding
from app.services.face.base import GalleryEntry, MatchResult
from app.services.face.dlib_engine import DlibEngine
from app.services.face.sface_engine import SFaceEngine
from app.core.config import settings


class FaceIndex:
    """Loads every active employee's embeddings and answers nearest-neighbour queries."""

    def __init__(self) -> None:
        self._lock = threading.RLock()
        self._entries: list[GalleryEntry] = []
        self._loaded = False
        self._engine = self._build_engine()

    def _build_engine(self):
        if settings.face_engine.lower() == "sface":
            try:
                return SFaceEngine(settings.yunet_model, settings.sface_model)
            except Exception as exc:  # model missing / OpenCV build without DNN
                print(f"[FaceEngine] SFace unavailable ({exc}); falling back to dlib")
        return DlibEngine()

    @property
    def engine(self):
        return self._engine

    @property
    def engine_name(self) -> str:
        return getattr(self._engine, "name", "dlib")

    @property
    def entries(self) -> list[GalleryEntry]:
        return self._entries

    def reload(self, db: Session) -> int:
        """Rebuild the gallery from the database. Returns the entry count."""
        rows = db.execute(
            select(FaceEmbedding, Employee)
            .join(Employee, FaceEmbedding.employee_id == Employee.id)
            .where(Employee.status == "active")
        ).all()
        entries: list[GalleryEntry] = []
        for face, employee in rows:
            try:
                vector = np.asarray(json.loads(face.embedding), dtype=np.float32)
            except (TypeError, ValueError, json.JSONDecodeError):
                continue
            if vector.size == 0:
                continue
            entries.append(
                GalleryEntry(
                    face_id=face.id,
                    employee_id=employee.id,
                    employee_name=employee.name,
                    employee_no=employee.employee_no,
                    embedding=vector,
                    engine=face.engine or "sface",
                )
            )
        with self._lock:
            self._entries = entries
            self._loaded = True
        return len(entries)

    def ensure_loaded(self, db: Session) -> None:
        if not self._loaded:
            self.reload(db)

    def search(
        self, embedding: np.ndarray, engine_name: str, min_similarity: float
    ) -> MatchResult:
        """Return the closest enrolled employee above the similarity floor."""
        best_similarity = -1.0
        best_entry: GalleryEntry | None = None

        for entry in self._entries:
            if entry.engine != engine_name:
                continue
            score = self._engine.similarity(embedding, entry.embedding)
            if score > best_similarity:
                best_similarity = score
                best_entry = entry

        if best_entry is None:
            return MatchResult(False, None, None, None, 0.0, 1.0, 0.0)

        matched = best_similarity >= min_similarity
        distance = self._engine.distance_from_similarity(best_similarity)
        return MatchResult(
            matched=matched,
            employee_id=best_entry.employee_id if matched else None,
            employee_name=best_entry.employee_name if matched else None,
            employee_no=best_entry.employee_no if matched else None,
            similarity=round(float(best_similarity), 6),
            distance=round(float(distance), 6),
            confidence=round(float(max(0.0, best_similarity) * 100.0), 2) if matched else 0.0,
        )


face_index = FaceIndex()
