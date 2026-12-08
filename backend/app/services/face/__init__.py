"""Face detection / embedding engines and the in-memory gallery index."""

from app.services.face.base import BaseFaceEngine, DetectedFace, GalleryEntry, MatchResult
from app.services.face.index import FaceIndex, face_index
from app.services.face.sface_engine import SFaceEngine
from app.services.face.dlib_engine import DlibEngine

__all__ = [
    "BaseFaceEngine",
    "DetectedFace",
    "GalleryEntry",
    "MatchResult",
    "FaceIndex",
    "face_index",
    "SFaceEngine",
    "DlibEngine",
]
