"""FastAPI application entrypoint."""

from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app import __version__
from app.api.v1.router import api_router
from app.core.config import STATIC_DIR, settings
from app.db.session import SessionLocal, init_db
from app.services import settings_service
from app.services.face import face_index

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)-7s | %(name)s | %(message)s",
)
logger = logging.getLogger("faceattend")


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    with SessionLocal() as db:
        settings_service.ensure_defaults(db)
        count = face_index.reload(db)
    logger.info(
        "FaceAttend v%s ready | engine=%s | gallery=%d faces",
        __version__, face_index.engine_name, count,
    )
    yield
    logger.info("FaceAttend stopped")


app = FastAPI(
    title=settings.app_name,
    description=(
        "智慧人脸考勤系统 API：员工/部门管理、SFace 人脸识别、"
        "眨眼活体检测、签到签退、统计报表与模型评估。"
    ),
    version=__version__,
    lifespan=lifespan,
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/static", StaticFiles(directory=str(STATIC_DIR)), name="static")
app.include_router(api_router, prefix=settings.api_prefix)


@app.get("/", tags=["系统"])
def root():
    return {
        "name": settings.app_name,
        "version": __version__,
        "docs": "/docs",
        "api": settings.api_prefix,
        "engine": face_index.engine_name,
    }


@app.get("/health", tags=["系统"])
def health():
    return {
        "status": "ok",
        "engine": face_index.engine_name,
        "gallery_faces": len(face_index.entries),
    }
