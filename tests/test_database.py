import os
import sqlite3
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from flask import g, session

from app import create_app
import database as db


class DatabaseTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.settings = {"TESTING": True, "DATABASE": str(Path(temporary.name) / "test.sqlite3")}
        self.app = create_app(self.settings)
        self.context = self.app.app_context()
        self.context.push()
        self.addCleanup(self.context.pop)
        self.user = db.create_user("yandex", "account-1", "Маша")
        self.other = db.create_user("yandex", "account-2", "Другой")

    def save(self, owner=None, cards=None):
        if cards is None:
            cards = [{"card_id": n, "position": n, "is_reversed": bool(n % 2)} for n in range(5)]
        return db.save_reading(owner or self.user["id"], "week", "study", "five", cards,
                               question="Вопрос?", interpretation="Будущий текст")

    def test_reinitialization_keeps_existing_data(self):
        reading = self.save()
        db.init_db()
        db.init_db()
        self.assertIsNotNone(db.get_reading(self.user["id"], reading))
        self.assertEqual(db.get_db().execute("PRAGMA foreign_keys").fetchone()[0], 1)

    def test_user_lookup_and_duplicate_login(self):
        again = db.create_user("yandex", "account-1", "Новое имя", "https://example.com/avatar")
        self.assertEqual(again["id"], self.user["id"])
        self.assertEqual(again["created_at"], self.user["created_at"])
        self.assertGreaterEqual(again["last_login_at"], self.user["last_login_at"])
        self.assertEqual(db.get_user(again["id"])["display_name"], "Новое имя")
        self.assertEqual(db.get_db().execute("SELECT count(*) FROM users").fetchone()[0], 2)
        self.assertIsNone(db.get_user_by_provider("yandex", "missing"))
        separate = db.create_user("other-provider", "account-1", "Другой провайдер")
        self.assertNotEqual(separate["id"], self.user["id"])

    def test_update_profile(self):
        updated = db.update_user(self.user["id"], "Обновлено", "https://example.com/a")
        self.assertEqual(updated["display_name"], "Обновлено")
        self.assertEqual(updated["avatar_url"], "https://example.com/a")
        self.assertEqual(updated["created_at"], self.user["created_at"])
        self.assertIsNone(db.update_user(999999, "Нет"))

    def test_multiple_cards_and_orientations(self):
        reading = db.get_reading(self.user["id"], self.save())
        self.assertEqual(len(reading["cards"]), 5)
        self.assertEqual([x["position"] for x in reading["cards"]], list(range(5)))
        self.assertEqual([x["is_reversed"] for x in reading["cards"]], [0, 1, 0, 1, 0])
        self.assertEqual(reading["question"], "Вопрос?")
        self.assertEqual(reading["interpretation"], "Будущий текст")

    def test_history_and_owner_protection(self):
        mine = self.save()
        theirs = self.save(self.other["id"])
        self.assertEqual([x["id"] for x in db.get_user_readings(self.user["id"])], [mine])
        self.assertIsNone(db.get_reading(self.user["id"], theirs))
        self.assertFalse(db.delete_reading(self.user["id"], theirs))
        self.assertIsNotNone(db.get_reading(self.other["id"], theirs))

    def test_delete_cascades_to_cards(self):
        reading = self.save()
        self.assertTrue(db.delete_reading(self.user["id"], reading))
        self.assertIsNone(db.get_reading(self.user["id"], reading))
        self.assertEqual(db.get_db().execute("SELECT count(*) FROM reading_cards").fetchone()[0], 0)
        self.assertFalse(db.delete_reading(self.user["id"], reading))

    def test_invalid_cards_rollback_entire_reading(self):
        cases = [
            {"card_id": 78, "position": 1, "is_reversed": False},
            {"card_id": -1, "position": 1, "is_reversed": False},
            {"card_id": 1.5, "position": 1, "is_reversed": False},
            {"card_id": 1, "position": -1, "is_reversed": False},
            {"card_id": 1, "position": 0, "is_reversed": False},
            {"card_id": 0, "position": 1, "is_reversed": False},
            {"card_id": 1, "position": 1, "is_reversed": "false"},
        ]
        for invalid in cases:
            with self.subTest(card=invalid), self.assertRaises((sqlite3.IntegrityError, ValueError)):
                self.save(cards=[{"card_id": 0, "position": 0, "is_reversed": False}, invalid])
            self.assertEqual(len(db.get_user_readings(self.user["id"])), 0)
            self.assertEqual(db.get_db().execute("SELECT count(*) FROM reading_cards").fetchone()[0], 0)

    def test_foreign_keys_and_required_cards(self):
        with self.assertRaises(sqlite3.IntegrityError):
            self.save(owner=99999)
        with self.assertRaises(ValueError):
            self.save(cards=[])

    def test_persistence_and_connection_close(self):
        reading = self.save()
        connection = db.get_db()
        db.close_db()
        with self.assertRaises(sqlite3.ProgrammingError):
            connection.execute("SELECT 1")
        restarted = create_app(self.settings)
        with restarted.app_context():
            self.assertEqual(db.get_user(self.user["id"])["display_name"], "Маша")
            self.assertEqual(len(db.get_reading(self.user["id"], reading)["cards"]), 5)

    def test_parameterized_queries(self):
        value = "'; DROP TABLE users; --"
        user = db.create_user("yandex", value, value)
        self.assertEqual(db.get_user_by_provider("yandex", value)["id"], user["id"])
        self.assertIsNone(db.get_reading(value, self.save()))
        self.assertFalse(db.delete_reading(value, 1))

    def test_session_identity_is_loaded_without_login_endpoint(self):
        with self.app.test_request_context("/"):
            self.app.preprocess_request()
            self.assertIsNone(g.user)
        with self.app.test_request_context("/"):
            session["user_id"] = self.user["id"]
            self.app.preprocess_request()
            self.assertEqual(g.user["id"], self.user["id"])
        for value in (999999, "not-an-id", True):
            with self.app.test_request_context("/"):
                session["user_id"] = value
                self.app.preprocess_request()
                self.assertIsNone(g.user)
                self.assertNotIn("user_id", session)

    def test_configuration_security(self):
        self.assertTrue(self.app.config["SESSION_COOKIE_HTTPONLY"])
        self.assertEqual(self.app.config["SESSION_COOKIE_SAMESITE"], "Lax")
        with patch.dict(os.environ, {"APP_ENV": "production", "SECRET_KEY": ""}, clear=True):
            with self.assertRaises(RuntimeError):
                create_app(self.settings)
        import secrets
        key = secrets.token_hex(32)
        with patch.dict(os.environ, {"APP_ENV": "production", "SECRET_KEY": key}, clear=True):
            secure = create_app(self.settings)
            self.assertEqual(secure.config["SECRET_KEY"], key)
            self.assertTrue(secure.config["SESSION_COOKIE_SECURE"])
        with patch.dict(os.environ, {}, clear=True):
            local = create_app(self.settings)
            self.assertFalse(local.config["SESSION_COOKIE_SECURE"])

    def test_signed_cookie_and_flags(self):
        client = self.app.test_client()
        with client.session_transaction() as browser_session:
            browser_session["user_id"] = self.user["id"]
        cookie = client.get_cookie("session")
        self.assertTrue(cookie.http_only)
        self.assertEqual(cookie.same_site, "Lax")
        client.set_cookie("session", "tampered-cookie")
        with client:
            self.assertEqual(client.get("/").status_code, 200)
            self.assertIsNone(g.user)

    def test_unique_accounts_and_database_location(self):
        with self.assertRaises(sqlite3.IntegrityError), db.get_db() as connection:
            connection.execute("""
                INSERT INTO users (provider, provider_user_id, display_name, created_at, last_login_at)
                VALUES (?, ?, ?, ?, ?)
            """, ("yandex", "account-1", "duplicate", db.utc_now(), db.utc_now()))
        with self.assertRaises(ValueError):
            create_app({"DATABASE": str(Path(self.app.static_folder) / "private.sqlite3")})


if __name__ == "__main__":
    unittest.main()
