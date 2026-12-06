import secrets
import tempfile
import unittest
from pathlib import Path
from app import create_app
from arcana import ARCANA
import database

class WheelDemoTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.app = create_app({'TESTING': True, 'DATABASE': str(Path(temporary.name) / 'demo.db'), 'SECRET_KEY': secrets.token_hex(32)})
        self.client = self.app.test_client()

    def test_guest_cannot_open_demo(self):
        response = self.client.get('/magic/wheel-of-fortune-demo')
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.location, '/magic')

    def test_demo_is_isolated_and_does_not_save_a_reading(self):
        with self.app.app_context():
            user = database.create_user('yandex', 'demo-test', '', first_name='Мария')
        with self.client.session_transaction() as session:
            session['user_id'] = user['id']
        response = self.client.get('/magic/wheel-of-fortune-demo')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.headers['Cache-Control'], 'no-store')
        self.assertIn('Пропустить анимацию', response.text)
        self.assertIn('Толкование карты', response.text)
        self.assertIn('Визуальный прототип одной карты', response.text)
        self.assertIn('fallback-wheel', response.text)
        self.assertIn('Удача любит смелых.', response.text)
        self.assertIn('id="debug-panel"', response.text)
        self.assertIn('data-duration="32.7"', response.text)
        cues = ['Удар по домино', 'Столкновение костей', 'Кость запускает механизм',
                'Рычаг автомата', 'Колесо из вихря', 'Сборка фразы']
        positions = [response.text.index(cue) for cue in cues]
        self.assertEqual(positions, sorted(positions))
        self.assertNotIn('Этюд 01', response.text)
        self.assertNotIn('Поворот цикла', response.text)
        for resource in ('js/wheel-demo.js', 'js/wheel-story.js', 'js/wheel-ascii.js',
                         'js/wheel-mechanism.js', 'js/wheel-luck.js', 'images/wheel-demo/rws-wheel-1909.jpeg',
                         'images/wheel-demo/SOURCE.md', 'css/wheel-demo.css',
                         'vendor/three/three.module.min.js', 'vendor/three/LICENSE'):
            with self.client.get('/static/' + resource) as asset:
                self.assertEqual(asset.status_code, 200)
                self.assertTrue(asset.data)
        with self.app.app_context():
            self.assertEqual(database.get_db().execute('SELECT count(*) FROM readings').fetchone()[0], 0)
        self.assertNotIn('wheel-demo.js', self.client.get('/magic').text)
        self.assertNotIn('wheel-demo.js', self.client.get('/').text)
        self.assertEqual(self.client.post('/magic/wheel-of-fortune-demo').status_code, 405)

    def test_all_ready_demos_show_registry_details_in_final_order(self):
        with self.app.app_context():
            user = database.create_user('yandex', 'final-card-test', '')
        with self.client.session_transaction() as session:
            session['user_id'] = user['id']
        for key, card in ARCANA.items():
            if not card['animation_ready']:
                continue
            with self.subTest(card=key):
                response = self.client.get(f'/magic/{key}-demo')
                self.assertEqual(response.status_code, 200)
                final = response.text.split('<section id="final"', 1)[1].split('</section>', 1)[0]
                title = f"{card.get('roman', card['number'])} — {card['name']}"
                items = [card['final_phrase'], title, card['short'], 'Толкование карты',
                         'К раскладам', 'Посмотреть ещё раз']
                positions = [final.index(item) for item in items]
                self.assertEqual(positions, sorted(positions))
                self.assertNotIn(card['interpretation'].split('\n\n')[0], final)

    def test_debug_parameters_never_bypass_authentication(self):
        response = self.client.get('/magic/wheel-of-fortune-demo?debug=1&t=11.6&raw=1')
        self.assertEqual(response.status_code, 302)
        self.assertEqual(response.location, '/magic')
