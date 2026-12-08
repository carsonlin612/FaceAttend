"""Lightweight blink-based liveness detection.

A printed photo / static phone screen cannot blink, so requiring one blink
during a check-in session blocks the simplest presentation attacks.  It is
deliberately described as *basic* liveness: a replayed video can still pass,
so a production system should add a depth camera or a trained PAD model.

The blink signal is the Eye Aspect Ratio (EAR) from dlib's 68 landmarks:

    EAR = (|p2 - p6| + |p3 - p5|) / (2 * |p1 - p4|)

Open eyes give ~0.25-0.35, a blink drops below ~0.18 for one or two frames.
Thresholds adapt to the user's baseline so glasses / small eyes still work.
"""

from __future__ import annotations

import time
from collections import deque
from dataclasses import dataclass

import cv2
import face_recognition
import numpy as np


@dataclass
class LivenessState:
    required: bool
    face_found: bool
    ear: float | None
    blinks: int
    passed: bool
    progress: float
    message: str


def eye_aspect_ratio(points: list[tuple[int, int]]) -> float:
    pts = np.asarray(points, dtype=np.float64)
    if pts.shape[0] != 6:
        return 0.0
    vertical = np.linalg.norm(pts[1] - pts[5]) + np.linalg.norm(pts[2] - pts[4])
    horizontal = np.linalg.norm(pts[0] - pts[3])
    if horizontal <= 1e-6:
        return 0.0
    return float(vertical / (2.0 * horizontal))


class LivenessTracker:
    """Per-session blink state machine."""

    def __init__(self, required: bool = True, max_seconds: float = 12.0) -> None:
        self.required = required
        self.max_seconds = max_seconds
        self.started_at = time.monotonic()
        self.last_face_at: float | None = None
        self.blinks = 0
        self.passed = not required
        self._closed = False
        self._closed_at = 0.0
        self._ear_history: deque[float] = deque(maxlen=30)

    def reset(self) -> None:
        self.started_at = time.monotonic()
        self.last_face_at = None
        self.blinks = 0
        self.passed = not self.required
        self._closed = False
        self._closed_at = 0.0
        self._ear_history.clear()

    def _landmarks_ear(
        self, image_bgr: np.ndarray, bbox: tuple[int, int, int, int]
    ) -> float | None:
        x, y, w, h = bbox
        rgb = cv2.cvtColor(image_bgr, cv2.COLOR_BGR2RGB)
        top, right, bottom, left = max(0, y), min(rgb.shape[1], x + w), min(rgb.shape[0], y + h), max(0, x)
        if right <= left or bottom <= top:
            return None
        try:
            marks = face_recognition.face_landmarks(rgb, [(top, right, bottom, left)])
        except Exception:
            return None
        if not marks:
            return None
        mark = marks[0]
        left_ear = eye_aspect_ratio(mark.get("left_eye", []))
        right_ear = eye_aspect_ratio(mark.get("right_eye", []))
        values = [v for v in (left_ear, right_ear) if v > 0]
        return float(np.mean(values)) if values else None

    def update(
        self, image_bgr: np.ndarray, bbox: tuple[int, int, int, int]
    ) -> LivenessState:
        now = time.monotonic()
        elapsed = now - self.started_at
        if self.passed:
            return LivenessState(True, True, None, self.blinks, True, 1.0, "活体检测通过")

        ear = self._landmarks_ear(image_bgr, bbox)
        if ear is None:
            if elapsed > self.max_seconds:
                return LivenessState(
                    self.required, False, None, self.blinks, False, 0.0,
                    "活体检测超时，请重新开始",
                )
            return LivenessState(
                self.required, False, None, self.blinks, False,
                min(0.9, elapsed / self.max_seconds), "未检测到人脸，请正对摄像头",
            )

        self.last_face_at = now
        self._ear_history.append(ear)
        baseline = (
            max(0.24, float(np.percentile(self._ear_history, 75)))
            if len(self._ear_history) >= 5
            else 0.28
        )
        close_threshold = baseline * 0.72
        open_threshold = baseline * 0.85

        if ear < close_threshold and not self._closed:
            self._closed = True
            self._closed_at = now
        elif self._closed and ear > open_threshold:
            # A real blink lasts 100-400 ms; ignore single-frame landmark noise.
            if 0.03 <= now - self._closed_at <= 1.2:
                self.blinks += 1
                if self.blinks >= 1:
                    self.passed = True
            self._closed = False

        if elapsed > self.max_seconds and not self.passed:
            return LivenessState(
                self.required, True, ear, self.blinks, False, 0.9,
                "活体检测超时，请点击重新检测",
            )

        if self.passed:
            return LivenessState(True, True, ear, self.blinks, True, 1.0, "活体检测通过")

        message = "请正对摄像头并眨一下眼" if not self._closed else "正在检测眨眼…"
        progress = min(0.9, max(0.05, elapsed / self.max_seconds))
        return LivenessState(
            self.required, True, ear, self.blinks, False, progress, message
        )
