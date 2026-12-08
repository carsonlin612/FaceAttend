"""ORM models - imported here so Base.metadata sees all tables."""

from app.models.attendance import AttendanceRecord
from app.models.employee import Department, Employee
from app.models.face import FaceEmbedding
from app.models.recognition import RecognitionLog
from app.models.setting import Setting
from app.models.user import User

__all__ = [
    "AttendanceRecord",
    "Department",
    "Employee",
    "FaceEmbedding",
    "RecognitionLog",
    "Setting",
    "User",
]
