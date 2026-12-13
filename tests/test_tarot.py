import secrets
import sqlite3
import tempfile
import unittest
from pathlib import Path
from app import create_app
import database

class TarotTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.settings = dict(TESTING=True, DATABASE=str(Path(self.temp.name) / 'test.db'), SECRET_KEY=secrets.token_hex(32))
        self.app = create_app(self.settings)
        self.client = self.app.test_client()
        with self.app.app_context():
            self.user = database.create_user('yandex', '111', 'login.must.not.appear', first_name='Горбузова')
            self.other = database.create_user('yandex', '222', 'other-login')

    def login(self, user=None):
        with self.client.session_transaction() as session:
            session['user_id'] = (user or self.user)['id']
        self.client.get('/magic', follow_redirects=True)
        self.client.get('/magic')
        with self.client.session_transaction() as session:
            return session['logout_csrf']

    def test_guest_protection(self):
        for path in ('/magic/history', '/magic/setup/daily', '/magic/profile/name'):
            self.assertEqual(self.client.get(path).location, '/magic')
        self.assertEqual(self.client.post('/magic/profile/name', data={'name': 'Маша'}).location, '/magic')
        with self.client.get('/static/css/magic.css') as response:
            self.assertIn('magic-butterflies', response.text)

    def test_unconfirmed_provider_names_are_hidden(self):
        self.login()
        page = self.client.get('/magic').text
        self.assertIn('Добро пожаловать</h1>', page)
        self.assertIn('Как к тебе обращаться?', page)
        self.assertNotIn('Горбузова', page)
        self.assertNotIn('login.must.not.appear', page)
        self.login(self.other)
        page = self.client.get('/magic').text
        self.assertIn('Как к тебе обращаться?', page)
        self.assertNotIn('other-login', page)

    def test_edit_name_csrf_validation_and_owner(self):
        csrf = self.login()
        self.assertEqual(self.client.post('/magic/profile/name', data={'name': 'Маша'}).status_code, 400)
        for value in ('', ' ', 'x'*51, '<script>alert(1)</script>', 'email@example.ru', '123', 'А\x00', 'А\nБ'):
            self.assertEqual(self.client.post('/magic/profile/name', data={'name': value, 'csrf_token': csrf}).status_code, 400)
        result = self.client.post('/magic/profile/name', data={'name': '  Анна-Мария  ', 'csrf_token': csrf, 'user_id': self.other['id']})
        self.assertEqual(result.status_code, 302)
        self.assertIn('Добро пожаловать, Анна-Мария', self.client.get('/magic').text)
        with self.app.app_context():
            self.assertIsNone(database.get_user(self.other['id'])['preferred_name'])
            self.assertEqual(database.get_user(self.user['id'])['provider_user_id'], '111')

    def test_custom_name_survives_repeat_oauth_and_restart(self):
        with self.app.app_context():
            database.set_preferred_name(self.user['id'], 'Маша')
            again = database.create_user('yandex', '111', 'new-login', first_name='Мария')
            self.assertEqual(database.greeting_name(again), 'Маша')
        fresh = create_app(self.settings)
        with fresh.app_context():
            self.assertEqual(database.greeting_name(database.get_user(self.user['id'])), 'Маша')
            self.assertEqual(database.get_db().execute('SELECT count(*) FROM users').fetchone()[0], 2)

    def test_additive_migration_keeps_legacy_data(self):
        filename = str(Path(self.temp.name) / 'old.db')
        with sqlite3.connect(filename) as connection:
            connection.execute('CREATE TABLE users (id INTEGER PRIMARY KEY, provider TEXT, provider_user_id TEXT, display_name TEXT, avatar_url TEXT, created_at TEXT, last_login_at TEXT, UNIQUE(provider, provider_user_id))')
            connection.execute("INSERT INTO users VALUES (7, 'yandex', 'old', 'old-login', NULL, 'date', 'date')")
        connection.close()
        migrated = create_app({**self.settings, 'DATABASE': filename})
        with migrated.app_context():
            database.init_db()
            row = database.get_user(7)
            self.assertEqual(row['display_name'], 'old-login')
            self.assertIsNone(row['preferred_name'])
            self.assertIsNone(row['first_name'])

    def test_categories_and_setup_parameters(self):
        self.login()
        home = self.client.get('/magic').text
        self.assertEqual(home.count('class="spread-card"'), 4)
        self.assertNotIn('Настроить расклад', home)
        self.assertNotIn('card-action', home)
        for key in ('daily', 'period', 'detailed', 'custom'):
            page = self.client.get('/magic/setup/' + key)
            self.assertEqual(page.status_code, 200)
            self.assertIn('Выбрать карты', page.text)
            self.assertIn('name="allow_reversed"', page.text)
            self.assertIn('name="topic"', page.text)
        daily = self.client.get('/magic/setup/daily').text
        self.assertIn('<textarea', daily)
        self.assertNotIn('name="count"', daily)
        period = self.client.get('/magic/setup/period').text
        self.assertIn('name="count"', period)
        self.assertIn('name="period"', period)
        self.assertEqual(self.client.get('/magic/setup/question').location, '/magic/setup/detailed')
        question = self.client.get('/magic/setup/detailed').text
        self.assertNotIn('name="period"', question)
        self.assertIn('maxlength="1000" required', question)
        self.assertEqual(self.client.get('/magic/setup/unknown').status_code, 404)
        self.assertEqual(self.client.post('/magic/setup/daily').status_code, 400)
        with self.app.app_context():
            self.assertEqual(database.get_db().execute('SELECT count(*) FROM readings').fetchone()[0], 0)

    def test_history_and_logout(self):
        csrf = self.login()
        page = self.client.get('/magic/history')
        self.assertIn('У тебя пока нет сохранённых раскладов', page.text)
        self.assertEqual(page.headers['Cache-Control'], 'no-store')
        self.assertEqual(self.client.post('/auth/logout', data={'csrf_token': csrf}).status_code, 302)
        self.assertEqual(self.client.get('/magic/history').location, '/magic')
