import os
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

from app import create_app
from arcana import ANIMATION_RESOURCES, DECK
import database


class ProductionTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.db = Path(temp.name) / 'persistent' / 'tarot.sqlite3'
        self.env = {
            'APP_ENV': 'production', 'DATABASE_PATH': str(self.db),
            'SECRET_KEY': 'test-only-production-secret', 'AI_ENABLED': 'false',
            'YANDEX_CLIENT_ID': 'test-yandex',
            'YANDEX_REDIRECT_URI': 'https://tarot.example.org/auth/yandex/callback',
        }

    def create(self):
        with patch.dict(os.environ, self.env, clear=True):
            return create_app({'TESTING': True})

    def test_health_cookie_settings_and_production_debug_disabled(self):
        app = self.create()
        self.assertTrue(app.config['SESSION_COOKIE_SECURE'])
        self.assertTrue(app.config['SESSION_COOKIE_HTTPONLY'])
        self.assertEqual(app.config['SESSION_COOKIE_SAMESITE'], 'Lax')
        self.assertFalse(app.config['ANIMATION_DEBUG_ENABLED'])
        self.assertFalse(app.debug)
        with app.app_context():
            user = database.create_user('test', 'test', 'Test')
        with app.test_client() as client:
            health = client.get('/healthz')
            self.assertEqual(health.json, {'status':'ok'})
            self.assertEqual(health.headers['Cache-Control'], 'no-store')
            self.assertIn('max-age=', health.headers['Strict-Transport-Security'])
            with client.session_transaction() as session:
                session['user_id'] = user['id']
            self.assertEqual(client.get('/magic/hermit-demo').status_code, 404)
            self.assertEqual(client.get('/magic/hermit-demo/interpretation').status_code, 404)
        with self.create().app_context():
            self.assertEqual(database.get_user(user['id'])['display_name'], 'Test')

    def test_production_requires_https_callback_when_oauth_is_configured(self):
        self.env['YANDEX_REDIRECT_URI'] = 'http://localhost/auth/yandex/callback'
        with self.assertRaisesRegex(RuntimeError, 'HTTPS Yandex callback'):
            self.create()

    def test_all_deck_and_movie_assets_are_served(self):
        app = self.create()
        root = Path(app.static_folder)
        resources = {card['image'] for card in DECK.values()}
        resources.update(asset for paths in ANIMATION_RESOURCES.values() for asset in paths)
        resources.update(path.relative_to(root).as_posix() for path in (root / 'fonts').rglob('*.woff2'))
        resources.update(('css/fonts.css', 'css/tarot-reading.css', 'js/tarot-ai.js',
                          'js/tarot-fan.js', 'images/deck/back.webp'))
        with app.test_client() as client:
            for asset in resources:
                with self.subTest(asset=asset), client.head('/static/' + asset) as response:
                    self.assertEqual(response.status_code, 200)
