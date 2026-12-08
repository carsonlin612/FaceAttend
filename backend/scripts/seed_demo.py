"""Seed a complete demo environment.

Usage (from the backend/ directory):
    python scripts/seed_demo.py --dataset "D:\\INT4203 AUG2026\\face_attendance\\dataset" --reset

What it does:
    * drops + recreates all tables (with --reset)
    * creates 5 departments, 9 employees, an admin and an employee account
    * enrolls every face image in the dataset (SFace embeddings + thumbnails)
    * generates 30 days of realistic attendance history + recognition logs

The script is safe to re-run: use --reset for a clean rebuild, or omit it
to only fill missing demo data.
"""

from __future__ import annotations

import argparse
import io
import random
import sys
from datetime import date, datetime, time, timedelta
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select  # noqa: E402
from starlette.datastructures import UploadFile  # noqa: E402

from app.core.constants import RecognitionResult  # noqa: E402
from app.core.security import hash_password  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.db.session import SessionLocal, engine, init_db  # noqa: E402
from app.models.attendance import AttendanceRecord  # noqa: E402
from app.models.employee import Department, Employee  # noqa: E402
from app.models.recognition import RecognitionLog  # noqa: E402
from app.models.user import User  # noqa: E402
from app.services import attendance_service, settings_service  # noqa: E402
from app.services import employee_service  # noqa: E402
from app.services.face import face_index  # noqa: E402

IMAGE_EXTS = (".jpg", ".jpeg", ".png")

DEPARTMENTS = [
    ("技术部", "TECH", "后端、前端、算法与测试"),
    ("产品部", "PRODUCT", "产品设计与用户研究"),
    ("人事部", "HR", "招聘、培训与员工关系"),
    ("市场部", "MKT", "品牌、内容与增长"),
    ("财务部", "FIN", "财务核算与预算管理"),
]

# dataset folder -> (display name, employee no, department, position)
PEOPLE = {
    "Carson": ("林钲深", "EMP001", "技术部", "后端开发工程师"),
    "Alejandro_Toledo": ("Alejandro Toledo", "EMP002", "产品部", "产品经理"),
    "Alvaro_Uribe": ("Alvaro Uribe", "EMP003", "技术部", "算法工程师"),
    "Amelie_Mauresmo": ("Amelie Mauresmo", "EMP004", "人事部", "招聘专员"),
    "Andre_Agassi": ("Andre Agassi", "EMP005", "市场部", "市场经理"),
    "Angelina_Jolie": ("Angelina Jolie", "EMP006", "产品部", "交互设计师"),
    "Ariel_Sharon": ("Ariel Sharon", "EMP007", "财务部", "财务分析师"),
    "Arnold_Schwarzenegger": ("Arnold Schwarzenegger", "EMP008", "技术部", "测试工程师"),
    "Atal_Bihari_Vajpayee": ("Atal Bihari Vajpayee", "EMP009", "市场部", "内容运营"),
}


def reset_database() -> None:
    Base.metadata.drop_all(bind=engine)
    init_db()
    faces_dir = Path(__file__).resolve().parents[2] / "data" / "faces"
    if faces_dir.exists():
        for file in faces_dir.rglob("*"):
            if file.is_file():
                file.unlink()


def create_departments(db) -> dict[str, Department]:
    result = {}
    for name, code, description in DEPARTMENTS:
        department = db.scalar(select(Department).where(Department.code == code))
        if department is None:
            department = Department(name=name, code=code, description=description)
            db.add(department)
            db.flush()
        result[name] = department
    db.commit()
    return result


def create_users(db, carson: Employee) -> None:
    if not db.scalar(select(User).where(User.username == "admin")):
        db.add(
            User(
                username="admin",
                password_hash=hash_password("Admin@123"),
                role="admin",
                is_active=True,
            )
        )
    if not db.scalar(select(User).where(User.username == "carson")):
        db.add(
            User(
                username="carson",
                password_hash=hash_password("Employee@123"),
                role="employee",
                employee_id=carson.id,
                is_active=True,
            )
        )
    db.commit()


def enroll_employee(db, employee: Employee, folder: Path) -> tuple[int, int]:
    files = sorted(
        p for p in folder.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS
    )
    uploads = []
    for path in files:
        uploads.append(
            UploadFile(file=io.BytesIO(path.read_bytes()), filename=path.name)
        )
    if not uploads:
        return 0, 0
    result = employee_service.enroll_faces(db, employee, uploads)
    return result.saved, result.face_count


