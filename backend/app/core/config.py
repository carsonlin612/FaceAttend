"""Application settings, loaded from environment variables / .env."""

from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PROJECT_ROOT = BACKEND_DIR.parent
DATA_DIR = PROJECT_ROOT / "data"
MODELS_DIR = BACKEND_DIR / "models"
STATIC_DIR = BACKEND_DIR / "app" / "static"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    app_name: str = "FaceAttend 智慧人脸考勤系统"
    api_prefix: str = "/api/v1"
    debug: bool = True

    # Database - SQLite by default, MySQL/PostgreSQL via DATABASE_URL.
    database_url: str = f"sqlite:///{(DATA_DIR / 'faceattend.db').as_posix()}"
    auto_create_tables: bool = True

    # Auth
    jwt_secret: str = "change-me-in-production-9f3c2a7d1e5b"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 8 * 60

    # CORS (comma separated)
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:4173,http://127.0.0.1:4173"

    # Face engine: "sface" (recommended) or "dlib"
    face_engine: str = "sface"
    yunet_model: str = str(MODELS_DIR / "face_detection_yunet_2023mar.onnx")
    sface_model: str = str(MODELS_DIR / "face_recognition_sface_2021dec.onnx")
    sface_threshold: float = 0.363
    dlib_threshold: float = 0.50

    # Uploads
    max_upload_mb: int = 8
    min_face_pixels: int = 70
    min_blur_variance: float = 4.0  # tuned for the 250px LFW demo images
    enrollment_min_images: int = 5

    # Data directories
    data_dir: str = str(DATA_DIR)
    faces_dir: str = str(DATA_DIR / "faces")

    @property
    def cors_origin_list(self) -> list[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")


settings = Settings()

# Make sure runtime directories exist before the DB engine opens the file.
for _dir in (DATA_DIR, Path(settings.faces_dir), STATIC_DIR / "evaluation"):
    _dir.mkdir(parents=True, exist_ok=True)
