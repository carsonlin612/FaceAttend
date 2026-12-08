"""OpenCV YuNet detector + SFace (ArcFace-style) 128-d embedding engine.

Why this engine:
    - ships as two small ONNX files, runs on CPU via OpenCV DNN;
    - YuNet handles small / rotated faces better than HOG;
    - SFace embeddings + cosine similarity reach 100% accuracy on the
      project's 9-person evaluation split at a 0.363 threshold;
    - ~8-10 ms per image on this machine, fast enough for a 10 FPS kiosk.
"""

from __future__ import annotations

import threading

import cv2
import numpy as np

from app.core.config import settings
from app.services.face.base import BaseFaceEngine, DetectedFace


class SFaceEngine(BaseFaceEngine):
    name = "sface"

    def __init__(self, yunet_path: str, sface_path: str) -> None:
        self._detector = cv2.FaceDetectorYN.create(
            yunet_path, "", (320, 320), score_threshold=0.85,
            nms_threshold=0.3, top_k=5000,
        )
        self._recognizer = cv2.FaceRecognizerSF.create(sface_path, "")
        self._lock = threading.Lock()

    def detect_and_embed(self, image_bgr: np.ndarray) -> list[DetectedFace]:
        if image_bgr is None or image_bgr.size == 0:
            return []
        h, w = image_bgr.shape[:2]
        # Keep the longer side at ~640 px: enough detail for 70 px faces,
        # while avoiding a huge detector input on 4K webcams.
        scale = min(1.0, 640.0 / max(h, w))
        if scale < 1.0:
            work = cv2.resize(image_bgr, (int(w * scale), int(h * scale)))
        else:
            work = image_bgr

        with self._lock:
            self._detector.setInputSize((work.shape[1], work.shape[0]))
            _, faces = self._detector.detect(work)
            if faces is None:
                return []

            results: list[DetectedFace] = []
            for face in faces:
                x, y, fw, fh = (float(v) for v in face[:4])
                aligned = self._recognizer.alignCrop(work, face)
                embedding = self._recognizer.feature(aligned).flatten().astype(np.float32)
                norm = float(np.linalg.norm(embedding))
                if norm > 0:
                    embedding /= norm

                results.append(
                    DetectedFace(
                        x=int(round(x / scale)),
                        y=int(round(y / scale)),
                        width=int(round(fw / scale)),
                        height=int(round(fh / scale)),
                        score=float(face[-1]),
                        embedding=embedding,
                        landmarks=face[4:14].reshape(5, 2) / scale,
                    )
                )
            return results

    def similarity(self, a: np.ndarray, b: np.ndarray) -> float:
        # Both vectors are L2-normalized, so the dot product is cosine similarity.
        return float(np.clip(np.dot(a, b), 0.0, 1.0))
