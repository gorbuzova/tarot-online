"""Server-side Yandex Authorization Code + PKCE. Tokens are never persisted."""
import base64
import hashlib
from http.client import HTTPException
import json
import logging
import re
import secrets
import sqlite3
import time
from functools import wraps
from urllib.error import URLError
from urllib.parse import urlencode, urlsplit
from urllib.request import HTTPRedirectHandler, Request, build_opener

from flask import Blueprint, current_app, flash, g, redirect, request, session, url_for

import database
import daily_cards

auth = Blueprint("auth", __name__, url_prefix="/auth")
OAUTH_TTL = 600


def digest(value):
    return hashlib.sha256(value.encode("utf-8")).hexdigest()


def oauth_ready():
    config = current_app.config
    uri = urlsplit(config["YANDEX_REDIRECT_URI"])
    valid_uri = (uri.scheme == "https" or
                 (uri.scheme == "http" and uri.hostname in ("127.0.0.1", "localhost")))
    return bool(all(config.get(k) for k in (
        "YANDEX_CLIENT_ID", "YANDEX_CLIENT_SECRET", "OAUTH_STABLE_SECRET"
    )) and valid_uri and uri.netloc and not uri.username and not uri.password
                and not uri.query and not uri.fragment and uri.path == "/auth/yandex/callback")


def login_required(view):
    @wraps(view)
    def wrapped(*args, **kwargs):
        if g.user is None:
            return redirect(url_for("magic"))
        return view(*args, **kwargs)
    return wrapped


def csrf_token():
    if "logout_csrf" not in session:
        session["logout_csrf"] = secrets.token_urlsafe(32)
    return session["logout_csrf"]


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None  # Never forward credentials to a redirect destination.


def request_json(url, *, data=None, headers=None):
    req = Request(url, data=data, headers=headers or {})
    with build_opener(NoRedirect()).open(req, timeout=10) as response:
        if response.status != 200:
            raise ValueError("Unexpected API status")
        body = response.read(1024 * 1024 + 1)
    if len(body) > 1024 * 1024:
        raise ValueError("Oversized API response")
    result = json.loads(body)
    if not isinstance(result, dict) or result.get("error"):
        raise ValueError("Invalid API response")
    return result


def exchange_profile(code, verifier):
    config = current_app.config
    token_data = request_json("https://oauth.yandex.ru/token", data=urlencode({
        "grant_type": "authorization_code", "code": code,
        "client_id": config["YANDEX_CLIENT_ID"],
        "client_secret": config["YANDEX_CLIENT_SECRET"],
        "redirect_uri": config["YANDEX_REDIRECT_URI"], "code_verifier": verifier,
    }).encode(), headers={"Content-Type": "application/x-www-form-urlencoded"})
    token = token_data.get("access_token")
    if (not isinstance(token, str) or not token or len(token) > 8192
            or any(c.isspace() for c in token) or token_data.get("token_type") != "bearer"):
        raise ValueError("Invalid token response")
    profile = request_json("https://login.yandex.ru/info?format=json",
                           headers={"Authorization": "OAuth " + token})
    if profile.get("client_id") != config["YANDEX_CLIENT_ID"]:
        raise ValueError("Wrong application")
    user_id = profile.get("id")
    if not isinstance(user_id, str) or not user_id.isascii() or not user_id.isdigit() or len(user_id) > 64:
        raise ValueError("Invalid profile ID")
    name = profile.get("display_name") or profile.get("real_name") or profile.get("login") or ""
    if not isinstance(name, str) or len(name) > 250:
        raise ValueError("Invalid profile name")
    avatar_id = profile.get("default_avatar_id")
    avatar = None
    if profile.get("is_avatar_empty") is False and isinstance(avatar_id, str) and len(avatar_id) <= 200 and re.fullmatch(r"[A-Za-z0-9_-]+(?:/[A-Za-z0-9_-]+)*", avatar_id):
        avatar = "https://avatars.yandex.net/get-yapic/" + avatar_id + "/islands-200"
    return user_id, name, avatar, profile.get("first_name")


def consume_attempt(state, nonce):
    connection = database.get_db()
    with connection:
        connection.execute("BEGIN IMMEDIATE")
        row = connection.execute("SELECT * FROM oauth_attempts WHERE state_hash = ?",
                                 (digest(state),)).fetchone()
        connection.execute("DELETE FROM oauth_attempts WHERE state_hash = ?", (digest(state),))
    if row and row["expires_at"] > time.time() and secrets.compare_digest(row["nonce_hash"], digest(nonce)):
        return row["verifier"]
    return None


