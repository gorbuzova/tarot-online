"""Environment settings. No credentials are stored in source code."""
import os
import secrets
from pathlib import Path
from urllib.parse import urlsplit


def bounded_int(name, default, maximum):
    try:
        return max(1, min(maximum, int(os.environ.get(name, default))))
    except ValueError:
        return default


def load_config(instance_path):
    production = os.environ.get("APP_ENV", "development") == "production"
    secret_key = os.environ.get("SECRET_KEY", "")
    if production and not secret_key:
        raise RuntimeError("Set SECRET_KEY before starting in production.")
    database = Path(os.environ.get("DATABASE_PATH") or "portfolio.sqlite3")
    if not database.is_absolute():
        database = Path(instance_path) / database
    yandex_client_id = os.environ.get("YANDEX_CLIENT_ID", "")
    redirect_uri = os.environ.get("YANDEX_REDIRECT_URI") or "http://127.0.0.1:5000/auth/yandex/callback"
    if production and yandex_client_id:
        url = urlsplit(redirect_uri)
        if (url.scheme != "https" or not url.hostname or url.path != "/auth/yandex/callback"
                or url.username or url.password or url.query or url.fragment):
            raise RuntimeError("Set the public HTTPS Yandex callback in YANDEX_REDIRECT_URI.")
    return {
        "PRODUCTION": production,
        "MAX_CONTENT_LENGTH": 32 * 1024,
        "ANIMATION_DEBUG_ENABLED": not production,
        "SECRET_KEY": secret_key or secrets.token_hex(32),
        "OAUTH_STABLE_SECRET": bool(secret_key),
        "YANDEX_REDIRECT_URI": redirect_uri,
        "DATABASE": str(database.resolve()),
        "SESSION_COOKIE_HTTPONLY": True,
        "SESSION_COOKIE_SAMESITE": "Lax",
        "SESSION_COOKIE_SECURE": production or os.environ.get("SESSION_COOKIE_SECURE") == "1",
        "YANDEX_CLIENT_ID": yandex_client_id,
        "YANDEX_CLIENT_SECRET": os.environ.get("YANDEX_CLIENT_SECRET", ""),
        "AI_ENABLED": os.environ.get("AI_ENABLED", "").lower() == "true",
        "AI_PROVIDER": os.environ.get("AI_PROVIDER", "cloudru"),
        "AI_BASE_URL": os.environ.get("AI_BASE_URL", "https://foundation-models.api.cloud.ru/v1"),
        "AI_MODEL": os.environ.get("AI_MODEL", "GigaChat/GigaChat-4-708B-A41"),
        "AI_API_KEY": os.environ.get("AI_API_KEY", "").strip(),
        "AI_TIMEOUT": bounded_int("AI_TIMEOUT", 120, 120),
        "AI_MAX_OUTPUT_TOKENS": bounded_int("AI_MAX_OUTPUT_TOKENS", 1500, 8000),
        "AI_USER_DAILY_LIMIT": bounded_int("AI_USER_DAILY_LIMIT", 10, 100),
        "AI_GLOBAL_DAILY_LIMIT": bounded_int("AI_GLOBAL_DAILY_LIMIT", 100, 1000),
        "AI_CONCURRENCY": bounded_int("AI_CONCURRENCY", 3, 10),
    }
