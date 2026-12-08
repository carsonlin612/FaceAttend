"""Legacy dlib / face_recognition engine (128-d, Euclidean distance).

Kept as a fallback for machines without the SFace ONNX models and to
reproduce the original coursework results.  The public threshold is a
maximum Euclidean distance, so a similarity of 1 - distance is compared
against 1 - threshold.
"""

from __future__ import annotations

import threading

import cv2
import face_recognition
import numpy as np

from app.services.face.base import BaseFaceEngine, DetectedFace


class DlibEngine(BaseFaceEngine):
    name = "dlib"

    def __init__(self, detection_model: str = "hog") -> None:
        self._detection_model = detection_model
        self._lock = threading.Lock()

    def detect_and_embed(self, image_bgr: np.ndarray) -> list[DetectedFace]:
        if image_bgr is None or image_bgr.size == 0:
            return []
        rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)

        # Downscale to keep the HOG detector fast on 1080p frames.
        h, w = rgb.shape[:2]
        scale = min(1.0, 640.0 / max(h, w))
        small = cv2.resize(rgb, (int(w * scale), int(h * scale))) if scale < 1.0 else rgb

        with self._lock:
            locations = face_recognition.face_locations(
                small, model=self._detection_model
            )
            encodings = face_recognition.face_encodings(small, locations)

        results: list[DetectedFace] = []
        for (top, right, bottom, left), encoding in zip(locations, encodings):
            results.append(
                DetectedFace(
                    x=int(left / scale),
                    y=int(top / scale),
                    width=int((right - left) / scale),
                    height=int((bottom - top) / scale),
                    score=1.0,
                    embedding=encoding.astype(np.float32),
                )
            )
        return results

    def similarity(self, a: np.ndarray, b: np.ndarray) -> float:
        distance = float(np.linalg.norm(a - b))
        return float(np.clip(1.0 - distance, 0.0, 1.0))

    def min_similarity(self, raw_threshold: float) -> float:
        return float(np.clip(1.0 - raw_threshold, 0.0, 1.0))

    def distance_from_similarity(self, similarity: float) -> float:
        return max(0.0, 1.0 - float(similarity))
