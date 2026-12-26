import os
import secrets
from datetime import timedelta


def _cors_origins():
    configured = os.environ.get("SQL_INSIGHTS_CORS_ORIGINS")
    if configured is None:
        return [
            "http://localhost:5500",
            "http://127.0.0.1:5500",
            "http://localhost:5503",
            "http://127.0.0.1:5503",
        ]
    return [origin.strip() for origin in configured.split(",") if origin.strip()]


class Config:
    DEBUG = os.environ.get("FLASK_DEBUG", "").lower() in {"1", "true", "yes"}
    HOST = "127.0.0.1"
    PORT = int(os.environ.get("PORT", "5000"))
    SECRET_KEY = os.environ.get("SQL_INSIGHTS_SECRET_KEY") or secrets.token_hex(32)
    SESSION_COOKIE_HTTPONLY = True
    SESSION_COOKIE_SAMESITE = "Lax"
    SESSION_COOKIE_SECURE = os.environ.get("SQL_INSIGHTS_COOKIE_SECURE", "").lower() in {
        "1",
        "true",
        "yes",
    }
    PERMANENT_SESSION_LIFETIME = timedelta(minutes=30)
    MAX_CONTENT_LENGTH = 2 * 1024 * 1024 + 64 * 1024
    MAX_SQL_LENGTH = 100_000
    CORS_ORIGINS = _cors_origins()
