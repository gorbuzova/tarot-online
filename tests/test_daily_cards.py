import secrets
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch
from urllib.parse import parse_qs, urlsplit

from app import create_app
import database
import daily_cards
from arcana import ANIMATION_RESOURCES, ARCANA, ready_arcana, spread_arcana


class DailyCardsTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.settings = {'TESTING': True, 'DATABASE': str(Path(temporary.name) / 'cards.db'),
                         'SECRET_KEY': secrets.token_hex(32), 'OAUTH_STABLE_SECRET': True,
                         'YANDEX_CLIENT_ID': 'test-client', 'YANDEX_CLIENT_SECRET': secrets.token_hex(32),
                         'YANDEX_REDIRECT_URI': 'http://127.0.0.1:5000/auth/yandex/callback'}
        self.app = create_app(self.settings)
        self.client = self.app.test_client()
        self.now = datetime(2026, 12, 4, 23, 45, tzinfo=timezone.utc)
        with self.app.app_context():
            self.user = database.create_user('yandex', '111', '', first_name='Мария')
            self.other = database.create_user('yandex', '222', '')

    def issue(self, moment, user_id=None):
        with self.app.app_context(), patch('daily_cards.now_utc', return_value=moment):
            return dict(daily_cards.get_or_issue_card(user_id or self.user['id']))

    def login_session(self, user=None):
        with self.client.session_transaction() as browser_session:
            browser_session['user_id'] = (user or self.user)['id']

    def oauth(self, moment):
        query = parse_qs(urlsplit(self.client.get('/auth/yandex/login').location).query)
        with patch('daily_cards.now_utc', return_value=moment), patch('auth.request_json', side_effect=[
            {'access_token': 'mock-token', 'token_type': 'bearer'},
            {'client_id': 'test-client', 'id': '111', 'first_name': 'Мария'}]):
            return self.client.get('/auth/yandex/callback', query_string={'state': query['state'][0], 'code': 'mock-code'})

    def test_sliding_24_hours_and_exact_boundary(self):
        first = self.issue(self.now)
        midnight = self.issue(self.now + timedelta(minutes=30))
        self.assertEqual(first, midnight)
        self.assertEqual(first, self.issue(self.now + timedelta(hours=23, minutes=59)))
        self.assertEqual(first, self.issue(self.now + timedelta(hours=24, microseconds=-1)))
        with patch('daily_cards.secrets.choice', side_effect=lambda options: options[0]) as choose:
            second = self.issue(self.now + timedelta(hours=24))
        self.assertNotEqual(first['id'], second['id'])
        self.assertNotEqual(first['arcana_id'], second['arcana_id'])
        self.assertNotIn(ARCANA[first['arcana_id']], choose.call_args.args[0])
        self.assertEqual(second['received_at'], (self.now + timedelta(hours=24)).isoformat(timespec='microseconds'))
        with self.app.app_context():
            history = daily_cards.award_history(self.user['id'])
            self.assertEqual(len(history), 2)
            self.assertEqual(history[1]['received_at'], first['received_at'])

    def test_persistence_and_separate_accounts(self):
        first = self.issue(self.now)
        other = self.issue(self.now, self.other['id'])
        self.assertNotEqual(first['id'], other['id'])
        fresh = create_app(self.settings)
        with fresh.app_context(), patch('daily_cards.now_utc', return_value=self.now + timedelta(hours=1)):
            self.assertEqual(daily_cards.get_or_issue_card(self.user['id'])['id'], first['id'])
            self.assertIsNone(daily_cards.get_award(self.other['id'], first['id']))
            database.init_db()
            self.assertEqual(len(daily_cards.award_history(self.user['id'])), 1)

    def test_parallel_requests_make_one_award_per_interval(self):
        def parallel(moment):
            barrier = threading.Barrier(6)
            def run(_):
                with self.app.app_context():
                    barrier.wait(timeout=10)
                    return daily_cards.get_or_issue_card(self.user['id'])['id']
            with patch('daily_cards.now_utc', return_value=moment), ThreadPoolExecutor(max_workers=6) as pool:
                return list(pool.map(run, range(6)))
        ids = parallel(self.now)
        self.assertEqual(len(set(ids)), 1)
        new_ids = parallel(self.now + timedelta(hours=24))
        self.assertEqual(len(set(new_ids)), 1)
        self.assertNotEqual(ids[0], new_ids[0])
        with self.app.app_context(): self.assertEqual(len(daily_cards.award_history(self.user['id'])), 2)

    def test_only_resource_ready_cards_and_atomic_rollback(self):
        with self.app.app_context():
            self.assertEqual([x['id'] for x in ready_arcana(self.app.static_folder)],
                             ['wheel-of-fortune', 'tower', 'moon', 'fool', 'lovers', 'sun', 'star', 'magician', 'strength', 'justice', 'hermit', 'devil', 'temperance', 'judgement', 'chariot', 'hanged-man', 'empress', 'high-priestess'])
            with patch.dict(ANIMATION_RESOURCES, {'moon': (*ANIMATION_RESOURCES['moon'], 'js/missing-moon.js')}):
                self.assertEqual([x['id'] for x in ready_arcana(self.app.static_folder)],
                                 ['wheel-of-fortune', 'tower', 'fool', 'lovers', 'sun', 'star', 'magician', 'strength', 'justice', 'hermit', 'devil', 'temperance', 'judgement', 'chariot', 'hanged-man', 'empress', 'high-priestess'])
            with patch('daily_cards.ready_arcana', return_value=[]), self.assertRaises(ValueError):
                daily_cards.get_or_issue_card(self.user['id'])
            self.assertEqual(len(daily_cards.award_history(self.user['id'])), 0)
        self.assertTrue(self.issue(self.now)['id'])

    def test_real_callback_flow_autoplay_refresh_and_repeat_login(self):
        response = self.oauth(self.now)
        self.assertRegex(response.location, r'^/magic/cards/\d+/animation$')
        page = self.client.get(response.location).text
        self.assertIn('data-autoplay="true"', page)
        self.assertIn('Толкование карты', page)
        self.assertIn('data-autoplay="false"', self.client.get(response.location).text)
        with patch('daily_cards.now_utc', return_value=self.now):
            self.assertEqual(self.client.get('/magic').status_code, 200)
        with self.client.session_transaction() as s:self.assertNotIn('animation_pending', s)
        second = self.oauth(self.now + timedelta(hours=1))
        self.assertEqual(second.location, '/magic')
        expired = self.oauth(self.now + timedelta(hours=24))
        self.assertNotEqual(expired.location, response.location)
        with self.app.app_context():
            records = daily_cards.award_history(self.user['id'])
            self.assertEqual(len(records), 2)
            self.assertEqual(records[1]['received_at'], self.now.isoformat(timespec='microseconds'))

    def test_active_sessions_across_devices_rotate_once_after_48_hours(self):
        self.assertEqual(self.client.get('/magic/start').location, '/magic')
        self.login_session()
        device = self.app.test_client()
        with device.session_transaction() as browser_session:
            browser_session['user_id'] = self.user['id']
        with patch('daily_cards.now_utc', return_value=self.now):
            initial = self.client.get('/magic')
            self.assertRegex(initial.location, r'^/magic/cards/\d+/animation$')
            self.assertEqual(device.get('/magic').status_code, 200)
        later = self.now + timedelta(hours=48)
        with patch('daily_cards.now_utc', return_value=later):
            self.assertEqual(device.get('/magic/setup/daily').status_code, 200)
            renewed = device.get('/magic')
            self.assertNotEqual(renewed.location, initial.location)
            self.assertIn('data-autoplay="true"', device.get(renewed.location).text)
            self.assertEqual(self.client.get('/magic').status_code, 200)
            self.assertEqual(self.client.get('/magic/start').location, renewed.location)
        with self.app.app_context():
            current, previous = daily_cards.award_history(self.user['id'])
            self.assertNotEqual(current['arcana_id'], previous['arcana_id'])
            self.assertEqual(datetime.fromisoformat(current['received_at']), later)
            self.assertEqual(datetime.fromisoformat(previous['received_at']), self.now)

    def test_parallel_tabs_only_one_automatic_playback(self):
        self.issue(self.now)
        barrier = threading.Barrier(6)

        def visit(_):
            with self.app.test_client() as tab:
                with tab.session_transaction() as browser_session:
                    browser_session['user_id'] = self.user['id']
                barrier.wait(timeout=10)
                return tab.get('/magic').status_code

        with patch('daily_cards.now_utc', return_value=self.now + timedelta(hours=24)), \
                ThreadPoolExecutor(max_workers=6) as pool:
            self.assertEqual(sorted(pool.map(visit, range(6))), [200] * 5 + [302])
        with self.app.app_context():
            self.assertEqual(len(daily_cards.award_history(self.user['id'])), 2)

    def test_history_buttons_ownership_and_no_get_issuance(self):
        first = self.issue(self.now)
        animation = f"/magic/cards/{first['id']}/animation"
        interpretation = f"/magic/cards/{first['id']}/interpretation"
        self.assertEqual(self.client.get(animation).location, '/magic')
        self.assertEqual(self.client.get(interpretation).location, '/magic')
        self.login_session(self.other)
        self.assertEqual(self.client.get(animation).status_code, 404)
        self.assertEqual(self.client.get(interpretation).status_code, 404)
        self.login_session()
        for path in (animation, interpretation, '/magic/history', '/magic/wheel-of-fortune-demo'):
            self.assertEqual(self.client.get(path).status_code, 200)
        self.assertIn(ARCANA[first['arcana_id']]['name'], self.client.get(interpretation).text)
        self.assertIn(first['received_at'][:19].replace('T', ' '), self.client.get('/magic/history').text)
        self.assertIn('data-autoplay="false"', self.client.get(animation).text)
        self.app.config['ANIMATION_DEBUG_ENABLED'] = False
        self.assertIn('data-debug-enabled="false"', self.client.get(animation + '?debug=1').text)
        with self.app.app_context():
            self.assertEqual(len(daily_cards.award_history(self.user['id'])), 1)
            self.assertEqual(database.get_db().execute('SELECT count(*) FROM readings').fetchone()[0], 0)

    def test_daily_setup_offers_saved_card_and_independent_draw(self):
        award = self.issue(self.now)
        self.login_session()
        with patch('daily_cards.now_utc', return_value=self.now):
            daily = self.client.get('/magic/setup/daily').text
        self.assertIn(f"/magic/cards/{award['id']}/interpretation", daily)
        with patch('daily_cards.now_utc', return_value=self.now + timedelta(hours=24)):
            self.assertNotIn('Открыть приветственную карту дня', self.client.get('/magic/setup/daily').text)
        with self.client.session_transaction() as browser_session:
            csrf = browser_session['logout_csrf']
        with patch('readings.secrets.SystemRandom.sample', return_value=list(range(16, 28))):
            deal = self.client.post('/magic/setup/daily', data={'topic': 'general', 'csrf_token': csrf})
        draw = self.client.post(deal.location + '/confirm', data={'csrf_token': csrf, 'positions': '1'})
        self.assertEqual(draw.status_code, 303)
        self.assertIn('Башня', self.client.get(draw.location).text)
        with self.app.app_context():
            self.assertEqual(dict(daily_cards.latest_award(self.user['id'])), award)
        self.login_session(self.other)
        self.assertEqual(self.client.get(draw.location).status_code, 404)

    def test_tower_can_follow_an_expired_wheel_and_uses_its_own_movie(self):
        with patch('daily_cards.secrets.choice', side_effect=lambda candidates: candidates[0]):
            first = self.issue(self.now)
        with patch('daily_cards.secrets.choice', side_effect=lambda candidates: candidates[0]) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=1)), first)
            choose.assert_not_called()
            second = self.issue(self.now + timedelta(hours=24))
        self.assertEqual([c['id'] for c in choose.call_args.args[0]],
                         ['tower', 'moon', 'fool', 'lovers', 'sun', 'star', 'magician', 'strength', 'justice', 'hermit', 'devil', 'temperance', 'judgement', 'chariot'])
        self.assertEqual(second['arcana_id'], 'tower')
        self.login_session()
        animation = self.client.get(f"/magic/cards/{second['id']}/animation").text
        self.assertIn('/static/js/tower-story.js', animation)
        self.assertIn('data-duration="25"', animation)
        self.assertIn('Не бойся начать заново.', animation)
        history = self.client.get('/magic/history').text
        self.assertIn('Башня', history)
        self.assertIn('Колесо Фортуны', history)

    def test_replay_link_autoplays_the_owned_card_once(self):
        award = self.issue(self.now)
        path = f"/magic/cards/{award['id']}"
        self.login_session(self.other)
        self.assertEqual(self.client.get(path + '/replay').status_code, 404)
        self.login_session()
        for page in (path + '/interpretation', '/magic/history'):
            self.assertIn(f'href="{path}/replay"', self.client.get(page).text)
        playback = self.client.get(path + '/replay', follow_redirects=True)
        self.assertIn('data-autoplay="true"', playback.text)
        self.assertIn('data-autoplay="false"', self.client.get(path + '/animation').text)
        with self.app.app_context():
            self.assertEqual(dict(daily_cards.latest_award(self.user['id'])), award)

    def test_moon_uses_its_own_movie_and_keeps_the_24_hour_window(self):
        with patch('daily_cards.secrets.choice', return_value=ARCANA['tower']):
            first = self.issue(self.now)
        with patch('daily_cards.secrets.choice', return_value=ARCANA['moon']) as choice:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), first)
            choice.assert_not_called()
            moon = self.issue(self.now + timedelta(hours=24))
            self.assertEqual(self.issue(self.now + timedelta(hours=25)), moon)
            choice.assert_called_once()
        self.assertEqual(moon['arcana_id'], 'moon')
        self.login_session()
        path = f"/magic/cards/{moon['id']}"
        movie = self.client.get(path + '/replay', follow_redirects=True)
        self.assertIn('data-autoplay="true"', movie.text)
        self.assertIn('data-duration="30"', movie.text)
        self.assertIn('/static/js/moon-story.js', movie.text)
        self.assertIn('Не всё то, чем кажется.', movie.text)
        self.assertIn(f'href="{path}/interpretation"', movie.text)
        with self.app.app_context():
            self.assertEqual([award['arcana_id'] for award in daily_cards.award_history(self.user['id'])], ['moon', 'tower'])

    def test_demos_do_not_issue_cards_and_have_separate_meanings(self):
        self.assertEqual(self.client.get('/magic/tower-demo').location, '/magic')
        self.assertEqual(self.client.get('/magic/moon-demo').location, '/magic')
        self.assertEqual(self.client.get('/magic/fool-demo').location, '/magic')
        self.assertEqual(self.client.get('/magic/lovers-demo').location, '/magic')
        self.login_session()
        demo = self.client.get('/magic/tower-demo').text
        self.assertIn('/magic/tower-demo/interpretation', demo)
        self.assertIn('data-autoplay="true"', demo)
        moon = self.client.get('/magic/moon-demo')
        self.assertIn('/magic/moon-demo/interpretation', moon.text)
        self.assertIn('/static/js/moon-story.js', moon.text)
        self.assertIn('Космическая воронка', moon.text)
        self.assertEqual(self.client.get('/magic/unknown-demo').status_code, 404)
        fool = self.client.get('/magic/fool-demo')
        self.assertIn('/static/js/fool-story.js', fool.text)
        self.assertIn('/magic/fool-demo/interpretation', fool.text)
        self.assertIn('Мёртвая петля', fool.text)
        self.assertIn('Всё только начинается.', fool.text)
        lovers = self.client.get('/magic/lovers-demo')
        self.assertIn('/static/js/lovers-story.js', lovers.text)
        self.assertIn('/magic/lovers-demo/interpretation', lovers.text)
        self.assertIn('Прикосновение', lovers.text)
        self.assertIn('Выбирай сердцем.', lovers.text)
        self.assertLessEqual(ARCANA['lovers']['duration'], 25)
        self.assertIn(f'data-duration="{ARCANA["lovers"]["duration"]}"', lovers.text)
        for key in ('tower', 'wheel-of-fortune', 'moon', 'fool', 'lovers', 'sun', 'star', 'magician', 'strength', 'justice', 'hermit'):
            path = f'/magic/{key}-demo'
            page = self.client.get(path + '/interpretation').text
            card = ARCANA[key]
            self.assertIn(f"{card['roman']}. {card['name']}", page)
            self.assertIn(card['short'], page)
            self.assertIn(f'href="{path}"', page)
            self.assertLess(page.index('Смысл карты'), page.index('Подробное толкование'))
        with self.app.app_context():
            self.assertEqual(daily_cards.award_history(self.user['id']), [])

    def test_fool_can_be_the_next_welcome_card_after_expiry(self):
        with patch('daily_cards.secrets.choice', return_value=ARCANA['moon']):
            first = self.issue(self.now)
        with patch('daily_cards.secrets.choice',
                   side_effect=lambda candidates: next(card for card in candidates if card['id'] == 'fool')) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), first)
            choose.assert_not_called()
            callback = self.oauth(self.now + timedelta(hours=24))
        self.assertEqual([card['id'] for card in choose.call_args.args[0]],
                         ['wheel-of-fortune', 'tower', 'fool', 'lovers', 'sun', 'star', 'magician', 'strength', 'justice', 'hermit', 'devil', 'temperance', 'judgement', 'chariot'])
        film = self.client.get(callback.location)
        self.assertIn('/static/js/fool-story.js', film.text)
        self.assertIn('data-autoplay="true"', film.text)
        with self.app.app_context():
            saved = daily_cards.award_history(self.user['id'])
            self.assertEqual([card['arcana_id'] for card in saved], ['fool', 'moon'])
            self.assertEqual(dict(saved[1]), first)

    def test_welcome_readiness_and_spread_eligibility_are_independent(self):
        self.login_session()
        self.client.get('/magic/setup/daily')
        with self.client.session_transaction() as browser_session:
            csrf = browser_session['logout_csrf']
        with patch.dict(ARCANA['fool'], {'welcome_enabled': False}):
            with patch('daily_cards.secrets.choice', side_effect=lambda options: options[0]) as choose:
                self.issue(self.now)
            self.assertNotIn(ARCANA['fool'], choose.call_args.args[0])
            self.assertIn(ARCANA['fool'], ready_arcana(self.app.static_folder))
        with patch.dict(ARCANA['fool'], {'animation_ready': False, 'welcome_enabled': False}):
            self.assertNotIn(ARCANA['fool'], ready_arcana(self.app.static_folder))
            self.assertIn(ARCANA['fool'], spread_arcana(self.app.static_folder))
            with patch('readings.secrets.SystemRandom.sample', side_effect=lambda pool, count: sorted(pool)[:count]) as sample:
                deal = self.client.post('/magic/setup/daily', data={'topic': 'general', 'csrf_token': csrf})
            self.assertIn(0, sample.call_args.args[0])
            self.assertEqual(deal.status_code, 303)
            draw = self.client.post(deal.location + '/confirm', data={'csrf_token': csrf, 'positions': '1'})
            self.assertIn('Шут', self.client.get(draw.location).text)
            with self.app.app_context():
                saved = database.get_db().execute('SELECT card_id FROM reading_cards').fetchone()
                self.assertEqual(saved['card_id'], 0)
        with patch.dict(ARCANA['fool'], {'available_for_spreads': False}):
            self.assertNotIn(ARCANA['fool'], spread_arcana(self.app.static_folder))
            self.assertIn(ARCANA['fool'], ready_arcana(self.app.static_folder))

    def test_lovers_can_be_awarded_after_the_previous_card_expires(self):
        with patch('daily_cards.secrets.choice', return_value=ARCANA['fool']):
            previous = self.issue(self.now)
        with patch('daily_cards.secrets.choice', side_effect=lambda cards: next(card for card in cards if card['id'] == 'lovers')) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), previous)
            choose.assert_not_called()
            callback = self.oauth(self.now + timedelta(hours=24))
        self.assertEqual([card['id'] for card in choose.call_args.args[0]],
                         ['wheel-of-fortune', 'tower', 'moon', 'lovers', 'sun', 'star', 'magician', 'strength', 'justice', 'hermit', 'devil', 'temperance', 'judgement', 'chariot'])
        movie = self.client.get(callback.location)
        self.assertIn('/static/js/lovers-story.js', movie.text)
        self.assertIn('data-autoplay="true"', movie.text)
        with self.app.app_context():
            saved = daily_cards.award_history(self.user['id'])
            self.assertEqual([card['arcana_id'] for card in saved], ['lovers', 'fool'])
            self.assertEqual(dict(saved[1]), previous)

    def test_sun_demo_and_welcome_offer(self):
        path = '/magic/sun-demo'
        self.assertEqual(self.client.get(path).location, '/magic')
        self.login_session()
        demo = self.client.get(path)
        self.assertEqual(demo.status_code, 200)
        self.assertIn('/static/js/sun-story.js', demo.text)
        self.assertIn('Капля росы', demo.text)
        self.assertIn('XIX — Солнце', demo.text)
        self.assertIn(ARCANA['sun']['short'], demo.text)
        self.assertLessEqual(ARCANA['sun']['duration'] + .455, 25)
        with self.app.app_context():
            self.assertEqual(daily_cards.award_history(self.user['id']), [])
        with patch('daily_cards.secrets.choice', return_value=ARCANA['tower']):
            original = self.issue(self.now)
        with patch('daily_cards.secrets.choice',
                   side_effect=lambda cards: next(card for card in cards if card['id'] == 'sun')) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), original)
            choose.assert_not_called()
            self.assertEqual(self.issue(self.now + timedelta(hours=24))['arcana_id'], 'sun')
        self.assertEqual([card['id'] for card in choose.call_args.args[0]].count('sun'), 1)
        with self.app.app_context():
            self.assertEqual([card['arcana_id'] for card in daily_cards.award_history(self.user['id'])],
                             ['sun', 'tower'])

    def test_star_demo_does_not_award_and_star_is_available_after_expiry(self):
        path = '/magic/star-demo'
        self.assertEqual(self.client.get(path).location, '/magic')
        self.login_session()
        demo = self.client.get(path)
        self.assertEqual(demo.status_code, 200)
        for text in ('/static/js/star-story.js', 'Корона всплеска', 'XVII — Звезда',
                     'Даже в темноте есть свет.', ARCANA['star']['short']):
            self.assertIn(text, demo.text)
        self.assertLessEqual(ARCANA['star']['duration'] + .455, 25)
        with self.app.app_context():
            self.assertEqual(daily_cards.award_history(self.user['id']), [])
        with patch('daily_cards.secrets.choice', return_value=ARCANA['sun']):
            previous = self.issue(self.now)
        with patch('daily_cards.secrets.choice',
                   side_effect=lambda cards: next(card for card in cards if card['id'] == 'star')) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), previous)
            choose.assert_not_called()
            self.assertEqual(self.issue(self.now + timedelta(hours=24))['arcana_id'], 'star')
        self.assertEqual([card['id'] for card in choose.call_args.args[0]].count('star'), 1)
        with self.app.app_context():
            history = daily_cards.award_history(self.user['id'])
            self.assertEqual([card['arcana_id'] for card in history], ['star', 'sun'])
            self.assertEqual(dict(history[1]), previous)

    def test_magician_demo_is_read_only_and_has_an_interpretation(self):
        path = '/magic/magician-demo'
        self.assertEqual(self.client.get(path).location, '/magic')
        self.login_session()
        with patch('daily_cards.secrets.choice', return_value=ARCANA['star']):
            previous = self.issue(self.now)
        demo = self.client.get(path)
        self.assertEqual(demo.status_code, 200)
        for text in ('/static/js/magician-story.js', 'Из карты в мастерскую', 'Знак бесконечности',
                     'I — Маг', 'Всё в твоих руках.', ARCANA['magician']['short']):
            self.assertIn(text, demo.text)
        self.assertIn(f'{path}/interpretation', demo.text)
        interpretation = self.client.get(f'{path}/interpretation')
        self.assertEqual(interpretation.status_code, 200)
        self.assertIn('Четыре предмета на классической иллюстрации Мага', interpretation.text)
        self.assertLessEqual(ARCANA['magician']['duration'] + .455, 25)
        with self.app.app_context():
            history = daily_cards.award_history(self.user['id'])
            self.assertEqual([dict(card) for card in history], [previous])

    def test_magician_enters_the_welcome_draw_once_after_expiry(self):
        with patch('daily_cards.secrets.choice', return_value=ARCANA['sun']):
            previous = self.issue(self.now)
        with patch('daily_cards.secrets.choice',
                   side_effect=lambda cards: next(card for card in cards if card['id'] == 'magician')) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), previous)
            choose.assert_not_called()
            self.assertEqual(self.issue(self.now + timedelta(hours=24))['arcana_id'], 'magician')
        candidates = [card['id'] for card in choose.call_args.args[0]]
        self.assertEqual(len(candidates), len(set(candidates)))
        self.assertEqual(candidates.count('magician'), 1)
        with self.app.app_context():
            history = daily_cards.award_history(self.user['id'])
            self.assertEqual([card['arcana_id'] for card in history], ['magician', 'sun'])
            self.assertEqual(dict(history[1]), previous)

    def test_strength_demo_uses_registered_assets_and_preserves_the_award(self):
        path = '/magic/strength-demo'
        self.assertEqual(self.client.get(path).location, '/magic')
        self.login_session()
        with patch('daily_cards.secrets.choice', return_value=ARCANA['magician']):
            previous = self.issue(self.now)
        demo = self.client.get(path)
        self.assertEqual(demo.status_code, 200)
        for text in ('/static/js/strength-story.js', 'Огненное дыхание', 'Дракон и жемчужина',
                     'VIII — Сила', 'Истинная сила — в самообладании.', ARCANA['strength']['short']):
            self.assertIn(text, demo.text)
        self.assertIn(f'{path}/interpretation', demo.text)
        interpretation = self.client.get(f'{path}/interpretation')
        self.assertEqual(interpretation.status_code, 200)
        self.assertIn('направлять собственную энергию осознанно', interpretation.text)
        self.assertLessEqual(ARCANA['strength']['duration'] + .455, 25)
        with self.app.app_context():
            self.assertEqual([dict(row) for row in daily_cards.award_history(self.user['id'])], [previous])

    def test_strength_is_a_single_candidate_and_awards_once_after_expiry(self):
        with patch('daily_cards.secrets.choice', return_value=ARCANA['moon']):
            previous = self.issue(self.now)
        with patch('daily_cards.secrets.choice',
                   side_effect=lambda cards: next(card for card in cards if card['id'] == 'strength')) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), previous)
            choose.assert_not_called()
            awarded = self.issue(self.now + timedelta(hours=24))
            self.assertEqual(awarded['arcana_id'], 'strength')
            self.assertEqual(self.issue(self.now + timedelta(hours=25)), awarded)
            self.assertEqual(choose.call_count, 1)
        pool = [card['id'] for card in choose.call_args.args[0]]
        self.assertEqual(len(pool), len(set(pool)))
        self.assertEqual(pool.count('strength'), 1)
        with self.app.app_context():
            history = daily_cards.award_history(self.user['id'])
            self.assertEqual([row['arcana_id'] for row in history], ['strength', 'moon'])
            self.assertEqual(dict(history[1]), previous)

    def test_justice_demo_has_its_interpretation_and_preserves_a_prior_award(self):
        path = '/magic/justice-demo'
        self.assertEqual(self.client.get(path).location, '/magic')
        self.login_session()
        with patch('daily_cards.secrets.choice', return_value=ARCANA['strength']):
            previous = self.issue(self.now)
        demo = self.client.get(path)
        self.assertEqual(demo.status_code, 200)
        for text in ('/static/js/justice-story.js', 'Первый груз', 'Второй груз', 'Мост соединяется',
                     'XI — Справедливость', 'У всего есть последствия.', ARCANA['justice']['short']):
            self.assertIn(text, demo.text)
        self.assertIn(f'{path}/interpretation', demo.text)
        interpretation = self.client.get(f'{path}/interpretation')
        self.assertEqual(interpretation.status_code, 200)
        self.assertIn('различать факты и личные предположения', interpretation.text)
        self.assertLessEqual(ARCANA['justice']['duration'] + .455, 25)
        with self.app.app_context():
            self.assertEqual([dict(row) for row in daily_cards.award_history(self.user['id'])], [previous])

    def test_justice_is_available_once_in_the_welcome_pool_after_expiry(self):
        with patch('daily_cards.secrets.choice', return_value=ARCANA['moon']):
            previous = self.issue(self.now)
        with patch('daily_cards.secrets.choice',
                   side_effect=lambda cards: next(card for card in cards if card['id'] == 'justice')) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), previous)
            choose.assert_not_called()
            new = self.issue(self.now + timedelta(hours=24))
            self.assertEqual(new['arcana_id'], 'justice')
            self.assertEqual(self.issue(self.now + timedelta(hours=25)), new)
            choose.assert_called_once()
        pool = [card['id'] for card in choose.call_args.args[0]]
        self.assertEqual(len(pool), len(set(pool)))
        self.assertEqual(pool.count('justice'), 1)
        with self.app.app_context():
            history = daily_cards.award_history(self.user['id'])
            self.assertEqual([row['arcana_id'] for row in history], ['justice', 'moon'])
            self.assertEqual(dict(history[1]), previous)

    def test_hermit_demo_shows_its_story_and_preserves_a_prior_award(self):
        path = '/magic/hermit-demo'
        self.assertEqual(self.client.get(path).location, '/magic')
        self.login_session()
        with patch('daily_cards.secrets.choice', return_value=ARCANA['justice']):
            previous = self.issue(self.now)
        demo = self.client.get(path)
        self.assertEqual(demo.status_code, 200)
        for text in ('/static/js/hermit-story.js', 'Фонарь в сумерках', 'Тропа в свете фонаря',
                     'Весь пройденный путь', 'IX — Отшельник', 'Услышь себя.', ARCANA['hermit']['short']):
            self.assertIn(text, demo.text)
        self.assertIn(f'{path}/interpretation', demo.text)
        page = self.client.get(f'{path}/interpretation')
        self.assertEqual(page.status_code, 200)
        self.assertIn('Фонарь Отшельника символизирует внутреннюю мудрость', page.text)
        self.assertLessEqual(ARCANA['hermit']['duration'] + .455, 25)
        with self.app.app_context():
            self.assertEqual([dict(row) for row in daily_cards.award_history(self.user['id'])], [previous])

    def test_hermit_is_available_once_in_the_welcome_pool_after_expiry(self):
        with patch('daily_cards.secrets.choice', return_value=ARCANA['moon']):
            previous = self.issue(self.now)
        with patch('daily_cards.secrets.choice',
                   side_effect=lambda cards: next(card for card in cards if card['id'] == 'hermit')) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), previous)
            choose.assert_not_called()
            awarded = self.issue(self.now + timedelta(hours=24))
            self.assertEqual(awarded['arcana_id'], 'hermit')
            self.assertEqual(self.issue(self.now + timedelta(hours=25)), awarded)
            choose.assert_called_once()
        pool = [card['id'] for card in choose.call_args.args[0]]
        self.assertEqual(len(pool), len(set(pool)))
        self.assertEqual(pool.count('hermit'), 1)
        with self.app.app_context():
            history = daily_cards.award_history(self.user['id'])
            self.assertEqual([row['arcana_id'] for row in history], ['hermit', 'moon'])
            self.assertEqual(dict(history[1]), previous)

    def test_chariot_uses_the_shared_gallery_and_local_debug_routes(self):
        self.login_session()
        card = ARCANA['chariot']
        self.assertIn(card, ready_arcana(self.app.static_folder))
        self.assertTrue(card['welcome_enabled'])
        self.assertLessEqual(card['duration'] + .455, 25)
        self.assertIn('href="/magic/animations/chariot"', self.client.get('/magic/animations').text)
        demo = self.client.get('/magic/chariot-demo?debug=1')
        self.assertEqual(demo.status_code, 200)
        for value in ('/static/js/chariot-story.js', '/static/images/deck/major-07.jpeg',
                      'Паруса меняют угол', 'data-debug-enabled="true"'):
            self.assertIn(value, demo.text)
        with patch.dict(self.app.config, PRODUCTION=True):
            self.assertEqual(self.client.get('/magic/chariot-demo').status_code, 404)
            gallery = self.client.get('/magic/animations/chariot')
            self.assertEqual(gallery.status_code, 200)
            self.assertIn('Держи свой курс.', gallery.text)
            self.assertEqual(self.client.get('/magic/animations/chariot/interpretation').status_code, 200)

    def test_judgement_has_gallery_playback_and_a_local_debug_route(self):
        self.login_session()
        card = ARCANA['judgement']
        self.assertIn(card, ready_arcana(self.app.static_folder))
        self.assertTrue(card['welcome_enabled'])
        self.assertLessEqual(card['duration'] + .455, 25)
        self.assertIn('href="/magic/animations/judgement"', self.client.get('/magic/animations').text)
        demo = self.client.get('/magic/judgement-demo?debug=1')
        self.assertEqual(demo.status_code, 200)
        for value in ('/static/js/judgement-story.js', '/static/images/deck/major-20.jpeg',
                      'Ставни открываются', 'Второй удар', 'data-debug-enabled="true"'):
            self.assertIn(value, demo.text)
        with patch.dict(self.app.config, PRODUCTION=True):
            self.assertEqual(self.client.get('/magic/judgement-demo').status_code, 404)
            gallery = self.client.get('/magic/animations/judgement')
            self.assertEqual(gallery.status_code, 200)
            for value in ('/static/js/judgement-story.js', 'Услышь, что зовёт тебя дальше.',
                          'XX — Суд', 'data-debug-enabled="false"'):
                self.assertIn(value, gallery.text)
            self.assertEqual(self.client.get('/magic/animations/judgement/interpretation').status_code, 200)

    def test_temperance_has_a_complete_gallery_story_and_a_local_debug_route(self):
        self.login_session()
        card = ARCANA['temperance']
        self.assertIn(card, ready_arcana(self.app.static_folder))
        self.assertTrue(card['welcome_enabled'])
        self.assertLessEqual(card['duration'] + .455, 25)
        self.assertIn('href="/magic/animations/temperance"', self.client.get('/magic/animations').text)
        demo = self.client.get('/magic/temperance-demo?debug=1')
        self.assertEqual(demo.status_code, 200)
        for value in ('/static/js/temperance-story.js', '/static/images/deck/major-14.jpeg',
                      'Потоки соединились', 'data-debug-enabled="true"'):
            self.assertIn(value, demo.text)
        with patch.dict(self.app.config, PRODUCTION=True):
            self.assertEqual(self.client.get('/magic/temperance-demo').status_code, 404)
            gallery = self.client.get('/magic/animations/temperance')
            self.assertEqual(gallery.status_code, 200)
            for value in ('/static/js/temperance-story.js', 'Найди свою меру.', 'XIV — Умеренность',
                          'data-debug-enabled="false"'):
                self.assertIn(value, gallery.text)
            self.assertEqual(self.client.get('/magic/animations/temperance/interpretation').status_code, 200)

    def test_devil_previews_and_gallery_do_not_award_a_card(self):
        self.login_session()
        card = ARCANA['devil']
        self.assertEqual(card['number'], 15)
        self.assertLessEqual(card['duration'] + .455, 25)
        self.assertIn('href="/magic/animations/devil"', self.client.get('/magic/animations').text)
        demo = self.client.get('/magic/devil-demo?debug=1')
        self.assertEqual(demo.status_code, 200)
        self.assertIn('data-debug-enabled="true"', demo.text)
        self.assertIn('Цепь обвивает лапу', demo.text)
        self.assertIn('Раскрытое кольцо', demo.text)
        with patch.dict(self.app.config, PRODUCTION=True):
            self.assertEqual(self.client.get('/magic/devil-demo').status_code, 404)
            gallery = self.client.get('/magic/animations/devil')
            self.assertEqual(gallery.status_code, 200)
            self.assertIn('data-debug-enabled="false"', gallery.text)
            for value in ('/static/js/devil-moth-story.js', '/static/images/deck/major-15.jpeg',
                          'Не стань своим пленником.', 'XV — Дьявол', card['short']):
                self.assertIn(value, gallery.text)
            meaning = self.client.get('/magic/animations/devil/interpretation')
            self.assertEqual(meaning.status_code, 200)
            self.assertIn('помощи специалистов', meaning.text)
        with self.app.app_context():
            self.assertEqual(daily_cards.award_history(self.user['id']), [])

    def test_devil_moth_is_registered_and_bird_remains_a_local_comparison(self):
        self.login_session()
        moth = self.client.get('/magic/devil-moth-demo?debug=1')
        self.assertEqual(moth.status_code, 200)
        for value in ('/static/js/devil-moth-story.js', '/static/images/deck/major-15.jpeg',
                      'Зеркальный круг', '/magic/devil-demo/interpretation'):
            self.assertIn(value, moth.text)
        self.assertNotIn('devil-moth-demo', self.client.get('/magic/animations').text)
        bird = self.client.get('/magic/devil-demo?debug=1')
        self.assertIn('/static/js/devil-story.js', bird.text)
        self.assertNotIn('devil-moth-story.js', bird.text)
        with patch.dict(self.app.config, PRODUCTION=True):
            self.assertEqual(self.client.get('/magic/devil-moth-demo').status_code, 404)
            self.assertIn('/static/js/devil-moth-story.js', self.client.get('/magic/animations/devil').text)

    def test_devil_is_offered_once_without_replacing_a_valid_welcome_card(self):
        with patch('daily_cards.secrets.choice', return_value=ARCANA['moon']):
            previous = self.issue(self.now)
        with patch('daily_cards.secrets.choice',
                   side_effect=lambda cards: next(card for card in cards if card['id'] == 'devil')) as choose:
            self.assertEqual(self.issue(self.now + timedelta(hours=23)), previous)
            choose.assert_not_called()
            award = self.issue(self.now + timedelta(hours=24))
            self.assertEqual(award['arcana_id'], 'devil')
            self.assertEqual(self.issue(self.now + timedelta(hours=25)), award)
            choose.assert_called_once()
        self.assertEqual([card['id'] for card in choose.call_args.args[0]].count('devil'), 1)
