"""Stored face embeddings.

Only the 128-d embedding and a small cropped thumbnail are persisted -
the original enrollment photo is never written to disk.
"""

from sqlalchemy import Float, ForeignKey, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin


class FaceEmbedding(Base, TimestampMixin):
    __tablename__ = "face_embeddings"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    employee_id: Mapped[int] = mapped_column(
        ForeignKey("employees.id", ondelete="CASCADE"), index=True
    )
    engine: Mapped[str] = mapped_column(String(16), default="sface")
    embedding: Mapped[str] = mapped_column(Text)  # JSON array of floats
    thumbnail_path: Mapped[str | None] = mapped_column(String(255), nullable=True)
    quality: Mapped[float] = mapped_column(Float, default=0.0)

    employee = relationship("Employee", back_populates="faces")
