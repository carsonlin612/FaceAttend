"""In-memory face gallery nearest-neighbour matching."""

from __future__ import annotations

import numpy as np

from app.services.face.base import GalleryEntry
from app.services.face.index import FaceIndex


class DotEngine:
    name = "fake"

    def similarity(self, a: np.ndarray, b: np.ndarray) -> float:
        return float(np.dot(a, b))

    def distance_from_similarity(self, similarity: float) -> float:
        return max(0.0, 1.0 - similarity)


def _index(entries: list[GalleryEntry]) -> FaceIndex:
    index = FaceIndex.__new__(FaceIndex)
    index._entries = entries
    index._engine = DotEngine()
    index._loaded = True
    return index


def _entry(employee_id: int, name: str, vector: list[float], engine: str = "sface"):
    return GalleryEntry(
        face_id=employee_id,
        employee_id=employee_id,
        employee_name=name,
        employee_no=f"E{employee_id:03d}",
        embedding=np.asarray(vector, dtype=np.float32),
        engine=engine,
    )


def test_returns_nearest_employee_above_threshold():
    index = _index(
        [
            _entry(1, "一号", [1.0, 0.0]),
            _entry(2, "二号", [0.8, 0.6]),
        ]
    )
    result = index.search(np.asarray([1.0, 0.0], dtype=np.float32), "sface", 0.5)
    assert result.matched is True
    assert result.employee_id == 1
    assert result.employee_name == "一号"
    assert result.employee_no == "E001"
    assert result.similarity == 1.0
    assert result.confidence == 100.0
    assert result.distance == 0.0


def test_below_threshold_returns_no_match():
    index = _index([_entry(1, "一号", [1.0, 0.0])])
    result = index.search(np.asarray([0.0, 1.0], dtype=np.float32), "sface", 0.9)
    assert result.matched is False
    assert result.employee_id is None
    assert result.employee_name is None
    assert result.similarity == 0.0
    assert result.confidence == 0.0
    assert result.distance == 1.0


def test_threshold_is_inclusive():
    index = _index([_entry(1, "一号", [0.8, 0.6])])
    result = index.search(np.asarray([1.0, 0.0], dtype=np.float32), "sface", 0.8)
    assert result.matched is True
    assert result.employee_id == 1
    assert result.confidence == 80.0


def test_entries_from_other_engines_are_ignored():
    index = _index([_entry(1, "一号", [1.0, 0.0], engine="dlib")])
    result = index.search(np.asarray([1.0, 0.0], dtype=np.float32), "sface", 0.3)
    assert result.matched is False
    assert result.employee_id is None
    assert result.similarity == 0.0
    assert result.distance == 1.0


def test_empty_gallery_returns_no_match():
    index = _index([])
    result = index.search(np.asarray([1.0, 0.0], dtype=np.float32), "sface", 0.3)
    assert result.matched is False
    assert result.similarity == 0.0
    assert result.confidence == 0.0
