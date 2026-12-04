"""Environment settings. No credentials are stored in source code."""
import os
import secrets
from pathlib import Path


def load_config(instance_path):
    production = os.environ.get("APP_ENV", "development") == "production"
    secret_key = os.environ.get("SECRET_KEY", "")
    if production and not secret_key:
        raise RuntimeError("Set SECRET_KEY before starting in production.")
    database = Path(os.environ.get("DATABASE_PATH") or "portfolio.sqlite3")
    if not database.is_absolute():
        database = Path(instance_path) / database
    return {
        "ANIMATION_DEBUG_ENABLED": not production,
        "SECRET_KEY": secret_key or secrets.token_hex(32),
        "OAUTH_STABLE_SECRET": bool(secret_key),
        "YANDEX_REDIRECT_URI": os.environ.get("YANDEX_REDIRECT_URI") or "http://127.0.0.1:5000/auth/yandex/callback",
        "DATABASE": str(database.resolve()),
        "SESSION_COOKIE_HTTPONLY": True,
        "SESSION_COOKIE_SAMESITE": "Lax",
        "SESSION_COOKIE_SECURE": production or os.environ.get("SESSION_COOKIE_SECURE") == "1",
        "YANDEX_CLIENT_ID": os.environ.get("YANDEX_CLIENT_ID", ""),
        "YANDEX_CLIENT_SECRET": os.environ.get("YANDEX_CLIENT_SECRET", ""),
        "LLM_API_KEY": os.environ.get("LLM_API_KEY", ""),
    }
