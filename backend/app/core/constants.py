"""Shared enums / string constants."""

from enum import StrEnum


class Role(StrEnum):
    ADMIN = "admin"
    EMPLOYEE = "employee"


class EmployeeStatus(StrEnum):
    ACTIVE = "active"
    INACTIVE = "inactive"


class AttendanceStatus(StrEnum):
    PRESENT = "present"
    LATE = "late"
    EARLY_LEAVE = "early_leave"
    LATE_AND_EARLY_LEAVE = "late_and_early_leave"
    ABSENT = "absent"


class EventType(StrEnum):
    CHECK_IN = "check_in"
    CHECK_OUT = "check_out"
    AUTO = "auto"


class RecognitionResult(StrEnum):
    SUCCESS = "success"
    UNKNOWN = "unknown"
    DUPLICATE = "duplicate"
    SPOOF = "spoof"
    ERROR = "error"


class LivenessStatus(StrEnum):
    PENDING = "pending"
    PASSED = "passed"
    FAILED = "failed"


ATTENDANCE_STATUS_LABELS = {
    AttendanceStatus.PRESENT: "正常",
    AttendanceStatus.LATE: "迟到",
    AttendanceStatus.EARLY_LEAVE: "早退",
    AttendanceStatus.LATE_AND_EARLY_LEAVE: "迟到且早退",
    AttendanceStatus.ABSENT: "缺勤",
}
