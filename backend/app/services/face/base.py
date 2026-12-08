"""Common face-engine interfaces."""

from __future__ import annotations

from abc import ABC, abstractmethod
from dataclasses import dataclass, field

import numpy as np


@dataclass
class DetectedFace:
    """One detected face with its embedding and normalized bounding box."""

    x: int
    y: int
    width: int
    height: int
    score: float
    embedding: np.ndarray | None = None
    landmarks: np.ndarray | None = None
    extra: dict = field(default_factory=dict)

    @property
    def area(self) -> int:
        return max(0, self.width) * max(0, self.height)


@dataclass
class GalleryEntry:
    face_id: int
    employee_id: int
    employee_name: str
    employee_no: str
    embedding: np.ndarray
    engine: str


@dataclass
class MatchResult:
    matched: bool
    employee_id: int | None
    employee_name: str | None
    employee_no: str | None
    similarity: float
    distance: float
    confidence: float


class BaseFaceEngine(ABC):
    """A detector + embedding model pair."""

    name: str

    @abstractmethod
    def detect_and_embed(self, image_bgr: np.ndarray) -> list[DetectedFace]:
        """Detect all faces and return their embeddings."""

    @abstractmethod
    def similarity(self, a: np.ndarray, b: np.ndarray) -> float:
        """Return a score in [0, 1] where higher means more similar."""

    def min_similarity(self, raw_threshold: float) -> float:
        """Convert the user-facing threshold into a minimum similarity."""
        return raw_threshold

    def distance_from_similarity(self, similarity: float) -> float:
        return max(0.0, 1.0 - float(similarity))