def seed_attendance(db, employees: list[Employee]) -> int:
    rng = random.Random(20261108)
    today = date.today()
    created = 0
    start = today - timedelta(days=30)

    def make_record(employee: Employee, day: date, force_late: bool = False,
                    check_out: bool = True) -> None:
        if db.scalar(
            select(AttendanceRecord).where(
                AttendanceRecord.employee_id == employee.id,
                AttendanceRecord.work_date == day,
            )
        ):
            return
        start_dt = datetime.combine(day, time(8, 40))
        check_in = start_dt + timedelta(minutes=rng.randint(0, 50))
        if force_late:
            check_in = datetime.combine(day, time(9, 12 + rng.randint(0, 18)))
        record = AttendanceRecord(
            employee_id=employee.id,
            work_date=day,
            check_in_at=check_in,
            confidence=round(rng.uniform(62, 96), 2),
            liveness_passed=True,
            source="kiosk",
        )
        if check_out:
            out_base = datetime.combine(day, time(17, 45))
            record.check_out_at = out_base + timedelta(minutes=rng.randint(0, 75))
            if rng.random() < 0.10:
                record.check_out_at = datetime.combine(day, time(17, 20 + rng.randint(0, 25)))
        record.status = attendance_service.compute_status(
            db, record.check_in_at, record.check_out_at
        )
        db.add(record)

    # Historical weekdays (skip today - the live demo should have room).
    for offset in range(30, 0, -1):
        day = today - timedelta(days=offset)
        if day.weekday() >= 5:
            continue
        for employee in employees:
            if rng.random() < 0.07:
                continue  # absent
            make_record(employee, day, force_late=rng.random() < 0.18)
            created += 1

    # Today: fill five of the nine employees so the dashboard has data,
    # but leave 林钲深 free for the live kiosk demo.
    today_people = [e for e in employees if e.name != "林钲深"][:5]
    for index, employee in enumerate(today_people):
        make_record(employee, today, force_late=(index == 2))
        created += 1

    db.commit()
    return created


def seed_logs(db, employees: list[Employee]) -> int:
    rng = random.Random(7)
    created = 0
    now = datetime.now()
    for hour_offset in range(0, 72, 3):
        ts = now - timedelta(hours=hour_offset, minutes=rng.randint(0, 59))
        roll = rng.random()
        if roll < 0.72:
            employee = rng.choice(employees)
            db.add(
                RecognitionLog(
                    employee_id=employee.id,
                    predicted_name=employee.name,
                    confidence=round(rng.uniform(62, 96), 2),
                    distance=round(rng.uniform(0.05, 0.30), 4),
                    liveness_passed=True,
                    result=RecognitionResult.SUCCESS.value,
                    ip="127.0.0.1",
                    created_at=ts,
                )
            )
        elif roll < 0.88:
            db.add(
                RecognitionLog(
                    predicted_name="Unknown",
                    confidence=0.0,
                    distance=round(rng.uniform(0.45, 0.75), 4),
                    liveness_passed=False,
                    result=RecognitionResult.UNKNOWN.value,
                    ip="127.0.0.1",
                    created_at=ts,
                )
            )
        else:
            db.add(
                RecognitionLog(
                    predicted_name=None,
                    confidence=0.0,
                    distance=0.0,
                    liveness_passed=False,
                    result=RecognitionResult.SPOOF.value,
                    ip="127.0.0.1",
                    created_at=ts,
                )
            )
        created += 1
    db.commit()
    return created


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--dataset",
        default=r"D:\INT4203 AUG2026\face_attendance\dataset",
        help="Folder containing one sub-folder per person",
    )
    parser.add_argument("--reset", action="store_true", help="Drop and recreate all tables")
    args = parser.parse_args()

    dataset = Path(args.dataset)
    if not dataset.exists():
        raise SystemExit(f"Dataset folder not found: {dataset}")

    if args.reset:
        reset_database()
    else:
        init_db()

    with SessionLocal() as db:
        settings_service.ensure_defaults(db)
        departments = create_departments(db)
        employees: list[Employee] = []

        for folder_name, (display_name, employee_no, dept_name, position) in PEOPLE.items():
            folder = dataset / folder_name
            if not folder.exists():
                print(f"  skip {folder_name}: folder missing")
                continue
            employee = db.scalar(select(Employee).where(Employee.employee_no == employee_no))
            if employee is None:
                employee = Employee(
                    employee_no=employee_no,
                    name=display_name,
                    department_id=departments[dept_name].id,
                    position=position,
                    email=f"{employee_no.lower()}@faceattend.local",
                    phone=f"1380000{int(employee_no[-3:]):04d}",
                    hire_date=date(2025, 1, 6) + timedelta(days=30 * len(employees)),
                    status="active",
                )
                db.add(employee)
                db.commit()
                db.refresh(employee)
            employees.append(employee)

            saved, total = enroll_employee(db, employee, folder)
            print(f"  {display_name:<24} enrolled {saved:>2} new faces (total {total})")

        carson = next(e for e in employees if e.name == "林钲深")
        create_users(db, carson)
        records = seed_attendance(db, employees)
        logs = seed_logs(db, employees)
        face_index.reload(db)

        print("\n" + "=" * 62)
        print("Demo environment ready")
        print("=" * 62)
        print(f"Employees : {len(employees)}")
        print(f"Departments: {len(departments)}")
        print(f"Attendance : {records} records over the last 30 days")
        print(f"Logs       : {logs} recognition events")
        print(f"Face index : {len(face_index.entries)} embeddings ({face_index.engine_name})")
        print("\nLogin accounts")
        print("  admin  / Admin@123     (管理员)")
        print("  carson / Employee@123  (员工，绑定林钲深)")
        print("=" * 62)


if __name__ == "__main__":
    main()
