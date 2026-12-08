# FaceAttend · 智慧人脸考勤系统

**简体中文** | [English](README.en.md)

一个可直接运行、可演示的全栈人脸考勤系统：**FastAPI + React + OpenCV SFace + WebSocket 实时识别 + 眨眼活体检测**。覆盖员工/部门管理、人脸底库、实时打卡、考勤规则、统计报表、Excel/CSV 导出、识别审计与模型评估。

> 本项目由课程作业 `face_attendance` 重构而来，按真实业务系统的方式补齐了后端分层、权限、实时通信、测试、评估与前端控制台。
>
> 界面支持 **中文 / English** 一键切换，语言偏好保存在浏览器本地。

![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.162-009688?logo=fastapi&logoColor=white)
![React](https://img.shields.io/badge/React-18-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![OpenCV](https://img.shields.io/badge/OpenCV-SFace-5C3EE8?logo=opencv&logoColor=white)
![Tests](https://img.shields.io/badge/tests-63%20passed-10B981)

---

## 目录

- [功能概览](#功能概览)
- [界面截图](#界面截图)
- [系统架构](#系统架构)
- [技术栈](#技术栈)
- [核心设计](#核心设计)
- [快速开始](#快速开始)
- [演示账号与数据](#演示账号与数据)
- [运行测试](#运行测试)
- [模型评估](#模型评估)
- [API 概览](#api-概览)
- [项目结构](#项目结构)
- [已知限制与后续规划](#已知限制与后续规划)

---

## 功能概览

### 管理员端

| 模块 | 能力 |
| --- | --- |
| 数据仪表盘 | 今日出勤率、迟到人数、未打卡人数、异常识别次数、7/30 天趋势、部门分布、最近记录 |
| 考勤记录 | 多条件查询（日期/员工/部门/状态/关键词）、分页、手工补录、修改、删除、Excel/CSV 导出 |
| 员工管理 | 员工 CRUD、搜索、部门筛选、停用（保留历史考勤）、人脸照片录入/删除/预览 |
| 人脸打卡 | 摄像头实时识别、眨眼活体、签到/签退模式、上传照片识别演示、识别框与置信度叠加 |
| 识别日志 | 成功/陌生人/重复/活体失败审计、置信度、特征距离、来源 IP |
| 模型评估 | SFace vs dlib 的准确率、F1、AUC、延迟、ROC、混淆矩阵、阈值调优与鲁棒性结果 |
| 系统设置 | 上下班时间、迟到/早退宽限、重复打卡窗口、匹配阈值、活体开关、最少录入张数 |

### 员工自助端

- 查看本人近期考勤（签到/签退时间、状态、来源）
- 查看个人资料与人脸底库状态
- 权限隔离：员工只能读取自己的考勤，不能访问管理接口

### 识别与考勤规则

- **SFace（YuNet + SFace）**：CPU 实时推理，余弦相似度匹配；**dlib/face_recognition** 作为对照与回退引擎
- **眨眼活体**：dlib 68 点关键点 + Eye Aspect Ratio（EAR），自适应基线，必须完成一次有效眨眼
- **稳定性门槛**：连续 3 帧识别为同一员工且活体通过后才写入考勤，避免误识别抖动
- **重复抑制**：同一员工在配置窗口内重复刷脸返回 `duplicate`，不会产生重复记录
- **自动签到/签退**：`auto` 模式在当天首次识别签到，下班前 1 小时起识别签退
- **状态判定**：正常 / 迟到 / 早退 / 迟到且早退，边界由系统设置动态决定
- **审计留痕**：每次成功、陌生人、重复、活体失败都会写入识别日志

---

## 界面截图

| 数据仪表盘 | 智能打卡台（实时识别） |
| --- | --- |
| ![数据仪表盘](docs/screenshots/02-dashboard.png) | ![实时打卡](docs/screenshots/06b-kiosk-live.png) |

| 员工管理 / 人脸底库 | 考勤记录 |
| --- | --- |
| ![员工管理](docs/screenshots/05-employee-detail.png) | ![考勤记录](docs/screenshots/03-attendance.png) |

| 识别审计日志 | 模型评估 |
| --- | --- |
| ![识别日志](docs/screenshots/08-logs.png) | ![模型评估](docs/screenshots/09-evaluation.png) |

> 更多截图见 [`docs/screenshots`](docs/screenshots)。演示人脸来自 LFW 公开研究数据集及项目作者本人照片，仅用于本地功能演示。

---

## 系统架构

```mermaid
flowchart LR
    subgraph Browser["浏览器"]
        UI["React 18 + TypeScript<br/>Ant Design + ECharts"]
        CAM["getUserMedia<br/>摄像头画面"]
    end

    subgraph API["FastAPI 应用"]
        AUTH["JWT 认证 / RBAC"]
        EMP["员工 · 部门 · 人脸底库"]
        ATT["考勤规则 / 统计 / 导出"]
        WS["WebSocket 打卡网关"]
        REC["识别服务"]
        LIVE["眨眼活体"]
        IDX["内存人脸索引"]
        EVAL["模型评估 API"]
    end

    subgraph Infra["存储与模型"]
        DB[("SQLite / MySQL")]
        FS["人脸缩略图"]
        ONNX["YuNet + SFace ONNX"]
        DLIB["dlib 68 点 / ResNet"]
    end

    UI -->|"REST /api/v1"| AUTH
    UI --> EMP
    UI --> ATT
    UI --> EVAL
    CAM -->|"WebSocket JPEG 帧"| WS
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

### 实时打卡数据流

1. 前端每约 150 ms 从 `<video>` 截取一帧 JPEG，经 WebSocket 发送到 `/api/v1/ws/kiosk?token=...`。
2. 服务端 YuNet 检测最大人脸，SFace 提取 128 维归一化特征，在内存底库中做余弦最近邻搜索。
3. 同时用 dlib 68 点计算 EAR，状态机要求一次 30 ms–1.2 s 的闭眼→睁眼过程。
4. 连续 3 帧同一员工且活体通过 → 调用考勤服务签到/签退；2.5 s 冷却后重新开始。
5. 陌生人持续 4 s、活体超时、重复打卡分别写入审计日志并推送前端提示。

---

## 技术栈

| 层 | 选型 |
| --- | --- |
| 后端框架 | FastAPI 0.162、Starlette、Uvicorn |
| 数据层 | SQLAlchemy 2.1、SQLite（默认）/ MySQL / PostgreSQL |
| 认证 | PyJWT、pwdlib + Argon2、HTTP Bearer、RBAC |
| 人脸识别 | OpenCV `FaceDetectorYN`（YuNet）+ `FaceRecognizerSF`（SFace） |
| 活体检测 | dlib 68 landmarks + `face_recognition` + EAR |
| 导出 | openpyxl（带样式的 XLSX）、UTF-8 BOM CSV |
| 前端 | React 18、TypeScript 5.7、Vite 6、Ant Design 5、ECharts、axios、dayjs |
| 测试 | pytest、httpx、FastAPI TestClient |
| 评估 | scikit-learn、matplotlib、pandas |

---

## 核心设计

### 1. 为什么选 SFace 而不是只用 dlib

课程原始方案使用 dlib HOG + ResNet 128-d，在 CPU 上约 200 ms/帧，HOG 对小脸和侧脸检测率只有 82%。本项目改用 OpenCV 自带的 YuNet + SFace：

- YuNet 在 640 px 输入下检测更稳，SFace 在评估集 250 px 人脸上单帧约 **6.5 ms**；
- SFace 输出已 L2 归一化，余弦相似度阈值 `0.363` 含义清晰；
- 两个 ONNX 模型随项目分发，不依赖编译 dlib 即可完成识别；
- dlib 继续保留为**对照引擎**和活体关键点来源，评估页可复现两者差异。

> 评估结果是在 9 人、170 张 LFW 子集上的闭集结果，不代表开放世界生产精度。

### 2. 眨眼活体

```
EAR = (|p2 − p6| + |p3 − p5|) / (2 × |p1 − p4|)
```

- 开眼约 0.25–0.35，闭眼通常低于 0.18；
- 用最近 30 帧的 75 分位作为个人基线，闭眼阈值 `baseline × 0.72`，睁眼阈值 `baseline × 0.85`；
- 只接受 30 ms–1.2 s 的闭眼过程，过滤单帧关键点抖动；
- 超时 12 s 未完成眨眼 → 记录 `spoof` 日志并提示重试。

这是**基础活体**，能挡住打印照片和静态手机屏幕，但无法挡住预录视频。生产环境应增加深度摄像头或训练好的 PAD 模型。

### 3. 连续帧稳定与重复抑制

- WebSocket 侧要求连续 3 帧匹配到同一 `employee_id`，降低单帧误识别；
- 业务层按 `employee_id + work_date` 唯一约束，一人一天一条记录；
- 重复窗口内重复签到/签退返回 `duplicate`，窗口外仍保留最早签到时间，只更新更高的匹配置信度；
- 打卡成功后清空活体状态并冷却 2.5 s，避免连续写库。

### 4. 权限与数据隔离

- 所有管理接口依赖 `require_admin`；员工账号调用返回 403；
- 员工查询考勤时，后端强制把 `employee_id` 重写为当前账号绑定员工，前端传参无效；
- 密码使用 Argon2 哈希，JWT 含 `sub/username/role/exp`，默认 8 小时过期；
- 登录失败 5 分钟内超过 6 次返回 429；
- 人脸只保存 160×160 缩略图和特征向量，不保留原始录入照片。

### 5. 可配置的考勤规则

`settings` 表保存运行参数，修改后立即影响后续打卡：

| 参数 | 默认值 | 作用 |
| --- | --- | --- |
| `work_start` / `work_end` | 09:00 / 18:00 | 作息时间 |
| `late_grace_minutes` | 5 | 迟到宽限 |
| `early_leave_grace_minutes` | 5 | 早退宽限 |
| `duplicate_interval_minutes` | 5 | 重复打卡抑制窗口 |
| `match_threshold_sface` | 0.363 | SFace 匹配阈值 |
| `match_threshold_dlib` | 0.50 | dlib 距离阈值 |
| `liveness_required` | true | 是否强制眨眼 |
| `min_enrollment_images` | 5 | 建议录入张数提示 |

---

## 快速开始

### 环境要求

- Python 3.11+（本项目在 Python 3.14 / conda 环境验证）
- Node.js 18+、npm 9+
- Windows / macOS / Linux；摄像头可选（没有摄像头时可用“上传图片识别”演示）

### 1. 启动后端

```powershell
cd D:\Projects\FaceAttend\backend

# 建议使用虚拟环境或 conda 环境
python -m venv .venv
.\.venv\Scripts\Activate.ps1

pip install -r requirements-dev.txt

# 首次运行复制配置
Copy-Item .env.example .env

python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

启动后：

- API 文档：<http://127.0.0.1:8000/docs>
- 健康检查：<http://127.0.0.1:8000/health>
- 评估静态资源：<http://127.0.0.1:8000/static/evaluation/metrics.json>

> `dlib` / `face-recognition` 在 Windows 上需要 CMake 与 Visual Studio Build Tools。若安装失败，可先安装对应的预编译 wheel，再安装依赖。SFace 识别本身只依赖 `opencv-python` 与 `numpy`。

### 2. 启动前端

```powershell
cd D:\Projects\FaceAttend\frontend
npm install
npm run dev
```

打开 <http://127.0.0.1:5173>。Vite 已配置 `/api`（含 WebSocket）与 `/static` 代理到 `127.0.0.1:8000`。

### 3. 生产构建

```powershell
cd D:\Projects\FaceAttend\frontend
npm run build
```

产物在 `frontend/dist`。部署时用 Nginx/Caddy 托管静态文件，并将 `/api` 与 `/static` 反向代理到 FastAPI；WebSocket 需要保留 `Upgrade`/`Connection` 头。

---

## 演示账号与数据

| 角色 | 用户名 | 密码 | 说明 |
| --- | --- | --- | --- |
| 管理员 | `admin` | `Admin@123` | 全部管理功能 |
| 员工 | `carson` | `Employee@123` | 绑定“林钲深”，仅员工自助端 |

本地工作区可包含一份可直接演示的数据库（`data/faceattend.db`）与人脸缩略图（`data/faces`），启动即可看到 9 名员工、163 条人脸特征、近 30 天考勤与识别日志。注意 `data/` 已被 gitignore，GitHub 仓库不包含这些文件；新克隆的仓库请用下方命令重建演示数据。

需要从零重建演示数据时：

```powershell
cd D:\Projects\FaceAttend\backend
python scripts\seed_demo.py --dataset "D:\INT4203 AUG2026\face_attendance\dataset" --reset
```

`--reset` 会**删除并重建所有表、清空 `data/faces`**，请确认后再执行。数据集目录格式为“每个人一个子文件夹”，默认路径可在脚本中修改。

---

## 运行测试

```powershell
cd D:\Projects\FaceAttend\backend
python -m pytest -q
```

当前结果：**63 passed**。测试使用临时 SQLite 数据库与临时人脸目录，不会污染演示数据，覆盖：

| 测试文件 | 覆盖内容 |
| --- | --- |
| `test_auth_api.py` | 健康检查、登录成功/失败、JWT、`/auth/me`、RBAC、密码变更 |
| `test_employees_api.py` | 部门 CRUD、删除保护、员工 CRUD、搜索、分页、停用、越权 |
| `test_attendance_api.py` | 手工补录、重复拦截、查询、修改、删除、CSV/XLSX 导出、员工数据隔离 |
| `test_attendance_rules.py` | 迟到/早退边界、重复窗口、签到签退、自动模式、停用员工 |
| `test_liveness.py` | EAR 几何、基线自适应、有效/过短/过长眨眼、无脸超时 |
| `test_face_matching.py` | 最近邻、阈值边界、引擎隔离、空底库 |
| `test_settings_api.py` | 默认值、更新、时间校验、权限 |
| `test_dashboard_api.py` | 汇总字段、趋势窗口、参数校验、权限 |

---

## 模型评估

重新跑离线评估：

```powershell
cd D:\Projects\FaceAttend\backend
python scripts\evaluate_engines.py --dataset "D:\INT4203 AUG2026\face_attendance\dataset"
```

脚本会按 70/30 划分底库与探针（随机种子 42），生成指标与图表到 `backend/app/static/evaluation/`，前端“模型评估”页直接读取。

本次结果（9 人 / 170 张图 / 底库 119 / 探针 51）：

| 引擎 | 准确率 | Precision | Recall | F1 | ROC-AUC | 检测率 | 平均延迟 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| OpenCV SFace | 100% | 1.000 | 1.000 | 1.000 | 0.99996 | 100% | **6.49 ms** |
| dlib ResNet | 100% | 1.000 | 1.000 | 1.000 | 0.99786 | 82.35% | 222.11 ms |

鲁棒性测试中，SFace 在正常、变暗、变亮、±15° 姿态下保持 96%–100% 准确率；±30° 姿态检测率降至 92.16%。这些数字只用于验证本项目的选型，不应外推为生产指标。

---

## API 概览

完整契约以 `/docs` 为准，以下为常用端点：

| 方法 | 路径 | 权限 | 说明 |
| --- | --- | --- | --- |
| POST | `/api/v1/auth/login` | 公开 | 登录，返回 JWT |
| GET | `/api/v1/auth/me` | 登录 | 当前用户 |
| POST | `/api/v1/auth/change-password` | 登录 | 修改密码 |
| GET/POST | `/api/v1/departments` | 登录 / 管理员 | 部门列表 / 新建 |
| PUT/DELETE | `/api/v1/departments/{id}` | 管理员 | 部门更新 / 删除 |
| GET/POST | `/api/v1/employees` | 登录 / 管理员 | 员工分页 / 新建 |
| GET/PUT/DELETE | `/api/v1/employees/{id}` | 登录 / 管理员 | 详情 / 更新 / 停用 |
| GET/POST | `/api/v1/employees/{id}/faces` | 登录 / 管理员 | 人脸列表 / 批量录入 |
| DELETE | `/api/v1/employees/{id}/faces/{face_id}` | 管理员 | 删除人脸 |
| GET | `/api/v1/attendance/records` | 登录（员工自动隔离） | 考勤分页查询 |
| GET | `/api/v1/attendance/today` | 登录 | 今日概览 |
| GET | `/api/v1/attendance/my` | 员工 | 我的考勤 |
| POST | `/api/v1/attendance/manual` | 管理员 | 手工补录 |
| PUT/DELETE | `/api/v1/attendance/records/{id}` | 管理员 | 修改 / 删除 |
| GET | `/api/v1/attendance/export?fmt=xlsx\|csv` | 登录 | 导出 |
| GET | `/api/v1/dashboard/summary` | 登录 | 仪表盘聚合 |
| GET | `/api/v1/settings` | 登录 | 读取设置 |
| PUT | `/api/v1/settings` | 管理员 | 更新设置 |
| GET | `/api/v1/evaluation/summary` | 登录 | 评估结果 |
| WS | `/api/v1/ws/kiosk?token=...&event_type=check_in` | JWT | 实时打卡 |

WebSocket 客户端消息：

```json
{ "type": "frame", "image": "data:image/jpeg;base64,..." }
{ "type": "ping" }
{ "type": "reset" }
```

服务端消息类型：`ready`、`status`、`success`、`duplicate`、`unknown`、`liveness_failed`、`error`、`pong`、`reset_ok`。

---

## 项目结构

```text
FaceAttend/
├─ backend/
│  ├─ app/
│  │  ├─ api/v1/            # auth / employees / attendance / dashboard / settings / ws ...
│  │  ├─ core/              # 配置、JWT、RBAC、常量
│  │  ├─ db/                # SQLAlchemy Base / Session
│  │  ├─ models/            # User / Employee / Department / FaceEmbedding / Attendance / Log / Setting
│  │  ├─ schemas/           # Pydantic 请求/响应模型
│  │  ├─ services/          # 考勤规则、活体、识别、评估、仪表盘
│  │  │  └─ face/           # SFace / dlib 引擎与内存索引
│  │  ├─ static/evaluation/ # 评估图表与 metrics.json
│  │  └─ main.py
│  ├─ models/               # YuNet / SFace ONNX
│  ├─ scripts/              # seed_demo.py / evaluate_engines.py
│  ├─ tests/                # 63 个 pytest 用例
│  ├─ requirements.txt
│  ├─ requirements-dev.txt
│  └─ .env.example
├─ frontend/
│  ├─ src/
│  │  ├─ api/               # axios 客户端与接口封装
│  │  ├─ auth/              # AuthContext
│  │  ├─ components/        # 头像、状态标签、统计卡等
│  │  ├─ layouts/           # 侧边栏 + 顶栏
│  │  ├─ pages/             # 9 个页面
│  │  ├─ App.tsx            # 路由级懒加载
│  │  └─ styles.css         # 设计系统与响应式样式
│  └─ vite.config.ts
├─ data/                    # 运行时数据库与人脸缩略图（gitignore）
├─ docs/
│  └─ screenshots/
└─ README.md
```

---

## 已知限制与后续规划

- **活体强度有限**：眨眼检测无法防御预录视频；生产环境需深度摄像头或 PAD 模型。
- **闭集评估**：9 人 LFW 子集上的 100% 准确率不代表开放世界效果，需要更大规模、跨设备数据验证。
- **单机推理**：人脸索引在进程内存中，横向扩容需要改为共享向量库（如 FAISS / pgvector）并处理索引一致性。
- **SQLite 默认**：演示方便，生产建议 MySQL/PostgreSQL；项目已通过 `DATABASE_URL` 支持切换。
- **部署**：当前提供开发模式与前端静态构建，尚未加入 Docker Compose、Nginx 配置和 CI 流水线。
- **可访问性**：摄像头页面以桌面/平板为主，移动端仅保留基础响应式布局。

后续可以优先补：Docker Compose 一键部署、GitHub Actions（lint + pytest + build）、FAISS 索引、活体模型升级、WebSocket 帧压缩与背压控制。

---

## 说明

本项目用于学习、课程展示与简历作品集。人脸图片仅来自公开研究数据集（LFW）和项目作者本人，未采集第三方隐私数据；如需公开部署，请替换为自己的演示数据并遵守当地个人信息保护法规。
