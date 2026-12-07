import base64
import hashlib
from http.client import IncompleteRead
import logging
import secrets
import tempfile
import time
import unittest
from pathlib import Path
from unittest.mock import patch, MagicMock
from urllib.error import URLError
from urllib.parse import parse_qs, urlsplit

from app import create_app
import auth
import database


class OAuthTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.app = create_app({
            "TESTING": True, "DATABASE": str(Path(temporary.name) / "auth.sqlite3"),
            "SECRET_KEY": secrets.token_hex(32), "OAUTH_STABLE_SECRET": True,
            "YANDEX_CLIENT_ID": "test-client", "YANDEX_CLIENT_SECRET": secrets.token_urlsafe(32),
            "YANDEX_REDIRECT_URI": "http://127.0.0.1:5000/auth/yandex/callback",
        })
        self.client = self.app.test_client()
        # This endpoint exists only in this test app, never in the real application.
        self.app.add_url_rule("/protected-test", "protected-test",
                              auth.login_required(lambda: "allowed"))
        self.api = patch("auth.request_json")
        self.mock_api = self.api.start()
        self.addCleanup(self.api.stop)
        self.profile = {"id": "123", "client_id": "test-client", "display_name": "Мария", "first_name": "Мария", "last_name": "Горбузова",
                        "is_avatar_empty": False, "default_avatar_id": "12/abc"}

    def begin(self):
        response = self.client.get("/auth/yandex/login")
        self.assertEqual(response.status_code, 302)
        return parse_qs(urlsplit(response.location).query)

    def finish(self, state, **extra):
        return self.client.get("/auth/yandex/callback", query_string={"state": state, "code": "code-test", **extra})

    def success(self):
        self.mock_api.side_effect = [{"access_token": "test-token", "token_type": "bearer"}, self.profile]
        state = self.begin()["state"][0]
        return self.finish(state)

    def count_users(self):
        with self.app.app_context():
            return database.get_db().execute("SELECT count(*) FROM users").fetchone()[0]

    def test_guest_page_and_missing_configuration(self):
        page = self.client.get("/magic").text
        self.assertIn("Войти через Яндекс", page)
        self.assertNotIn("Выйти из аккаунта", page)
        for key in ("YANDEX_CLIENT_ID", "YANDEX_CLIENT_SECRET", "OAUTH_STABLE_SECRET"):
            original = self.app.config[key]
            self.app.config[key] = ""
            self.assertIn("пока не настроена", self.client.get("/magic").text)
            self.assertEqual(self.client.get("/auth/yandex/login").location, "/magic")
            self.app.config[key] = original
        self.mock_api.assert_not_called()

    def test_url_state_and_pkce(self):
        params = self.begin()
        self.assertEqual(params["response_type"], ["code"])
        self.assertEqual(params["scope"], ["login:info"])
        self.assertEqual(params["optional_scope"], ["login:avatar"])
        self.assertEqual(params["code_challenge_method"], ["S256"])
        self.assertNotIn("client_secret", params)
        self.assertEqual(params["redirect_uri"], [self.app.config["YANDEX_REDIRECT_URI"]])
        state = params["state"][0]
        with self.app.app_context():
            row = database.get_db().execute("SELECT * FROM oauth_attempts").fetchone()
            challenge = base64.urlsafe_b64encode(hashlib.sha256(row["verifier"].encode()).digest()).rstrip(b"=").decode()
            self.assertEqual(params["code_challenge"], [challenge])
        with self.client.session_transaction() as browser_session:
            self.assertEqual(browser_session["oauth_state"], state)
            self.assertNotIn("verifier", browser_session)
        self.assertNotEqual(state, self.begin()["state"][0])

    def test_missing_and_wrong_state(self):
        for supplied in (None, "incorrect", "неверный"):
            self.begin()
            query = {"code": "code-test"}
            if supplied is not None:
                query["state"] = supplied
            self.assertEqual(self.client.get("/auth/yandex/callback", query_string=query).location, "/magic")
        self.mock_api.assert_not_called()
        self.assertEqual(self.count_users(), 0)

    def test_expired_and_other_browser(self):
        state = self.begin()["state"][0]
        other = self.app.test_client()
        other.get("/auth/yandex/callback", query_string={"state": state, "code": "test"})
        with patch("auth.time.time", return_value=time.time() + 601):
            self.finish(state)
        self.mock_api.assert_not_called()

    def test_success_and_session_rotation(self):
        with self.client.session_transaction() as s:
            s["previous"] = "remove-me"
        self.assertRegex(self.success().location, r"^/magic/cards/\d+/animation$")
        with self.client.session_transaction() as s:
            self.assertEqual(set(s), {"user_id", "animation_pending"})
            self.assertIs(type(s["user_id"]), int)
        page = self.client.get("/magic").text
        self.assertIn("Добро пожаловать</h1>", page)
        self.assertIn("Как к тебе обращаться?", page)
        self.assertNotIn("Горбузова", page)
        self.assertIn("https://avatars.yandex.net/get-yapic/12/abc/islands-200", page)
        self.assertIn("Выйти из аккаунта", page)
        self.assertNotIn("test-token", page)
        self.assertEqual(self.client.get("/protected-test").status_code, 200)
        token_call, profile_call = self.mock_api.call_args_list
        self.assertIn(b"code_verifier=", token_call.kwargs["data"])
        self.assertEqual(profile_call.kwargs["headers"]["Authorization"], "OAuth test-token")

    def test_repeat_login_updates_same_user(self):
        self.success()
        self.profile["first_name"] = "Новое имя"
        self.success()
        self.assertEqual(self.count_users(), 1)
        with self.client.session_transaction() as auth_session:
            user_id = auth_session["user_id"]
        with self.app.app_context():
            self.assertEqual(database.get_user(user_id)["first_name"], "Новое имя")
        self.assertNotIn("Новое имя", self.client.get("/magic").text)

    def test_first_name_and_custom_name_survive_real_callback_logic(self):
        self.success()
        with self.client.session_transaction() as browser_session:
            user_id = browser_session['user_id']
        with self.app.app_context():
            database.set_preferred_name(user_id, 'Маша')
        self.profile['first_name'] = 'Мария'
        self.success()
        self.assertIn('Добро пожаловать, Маша', self.client.get('/magic').text)
        self.profile.pop('first_name')
        self.success()
        self.assertIn('Добро пожаловать, Маша', self.client.get('/magic').text)

    def test_replay_even_with_old_cookie_is_rejected(self):
        self.mock_api.side_effect = [{"access_token": "test-token", "token_type": "bearer"}, self.profile]
        state = self.begin()["state"][0]
        old_cookie = self.client.get_cookie("session").value
        self.finish(state)
        self.client.set_cookie("session", old_cookie)
        self.finish(state)
        self.assertEqual(self.mock_api.call_count, 2)

    def test_denial_invalid_code_and_duplicate_parameters(self):
        for extra in ({"error": "access_denied", "error_description": "sensitive"}, {"code": ""},
                      {"code": "bad code"}, {"code": "bad\n"}, {"code": "x" * 2049}):
            state = self.begin()["state"][0]
            self.finish(state, **extra)
        state = self.begin()["state"][0]
        self.client.get("/auth/yandex/callback", query_string=[("state", state), ("state", state), ("code", "a")])
        self.mock_api.assert_not_called()

    def test_api_errors_are_generic(self):
        for error in (URLError("sensitive-token"), TimeoutError("sensitive-code"), ValueError("bad JSON"), IncompleteRead(b"partial")):
            state = self.begin()["state"][0]
            self.mock_api.side_effect = error
            self.finish(state)
            page = self.client.get("/magic").text
            self.assertIn("Не удалось завершить", page)
            self.assertNotIn("sensitive", page)
        self.assertEqual(self.count_users(), 0)

    def test_reject_invalid_token_or_profile(self):
        valid = {"access_token": "test-token", "token_type": "bearer"}
        for token, profile in (({}, self.profile), ({**valid, "token_type": "bad"}, self.profile),
                               (valid, {**self.profile, "client_id": "wrong"}),
                               (valid, {**self.profile, "id": ""}),
                               (valid, {"id": "123", "client_id": "test-client", "display_name": 42})):
            state = self.begin()["state"][0]
            self.mock_api.side_effect = [token, profile]
            self.finish(state)
        self.assertEqual(self.count_users(), 0)

    def test_escaped_name_and_optional_avatar(self):
        self.profile.update(display_name="<script>alert(1)</script>", is_avatar_empty=True)
        self.success()
        page = self.client.get("/magic").text
        self.assertNotIn("<script>alert", page)
        self.assertNotIn("&lt;script&gt;", page)
        self.assertNotIn('class="magic-avatar"', page)

    def test_logout_requires_post_and_csrf(self):
        self.assertEqual(self.client.get("/protected-test").location, "/magic")
        self.success()
        self.client.get("/magic")
        self.assertEqual(self.client.get("/auth/logout").status_code, 405)
        self.assertEqual(self.client.post("/auth/logout").status_code, 400)
        with self.client.session_transaction() as s:
            token = s["logout_csrf"]
            self.assertIn("user_id", s)
        response = self.client.post("/auth/logout", data={"csrf_token": token})
        self.assertEqual(response.location, "/magic")
        with self.client.session_transaction() as s:
            self.assertNotIn("user_id", s)
        self.assertEqual(self.client.get("/protected-test").location, "/magic")

    def test_redirects_headers_and_log_redaction(self):
        response = self.client.get("/auth/yandex/login?next=https://evil.example")
        self.assertEqual(urlsplit(response.location).hostname, "oauth.yandex.ru")
        self.assertNotIn("evil.example", response.location)
        self.assertEqual(self.client.get("/magic").headers["Cache-Control"], "no-store")
        self.assertEqual(self.client.get("/magic").headers["Referrer-Policy"], "no-referrer")
        record = logging.LogRecord("werkzeug", logging.INFO, "", 1, 'GET /auth/yandex/callback?code=%s&state=secret HTTP/1.1', ("secret-code",), None)
        auth.HideCallbackQuery().filter(record)
        self.assertNotIn("secret", record.getMessage())
        self.app.config["YANDEX_REDIRECT_URI"] = "http://evil.example/callback"
        with self.app.app_context():
            self.assertFalse(auth.oauth_ready())

    def test_network_layer_validates_json_size_status_and_redirects(self):
        # Exercise the real network adapter with a mocked HTTP response, not the Internet.
        self.api.stop()
        with patch("auth.build_opener") as opener:
            response = MagicMock()
            opener.return_value.open.return_value.__enter__.return_value = response
            response.status = 200
            response.read.return_value = b'{"ok": true}'
            self.assertEqual(auth.request_json("https://login.yandex.ru/info"), {"ok": True})
            self.assertEqual(opener.return_value.open.call_args.kwargs["timeout"], 10)
            for body in (b"not json", b"[]", b'{"error":"denied"}', b"x" * (1024 * 1024 + 1)):
                response.read.return_value = body
                with self.assertRaises(ValueError):
                    auth.request_json("https://login.yandex.ru/info")
            response.status = 302
            with self.assertRaises(ValueError):
                auth.request_json("https://login.yandex.ru/info")
        self.assertIsNone(auth.NoRedirect().redirect_request(None, None, 302, None, None, "https://evil.example"))
