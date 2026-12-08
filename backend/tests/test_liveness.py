"""Blink liveness: EAR geometry and the per-session state machine."""

from __future__ import annotations

import numpy as np

from app.services import liveness
from app.services.liveness import LivenessTracker, eye_aspect_ratio


class FakeClock:
    def __init__(self) -> None:
        self.now = 0.0

    def monotonic(self) -> float:
        return self.now


DUMMY_IMAGE = np.zeros((10, 10, 3), dtype=np.uint8)
DUMMY_BBOX = (0, 0, 10, 10)


def test_eye_aspect_ratio_open_and_closed():
    open_eye = [
        (0, 0), (10, 10), (20, 10), (40, 0), (20, -10), (10, -10)
    ]
    closed_eye = [
        (0, 0), (10, 0), (20, 0), (40, 0), (20, 0), (10, 0)
    ]
    assert eye_aspect_ratio(open_eye) == 0.5
    assert eye_aspect_ratio(closed_eye) == 0.0


def test_eye_aspect_ratio_invalid_input():
    assert eye_aspect_ratio([]) == 0.0
    assert eye_aspect_ratio([(0, 0)] * 5) == 0.0
    assert eye_aspect_ratio([(0, 0), (0, 0), (0, 0), (0, 0), (0, 0), (0, 0)]) == 0.0


def test_liveness_not_required_passes_immediately():
    tracker = LivenessTracker(required=False)
    state = tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    assert state.passed is True
    assert state.progress == 1.0
    assert state.message == "活体检测通过"


def test_blink_passes_after_five_baseline_frames(monkeypatch):
    clock = FakeClock()
    monkeypatch.setattr(liveness, "time", clock)
    tracker = LivenessTracker(required=True)
    values = iter([0.30] * 5 + [0.10, 0.30])
    monkeypatch.setattr(
        tracker, "_landmarks_ear", lambda image, bbox: next(values)
    )

    for i in range(5):
        clock.now = 0.1 * (i + 1)
        state = tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
        assert state.passed is False

    clock.now = 1.0
    state = tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    assert state.passed is False
    assert "眨眼" in state.message or "正对" in state.message

    clock.now = 1.15
    state = tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    assert state.passed is True
    assert state.blinks == 1
    assert state.message == "活体检测通过"


def test_too_fast_closure_is_not_a_blink(monkeypatch):
    clock = FakeClock()
    monkeypatch.setattr(liveness, "time", clock)
    tracker = LivenessTracker(required=True)
    values = iter([0.30] * 5 + [0.10, 0.30])
    monkeypatch.setattr(
        tracker, "_landmarks_ear", lambda image, bbox: next(values)
    )
    for i in range(5):
        clock.now = 0.1 * (i + 1)
        tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    clock.now = 2.0
    tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    clock.now = 2.01
    state = tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    assert state.passed is False
    assert state.blinks == 0


def test_too_long_closure_is_not_a_blink(monkeypatch):
    clock = FakeClock()
    monkeypatch.setattr(liveness, "time", clock)
    tracker = LivenessTracker(required=True)
    values = iter([0.30] * 5 + [0.10, 0.30])
    monkeypatch.setattr(
        tracker, "_landmarks_ear", lambda image, bbox: next(values)
    )
    for i in range(5):
        clock.now = 0.1 * (i + 1)
        tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    clock.now = 3.0
    tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    clock.now = 4.3
    state = tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    assert state.passed is False
    assert state.blinks == 0


def test_no_face_progress_and_timeout(monkeypatch):
    clock = FakeClock()
    monkeypatch.setattr(liveness, "time", clock)
    tracker = LivenessTracker(required=True, max_seconds=12.0)
    monkeypatch.setattr(tracker, "_landmarks_ear", lambda image, bbox: None)

    state = tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    assert state.face_found is False
    assert state.progress == 0.0
    assert "未检测到人脸" in state.message

    clock.now = 6.0
    state = tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    assert state.progress == 0.5

    clock.now = 13.0
    state = tracker.update(DUMMY_IMAGE, DUMMY_BBOX)
    assert state.passed is False
    assert "超时" in state.message
    assert state.progress == 0.0
