# FaceAttend · Smart Face Attendance System

[简体中文](README.md) | **English**

A runnable, demo-ready full-stack face attendance system built with **FastAPI, React, OpenCV SFace, WebSocket streaming, and blink-based liveness detection**. It covers employee and department management, face enrollment, real-time check-in, attendance rules, dashboards, Excel/CSV export, recognition auditing, and model evaluation.

> Refactored from the course project `face_attendance` into a production-style application with a layered backend, RBAC, real-time communication, tests, model evaluation, and an admin console.
>
> The UI supports **Chinese / English** with a one-click switch, and the preference is saved in the browser.

![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.162-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-SFace-5C3EE8?logo=opencv&logoColor=white)
![Tests](https://img.shields.io/badge/tests-63%20passed-10B981)

---

## Table of Contents

- [Features](#features)
- [Screenshots](#screenshots)
- [Architecture](#architecture)
- [Tech Stack](#tech-stack)
- [Core Design](#core-design)
- [Quick Start](#quick-start)
- [Demo Accounts & Data](#demo-accounts--data)
- [Running Tests](#running-tests)
- [Model Evaluation](#model-evaluation)
- [API Overview](#api-overview)
- [Project Structure](#project-structure)
- [Known Limitations & Roadmap](#known-limitations--roadmap)
- [Notes](#notes)

---

## Features

### Admin console

| Module | Capabilities |
| --- | --- |
| Dashboard | Today's attendance rate, late arrivals, missing check-ins, failed recognitions, 7/30-day trends, department distribution, recent records |
| Attendance records | Multi-condition search (date / employee / department / status / keyword), pagination, manual entries, edit, delete, Excel/CSV export |
| Employee management | Employee CRUD, search, department filter, deactivation (history retained), face photo enrollment / deletion / preview |
| Face check-in | Live camera recognition, blink liveness, check-in / check-out modes, photo-upload demo, bounding boxes and confidence overlay |
| Recognition logs | Audit trail for success / unknown / duplicate / liveness failure, confidence, feature distance, source IP |
| Model evaluation | SFace vs dlib accuracy, F1, AUC, latency, ROC, confusion matrix, threshold tuning, robustness results |
| System settings | Work hours, late / early-leave grace, duplicate window, match threshold, liveness toggle, minimum enrollment images |

### Employee self-service

- View recent attendance (check-in / check-out times, status, source)
- View personal profile and face enrollment status
- RBAC: employees can only read their own attendance and cannot access admin endpoints

### Recognition and attendance rules

- **SFace (YuNet + SFace)**: CPU real-time inference with cosine similarity matching; **dlib / face_recognition** as a baseline and fallback engine
- **Blink liveness**: dlib 68 landmarks + Eye Aspect Ratio (EAR), adaptive baseline, one valid blink required
- **Stability gate**: attendance is written only after 3 consecutive frames match the same employee and liveness passes, reducing false positives
- **Duplicate suppression**: repeated scans within the configured window return `duplicate` without creating a new record
- **Auto check-in / check-out**: `auto` mode checks in on the first recognition of the day and allows check-out starting 1 hour before work end
- **Status rules**: normal / late / early leave / late and early leave, with boundaries driven by settings
- **Audit trail**: every success, unknown face, duplicate, and liveness failure is logged

---

## Screenshots

| Dashboard | Smart kiosk (live recognition) |
| --- | --- |
| ![Dashboard](docs/screenshots/02-dashboard.png) | ![Live kiosk](docs/screenshots/06b-kiosk-live.png) |

| Employee management / face enrollment | Attendance records |
| --- | --- |
| ![Employee detail](docs/screenshots/05-employee-detail.png) | ![Attendance records](docs/screenshots/03-attendance.png) |

| Recognition audit logs | Model evaluation |
| --- | --- |
| ![Recognition logs](docs/screenshots/08-logs.png) | ![Model evaluation](docs/screenshots/09-evaluation.png) |

> More screenshots in [`docs/screenshots`](docs/screenshots). Demo faces come from the public LFW research dataset and the author's own photos, and are used for local demos only.

---

## Architecture

```mermaid
flowchart LR
    subgraph Browser["Browser"]
        UI["React 18 + TypeScript<br/>Ant Design + ECharts"]
        CAM["getUserMedia<br/>camera stream"]
    end

    subgraph API["FastAPI app"]
        AUTH["JWT auth / RBAC"]
        EMP["Employees · Departments · Face enrollment"]
        ATT["Attendance rules / stats / export"]
        WS["WebSocket check-in gateway"]
        REC["Recognition service"]
        LIVE["Blink liveness"]
        IDX["In-memory face index"]
        EVAL["Evaluation API"]
    end

    subgraph Infra["Storage and models"]
        DB[("SQLite / MySQL")]
        FS["Face thumbnails"]
        ONNX["YuNet + SFace ONNX"]
        DLIB["dlib 68 landmarks / ResNet"]
    end

    UI -->|"REST /api/v1"| AUTH
    UI --> EMP
    UI --> ATT
    UI --> EVAL
    CAM -->|"WebSocket JPEG frames"| WS
    WS --> REC
    WS --> LIVE
    REC --> IDX
    IDX --> ONNX
    LIVE --> DLIB
    AUTH --> DB
    EMP --> DB
    ATT --> DB
    EMP --> FS
    REC --> DB
```

### Real-time check-in data flow

1. Every ~150 ms the frontend grabs a JPEG frame from `<video>` and sends it over WebSocket to `/api/v1/ws/kiosk?token=...`.
2. The server detects the largest face with YuNet, extracts a 128-d L2-normalized embedding with SFace, and runs a cosine nearest-neighbor search against the in-memory gallery.
3. In parallel, dlib 68 landmarks compute EAR; a state machine requires one closed-to-open blink lasting 30 ms–1.2 s.
4. Three consecutive frames matching the same employee with liveness passed → the attendance service checks in or out; a 2.5 s cooldown follows.
5. A stranger persisting for 4 s, a liveness timeout, and duplicate scans are written to the audit log and pushed to the UI.

---

## Tech Stack

| Layer | Choice |
| --- | --- |
| Backend framework | FastAPI 0.162, Starlette, Uvicorn |
| Data layer | SQLAlchemy 2.1, SQLite (default) / MySQL / PostgreSQL |
| Authentication | PyJWT, pwdlib + Argon2, HTTP Bearer, RBAC |
| Face recognition | OpenCV `FaceDetectorYN` (YuNet) + `FaceRecognizerSF` (SFace) |
| Liveness detection | dlib 68 landmarks + `face_recognition` + EAR |
| Export | openpyxl (styled XLSX), UTF-8 BOM CSV |
| Frontend | React 18, TypeScript 5.7, Vite 6, Ant Design 5, ECharts, axios, dayjs |
| Testing | pytest, httpx, FastAPI TestClient |
| Evaluation | scikit-learn, matplotlib, pandas |

---

## Core Design

### 1. Why SFace instead of dlib alone

The original course project used dlib HOG + ResNet 128-d, at roughly 200 ms per frame on CPU; HOG detected only 82% of small and profile faces. This project switches to OpenCV's YuNet + SFace:

- YuNet is more stable at 640 px input, and SFace runs at about **6.5 ms** per 250 px face on the evaluation set;
- SFace outputs L2-normalized embeddings, making the cosine similarity threshold `0.363` easy to interpret;
- Both ONNX models ship with the project, so recognition works without compiling dlib;
- dlib is kept as a **baseline engine** and as the landmark source for liveness, so the evaluation page can reproduce the difference.

> Evaluation results are closed-set numbers on a 9-person, 170-image LFW subset and do not represent open-world production accuracy.

### 2. Blink liveness

```
EAR = (|p2 − p6| + |p3 − p5|) / (2 × |p1 − p4|)
```

- Open eyes are around 0.25–0.35; closed eyes are usually below 0.18;
- The 75th percentile of the last 30 frames is used as the personal baseline: the closed threshold is `baseline × 0.72` and the open threshold is `baseline × 0.85`;
- Only blinks lasting 30 ms–1.2 s are accepted, filtering single-frame landmark jitter;
- If no blink completes within 12 s, a `spoof` log is written and the user is prompted to retry.

This is **basic liveness**. It blocks printed photos and static phone screens but not pre-recorded video. Production deployments should add a depth camera or a trained PAD model.

### 3. Frame stability and duplicate suppression

- The WebSocket side requires 3 consecutive frames to match the same `employee_id`, reducing single-frame false positives;
- The business layer enforces a unique `employee_id + work_date` constraint: one record per employee per day;
- Repeated check-ins / check-outs within the duplicate window return `duplicate`; outside the window the earliest check-in time is kept while a higher match confidence can update it;
- After a successful check-in, liveness state is cleared and a 2.5 s cooldown prevents repeated database writes.

### 4. Permissions and data isolation

- All admin endpoints depend on `require_admin`; employee accounts receive 403;
- When an employee queries attendance, the backend forces `employee_id` to the employee bound to the current account, so frontend parameters cannot bypass the scope;
- Passwords are hashed with Argon2; JWTs contain `sub/username/role/exp` and expire after 8 hours by default;
- More than 6 failed logins within 5 minutes return 429;
- Faces are stored only as 160×160 thumbnails and embeddings; original enrollment photos are not retained.

### 5. Configurable attendance rules

The `settings` table stores runtime parameters, and changes take effect for subsequent check-ins immediately:

| Parameter | Default | Purpose |
| --- | --- | --- |
| `work_start` / `work_end` | 09:00 / 18:00 | Working hours |
| `late_grace_minutes` | 5 | Late-arrival grace period |
| `early_leave_grace_minutes` | 5 | Early-leave grace period |
| `duplicate_interval_minutes` | 5 | Duplicate check-in suppression window |
| `match_threshold_sface` | 0.363 | SFace match threshold |
| `match_threshold_dlib` | 0.50 | dlib distance threshold |
| `liveness_required` | true | Whether blinking is mandatory |
| `min_enrollment_images` | 5 | Recommended enrollment count hint |

---

## Quick Start

### Requirements

- Python 3.11+ (this project was verified with Python 3.14 and conda)
- Node.js 18+, npm 9+
- Windows / macOS / Linux; a camera is optional (the photo-upload demo works without one)

### 1. Start the backend

```powershell
cd D:\Projects\FaceAttend\backend

# Recommended: use a virtualenv or conda environment
python -m venv .venv
.\.venv\Scripts\Activate.ps1

pip install -r requirements-dev.txt

# Copy the config on first run
Copy-Item .env.example .env

python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

After startup:

- API docs: <http://127.0.0.1:8000/docs>
- Health check: <http://127.0.0.1:8000/health>
- Evaluation static assets: <http://127.0.0.1:8000/static/evaluation/metrics.json>

> `dlib` / `face-recognition` on Windows requires CMake and Visual Studio Build Tools. If installation fails, install a matching prebuilt wheel first, then the dependencies. SFace itself only needs `opencv-python` and `numpy`.

### 2. Start the frontend

```powershell
cd D:\Projects\FaceAttend\frontend
npm install
npm run dev
```

Open <http://127.0.0.1:5173>. Vite proxies `/api` (including WebSocket) and `/static` to `127.0.0.1:8000`.

### 3. Production build

```powershell
cd D:\Projects\FaceAttend\frontend
npm run build
```

The output is in `frontend/dist`. Serve it with Nginx/Caddy and reverse-proxy `/api` and `/static` to FastAPI; preserve the `Upgrade` and `Connection` headers for WebSocket.

---

## Demo Accounts & Data

| Role | Username | Password | Notes |
| --- | --- | --- | --- |
| Admin | `admin` | `Admin@123` | Full admin access |
| Employee | `carson` | `Employee@123` | Bound to "Lin Zhengshen"; self-service only |

A local workspace can contain a ready-to-demo database (`data/faceattend.db`) and face thumbnails (`data/faces`) with 9 employees, 163 face embeddings, and about 30 days of attendance and recognition logs. Note that `data/` is git-ignored, so a fresh clone from GitHub does not include it; rebuild the demo data with the command below.

To rebuild the demo data from scratch:

```powershell
cd D:\Projects\FaceAttend\backend
python scripts\seed_demo.py --dataset "D:\INT4203 AUG2026\face_attendance\dataset" --reset
```

`--reset` deletes and recreates all tables and clears `data/faces`; use it with care. The dataset directory format is one subfolder per person; the default path can be changed in the script.

---

## Running Tests

```powershell
cd D:\Projects\FaceAttend\backend
python -m pytest -q
```

Current result: **63 passed**. Tests use temporary SQLite databases and temporary face directories, so demo data is not touched. Coverage:

| Test file | Coverage |
| --- | --- |
| `test_auth_api.py` | Health check, login success / failure, JWT, `/auth/me`, RBAC, password change |
| `test_employees_api.py` | Department CRUD, delete protection, employee CRUD, search, pagination, deactivation, authorization |
| `test_attendance_api.py` | Manual entries, duplicate blocking, queries, updates, deletes, CSV/XLSX export, employee data isolation |
| `test_attendance_rules.py` | Late / early-leave boundaries, duplicate window, check-in / check-out, auto mode, deactivated employees |
| `test_liveness.py` | EAR geometry, adaptive baseline, valid / too-short / too-long blinks, no-face timeout |
| `test_face_matching.py` | Nearest neighbor, threshold boundaries, engine isolation, empty gallery |
| `test_settings_api.py` | Defaults, updates, time validation, permissions |
| `test_dashboard_api.py` | Summary fields, trend windows, parameter validation, permissions |

---

## Model Evaluation

Re-run the offline evaluation:

```powershell
cd D:\Projects\FaceAttend\backend
python scripts\evaluate_engines.py --dataset "D:\INT4203 AUG2026\face_attendance\dataset"
```

The script splits the gallery and probes 70/30 (random seed 42) and writes metrics and charts to `backend/app/static/evaluation/`; the frontend Model Evaluation page reads them directly.

Results for this run (9 people / 170 images / 119 gallery / 51 probes):

| Engine | Accuracy | Precision | Recall | F1 | ROC-AUC | Detection rate | Avg. latency |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| OpenCV SFace | 100% | 1.000 | 1.000 | 1.000 | 0.99996 | 100% | **6.49 ms** |
| dlib ResNet | 100% | 1.000 | 1.000 | 1.000 | 0.99786 | 82.35% | 222.11 ms |

In robustness tests, SFace keeps 96%–100% accuracy under normal, darkened, brightened, and ±15° pose conditions; at ±30° pose the detection rate drops to 92.16%. These numbers only validate the design choices of this project and should not be extrapolated to production metrics.

---

## API Overview

The full contract is defined by `/docs`; common endpoints are listed below:

| Method | Path | Permission | Description |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/login` | Public | Login, returns a JWT |
| GET | `/api/v1/auth/me` | Authenticated | Current user |
| POST | `/api/v1/auth/change-password` | Authenticated | Change password |
| GET/POST | `/api/v1/departments` | Authenticated / Admin | List / create departments |
| PUT/DELETE | `/api/v1/departments/{id}` | Admin | Update / delete department |
| GET/POST | `/api/v1/employees` | Authenticated / Admin | Paginated list / create employee |
| GET/PUT/DELETE | `/api/v1/employees/{id}` | Authenticated / Admin | Detail / update / deactivate |
| GET/POST | `/api/v1/employees/{id}/faces` | Authenticated / Admin | List / batch enroll faces |
| DELETE | `/api/v1/employees/{id}/faces/{face_id}` | Admin | Delete a face |
| GET | `/api/v1/attendance/records` | Authenticated (employees are auto-scoped) | Paginated attendance query |
| GET | `/api/v1/attendance/today` | Authenticated | Today overview |
| GET | `/api/v1/attendance/my` | Employee | My attendance |
| POST | `/api/v1/attendance/manual` | Admin | Manual entry |
| PUT/DELETE | `/api/v1/attendance/records/{id}` | Admin | Update / delete |
| GET | `/api/v1/attendance/export?fmt=xlsx\|csv` | Authenticated | Export |
| GET | `/api/v1/dashboard/summary` | Authenticated | Dashboard aggregates |
| GET | `/api/v1/settings` | Authenticated | Read settings |
| PUT | `/api/v1/settings` | Admin | Update settings |
| GET | `/api/v1/evaluation/summary` | Authenticated | Evaluation results |
| WS | `/api/v1/ws/kiosk?token=...&event_type=check_in` | JWT | Real-time check-in |

WebSocket client messages:

```json
{ "type": "frame", "image": "data:image/jpeg;base64,..." }
{ "type": "ping" }
{ "type": "reset" }
```

Server message types: `ready`, `status`, `success`, `duplicate`, `unknown`, `liveness_failed`, `error`, `pong`, `reset_ok`.

---

## Project Structure

```text
FaceAttend/
├─ backend/
│  ├─ app/
│  │  ├─ api/v1/            # auth / employees / attendance / dashboard / settings / ws ...
│  │  ├─ core/              # config, JWT, RBAC, constants
│  │  ├─ db/                # SQLAlchemy Base / Session
│  │  ├─ models/            # User / Employee / Department / FaceEmbedding / Attendance / Log / Setting
│  │  ├─ schemas/           # Pydantic request/response models
│  │  ├─ services/          # attendance rules, liveness, recognition, evaluation, dashboard
│  │  │  └─ face/           # SFace / dlib engines and in-memory index
│  │  ├─ static/evaluation/ # evaluation charts and metrics.json
│  │  └─ main.py
│  ├─ models/               # YuNet / SFace ONNX
│  ├─ scripts/              # seed_demo.py / evaluate_engines.py
│  ├─ tests/                # 63 pytest cases
│  ├─ requirements.txt
│  ├─ requirements-dev.txt
│  └─ .env.example
├─ frontend/
│  ├─ src/
│  │  ├─ api/               # axios client and API wrappers
│  │  ├─ auth/              # AuthContext
│  │  ├─ components/        # avatar, status tags, stat cards, etc.
│  │  ├─ layouts/           # sidebar + top bar
│  │  ├─ pages/             # 9 pages
│  │  ├─ App.tsx            # route-level lazy loading
│  │  └─ styles.css         # design system and responsive styles
│  └─ vite.config.ts
├─ data/                    # runtime database and face thumbnails (git-ignored)
├─ docs/
│  └─ screenshots/
└─ README.md
```

---

## Known Limitations & Roadmap

- **Limited liveness**: blink detection cannot stop replayed video; production needs a depth camera or a PAD model.
- **Closed-set evaluation**: 100% on a 9-person LFW subset does not imply open-world performance; validate on larger, cross-device data.
- **Single-node inference**: the face index lives in process memory; horizontal scaling requires a shared vector store (FAISS / pgvector) and index consistency handling.
- **SQLite default**: convenient for demos; production should use MySQL/PostgreSQL. The project supports switching via `DATABASE_URL`.
- **Deployment**: only development mode and a static frontend build are provided; Docker Compose, Nginx configuration, and CI are not included yet.
- **Accessibility**: camera pages target desktop and tablet; mobile keeps a basic responsive layout.

Next priorities: Docker Compose one-click deployment, GitHub Actions (lint + pytest + build), FAISS index, stronger liveness model, WebSocket frame compression and backpressure control.

---

## Notes

This project is for learning, coursework, and portfolio use. Face images come only from the public LFW research dataset and the author's own photos; no third-party private data was collected. Replace the demo data and follow local personal-information protection regulations before public deployment.