@auth.get("/yandex/login")
def yandex_login():
    if not oauth_ready():
        return auth_error("Авторизация через Яндекс пока не настроена.")
    callback = urlsplit(current_app.config["YANDEX_REDIRECT_URI"])
    # Start OAuth on the callback host so the browser sends the same session cookie.
    if current_app.config["PRODUCTION"] and request.host.lower() != callback.netloc.lower():
        return redirect(f"{callback.scheme}://{callback.netloc}{url_for('auth.yandex_login')}")
    previous = session.pop("oauth_state", None)
    nonce = secrets.token_urlsafe(32)
    state = secrets.token_urlsafe(32)
    verifier = secrets.token_urlsafe(64)
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    with database.get_db() as connection:
        connection.execute("DELETE FROM oauth_attempts WHERE expires_at <= ?", (time.time(),))
        if previous:
            connection.execute("DELETE FROM oauth_attempts WHERE state_hash = ?", (digest(previous),))
        connection.execute("INSERT INTO oauth_attempts VALUES (?, ?, ?, ?)",
                           (digest(state), digest(nonce), verifier, time.time() + OAUTH_TTL))
    session["oauth_state"] = state
    session["oauth_nonce"] = nonce
    return redirect("https://oauth.yandex.ru/authorize?" + urlencode({
        "response_type": "code", "client_id": current_app.config["YANDEX_CLIENT_ID"],
        "redirect_uri": current_app.config["YANDEX_REDIRECT_URI"],
        "scope": "login:info", "optional_scope": "login:avatar",
        "state": state, "code_challenge": challenge, "code_challenge_method": "S256",
    }))


def auth_error(message):
    flash(message, "error")
    return redirect(url_for("magic"))  # No next/return URL accepted from the browser.


@auth.get("/yandex/callback")
def yandex_callback():
    state = session.pop("oauth_state", "")
    nonce = session.pop("oauth_nonce", "")
    verifier = consume_attempt(state, nonce) if state and nonce else None
    supplied = request.args.get("state", "")
    if (not verifier or len(request.args.getlist("state")) != 1
            or not secrets.compare_digest(state.encode(), supplied.encode())):
        return auth_error("Не удалось подтвердить вход. Попробуйте ещё раз.")
    if request.args.get("error"):
        return auth_error("Вход через Яндекс отменён или недоступен. Можно попробовать снова.")
    code = request.args.get("code", "")
    if (not oauth_ready() or len(request.args.getlist("code")) != 1 or not code
            or len(code) > 2048 or not code.isascii() or any(ord(c) < 33 or ord(c) > 126 for c in code)):
        return auth_error("Код авторизации отсутствует или некорректен. Начните вход заново.")
    try:
        provider_id, name, avatar, first_name = exchange_profile(code, verifier)
        user = database.create_user("yandex", provider_id, name, avatar, first_name=first_name)
        award, created = daily_cards.get_or_issue_card(user["id"], with_status=True)
    except (URLError, OSError, HTTPException, ValueError, sqlite3.Error):
        return auth_error("Не удалось завершить вход через Яндекс. Попробуйте позже.")
    session.clear()
    session["user_id"] = user["id"]
    if created:
        session["animation_pending"] = award["id"]
        return redirect(url_for("tarot.card_animation", award_id=award["id"]))
    return redirect(url_for("magic"))


@auth.post("/logout")
def logout():
    expected = session.get("logout_csrf", "")
    supplied = request.form.get("csrf_token", "")
    if not expected or not secrets.compare_digest(expected.encode(), supplied.encode()):
        return "Не удалось подтвердить выход. Обновите страницу.", 400
    state = session.get("oauth_state")
    if state:
        with database.get_db() as connection:
            connection.execute("DELETE FROM oauth_attempts WHERE state_hash = ?", (digest(state),))
    session.clear()
    return redirect(url_for("magic"))


class HideCallbackQuery(logging.Filter):
    def filter(self, record):
        record.msg = re.sub(r"(/auth/yandex/callback)\?[^\s\"]*", r"\1?[redacted]", record.getMessage())
        record.args = ()
        return True


def init_app(app):
    app.register_blueprint(auth)
    app.jinja_env.globals.update(oauth_ready=oauth_ready, csrf_token=csrf_token)
    logger = logging.getLogger("werkzeug")
    if not any(isinstance(f, HideCallbackQuery) for f in logger.filters):
        logger.addFilter(HideCallbackQuery())

    @app.after_request
    def protect_auth_pages(response):
        if request.path.startswith(("/auth/", "/magic")):
            response.headers["Cache-Control"] = "no-store"
            response.headers["Referrer-Policy"] = "no-referrer"
        return response
