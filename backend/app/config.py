"""Application configuration loaded from environment variables."""
import os
from pathlib import Path


def _normalise_db_url(url: str) -> str:
    """Managed Postgres providers hand out ``postgresql://``; we ship the psycopg 3 driver."""
    if url.startswith("postgres://"):
        return "postgresql+psycopg://" + url[len("postgres://"):]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg://" + url[len("postgresql://"):]
    return url


def _bool(name: str, default: str = "0") -> bool:
    return os.getenv(name, default).strip().lower() in {"1", "true", "yes", "on"}


class Settings:
    app_name = "Ayat ElectroPi"
    app_version = "1.0.0"

    def __init__(self) -> None:
        self.env = os.getenv("APP_ENV", "development")
        self.secret_key = os.getenv("APP_SECRET_KEY", "dev-insecure-secret-change-me-0123456789abcdef")
        self.database_url = _normalise_db_url(os.getenv("DATABASE_URL", "sqlite:///./data/ayat.db"))
        self.redis_url = os.getenv("REDIS_URL", "")
        self.data_dir = Path(os.getenv("DATA_DIR", "./data"))
        self.jwt_ttl_minutes = int(os.getenv("JWT_TTL_MINUTES", "720"))
        self.cors_origins = [o for o in os.getenv(
            "CORS_ORIGINS",
            "http://localhost:5173,http://127.0.0.1:5173,app://ayat,file://",
        ).split(",") if o]
        self.gemini_api_key_env = os.getenv("GEMINI_API_KEY", "")
        self.signalhire_api_key_env = os.getenv("SIGNALHIRE_API_KEY", "")
        self.allow_simulated = _bool("ALLOW_SIMULATED_PROVIDERS", "1")
        self.seed_admin_email = os.getenv("SEED_ADMIN_EMAIL", "admin@ayat.local")
        self.seed_admin_password = os.getenv("SEED_ADMIN_PASSWORD", "AyatAdmin!2026")
        self.seed_analyst_email = os.getenv("SEED_ANALYST_EMAIL", "analyst@ayat.local")
        self.seed_analyst_password = os.getenv("SEED_ANALYST_PASSWORD", "AyatAnalyst!2026")
        self.inline_worker = _bool("WORKER_INLINE", "1")
        self.gemini_model_default = os.getenv("GEMINI_MODEL", "gemini-flash-latest")
        self.embedding_model_default = os.getenv("GEMINI_EMBEDDING_MODEL", "gemini-embedding-001")
        self.gemini_base_url = os.getenv("GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta")
        self.signalhire_base_url = os.getenv("SIGNALHIRE_BASE_URL", "https://www.signalhire.com/api/v1")
        self.retention_days_default = int(os.getenv("RETENTION_DAYS", "365"))
        self.rate_limit_per_minute = int(os.getenv("RATE_LIMIT_PER_MINUTE", "240"))
        # When set, the API also serves the built front end (single-service deploys).
        self.frontend_dist = os.getenv("FRONTEND_DIST", "")

    @property
    def is_sqlite(self) -> bool:
        return self.database_url.startswith("sqlite")

    def ensure_dirs(self) -> None:
        self.data_dir.mkdir(parents=True, exist_ok=True)
        (self.data_dir / "exports").mkdir(parents=True, exist_ok=True)
        (self.data_dir / "uploads").mkdir(parents=True, exist_ok=True)


settings = Settings()
