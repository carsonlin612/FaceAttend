"""Audit log of recognition attempts (success / unknown / spoof / duplicate)."""

from sqlalchemy import Boolean, Float, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.db.base import Base, TimestampMixin


class RecognitionLog(Base, TimestampMixin):
    __tablename__ = "recognition_logs"

    id: Mapped[int] = mapped_column(primary_key=True, autoincrement=True)
    employee_id: Mapped[int | None] = mapped_column(
        ForeignKey("employees.id", ondelete="SET NULL"), nullable=True, index=True
    )
    predicted_name: Mapped[str | None] = mapped_column(String(64), nullable=True)
    confidence: Mapped[float] = mapped_column(Float, default=0.0)
    distance: Mapped[float] = mapped_column(Float, default=0.0)
    liveness_passed: Mapped[bool] = mapped_column(Boolean, default=False)
    result: Mapped[str] = mapped_column(String(16), index=True)
    ip: Mapped[str | None] = mapped_column(String(64), nullable=True)

    employee = relationship("Employee")
