import re
import secrets
import sqlite3
import tempfile
import threading
import unittest
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path
from unittest.mock import patch

from app import create_app
from arcana import ARCANA, DECK, ready_arcana, spread_arcana
import database
import daily_cards
import readings


class ReadingTest(unittest.TestCase):
    def setUp(self):
        temporary = tempfile.TemporaryDirectory()
        self.addCleanup(temporary.cleanup)
        self.settings = dict(TESTING=True, DATABASE=str(Path(temporary.name) / 'test.db'),
                             SECRET_KEY=secrets.token_hex(32))
        self.app = create_app(self.settings)
        with self.app.app_context():
            self.owner = database.create_user('test', 'owner', 'Owner')['id']
            self.other = database.create_user('test', 'other', 'Other')['id']
        self.client = self.app.test_client()
        self.sign_in(self.client, self.owner)
        self.now = datetime(2026, 12, 4, 14, tzinfo=timezone.utc)

    def sign_in(self, client, user):
        with client.session_transaction() as browser_session:
            browser_session['user_id'] = user
            browser_session['logout_csrf'] = 'test-csrf'

    def deal(self, spread='daily', **options):
        data = dict(topic='general', csrf_token='test-csrf', **options)
        response = self.client.post('/magic/setup/' + spread, data=data)
        self.assertEqual(response.status_code, 303)
        return response.location

    def confirm(self, deal, positions, client=None, **options):
        return (client or self.client).post(
            deal + '/confirm', data={'positions': positions, 'csrf_token': 'test-csrf', **options},
            headers={'Accept': 'application/json'})

    def test_complete_deck_and_distinct_welcome_pool(self):
        self.assertEqual(set(DECK), set(range(78)))
        self.assertEqual(len({card['id'] for card in DECK.values()}), 78)
        self.assertEqual(len(ARCANA), 22)
        self.assertEqual(len(spread_arcana(self.app.static_folder)), 78)
        for suit in ('wands', 'cups', 'swords', 'pentacles'):
            self.assertEqual({card['rank'] for card in DECK.values() if card['suit'] == suit}, set(range(1, 15)))
        for card in DECK.values():
            with self.subTest(card=card['id']):
                self.assertTrue(all(card[key] for key in ('name', 'english_name', 'upright', 'reversed', 'short')))
                self.assertTrue((Path(self.app.static_folder) / card['image']).is_file())
        self.assertEqual(DECK[13]['id'], 'death')
        self.assertFalse(ARCANA['death']['welcome_enabled'])
        self.assertEqual(len(ready_arcana(self.app.static_folder)), 18)

    def test_private_deal_selection_order_orientation_and_history(self):
        with patch('readings.secrets.SystemRandom.sample', return_value=list(range(13, 25))) as sample, \
                patch('readings.secrets.randbelow', side_effect=[1, 0] * 6):
            deal = self.deal('period', period='week', count='3', allow_reversed='1',
                             question='На что обратить внимание?')
        self.assertEqual(set(sample.call_args.args[0]), set(range(78)))
        first = self.client.get(deal)
        self.assertEqual(first.status_code, 200)
        self.assertEqual(re.findall(r'data-slot="(\d+)"', first.text), [str(n) for n in range(1, 13)])
        self.assertNotIn(DECK[13]['image'], first.text)
        self.assertNotIn(DECK[13]['name'], first.text)
        self.assertNotIn('is_reversed', first.text)
        self.assertEqual(first.headers['Cache-Control'], 'no-store')
        self.assertIn('На что обратить внимание?', self.client.get('/magic/setup/period?draft=' + deal.rsplit('/', 1)[1]).text)
        self.assertEqual(self.client.get(deal).status_code, 200)
        result = self.confirm(deal, ['2', '1', '12'])
        self.assertEqual(result.status_code, 200)
        data = result.json
        self.assertEqual([item['image'] for item in data['cards']],
                         ['/static/' + DECK[number]['image'] for number in (14, 13, 24)])
        self.assertEqual([item['reversed'] for item in data['cards']], [False, True, False])
        self.assertEqual(self.confirm(deal, ['9', '8', '7']).json, data)
        self.assertEqual(self.client.get(deal).location, data['url'])
        result_page = self.client.get(data['url']).text
        self.assertIn('На что обратить внимание?', result_page)
        self.assertIn('Перевёрнутая', result_page)
        self.assertIn('Вопрос для размышления', result_page)
        self.assertNotIn('Локальное толкование по значениям карт', result_page)
        self.assertIn('>История</a>', result_page)
        self.assertLess(result_page.index(DECK[14]['name']), result_page.index(DECK[13]['name']))
        self.assertIn(data['url'], self.client.get('/magic/history').text)
        self.assertEqual(self.client.get(data['url']).text, result_page)
        with self.app.app_context():
            self.assertEqual(len(database.get_user_readings(self.owner)), 1)
            self.assertFalse(daily_cards.award_history(self.owner))

    def test_confirmation_validation_owner_and_expiration(self):
        with patch('readings.now_utc', return_value=self.now):
            deal = self.deal('period', count='3', period='week')
            wrong_user = self.app.test_client()
            self.sign_in(wrong_user, self.other)
            self.assertEqual(wrong_user.get(deal).status_code, 404)
            self.assertEqual(self.confirm(deal, ['1', '2', '3'], client=wrong_user).status_code, 404)
            self.assertEqual(self.confirm(deal, ['1', '2', '3'], csrf_token='wrong').status_code, 400)
            for slots in ([], ['1', '2'], ['1', '2', '13'], ['1', '1', '2'], ['1', '2', '3', '4']):
                self.assertEqual(self.confirm(deal, slots).status_code, 400)
        with patch('readings.now_utc', return_value=self.now + readings.DEAL_LIFETIME):
            self.assertEqual(self.client.get(deal).status_code, 410)
            self.assertEqual(self.confirm(deal, ['1', '2', '3']).status_code, 410)
        with self.app.app_context():
            self.assertEqual(database.get_user_readings(self.owner), [])

    def test_context_switch_keeps_card_and_saves_variant_separately(self):
        deal = self.deal()
        data = self.confirm(deal, ['5']).json
        url = data['url']
        self.assertFalse(data['cards'][0]['reversed'])
        result = self.client.post(url, data=dict(topic='love', question='Как поговорить?', csrf_token='test-csrf'))
        self.assertEqual(result.status_code, 303)
        variant = self.client.get(result.location).text
        self.assertIn('Любовь и отношения', variant)
        self.assertIn('Как поговорить?', variant)
        self.assertIn('взаимность, границы', variant)
        self.assertNotIn('Локальное толкование по значениям карт.', variant)
        self.assertIn('<h3>Вопрос для размышления</h3>', variant)
        self.assertIn(data['cards'][0]['image'], variant)
        original = self.client.get(url).text
        self.assertIn('Общее толкование', original)
        self.assertIn(result.location, original)
        another = self.deal()
        self.assertNotEqual(deal, another)
        second = self.confirm(another, ['5']).json
        self.assertNotEqual(second['url'], url)
        other = self.app.test_client()
        self.sign_in(other, self.other)
        self.assertEqual(other.get(result.location).status_code, 404)
        self.assertNotIn(url, other.get('/magic/history').text)
        with self.app.app_context():
            self.assertEqual(len(database.get_user_readings(self.owner)), 2)
            self.assertFalse(daily_cards.award_history(self.owner))

    def test_parallel_confirmations_commit_one_result(self):
        deal = self.deal()
        barrier = threading.Barrier(6)

        def confirm(slot):
            with self.app.test_client() as tab:
                self.sign_in(tab, self.owner)
                barrier.wait(timeout=10)
                return self.confirm(deal, [str(slot)], tab).json

        with ThreadPoolExecutor(max_workers=6) as pool:
            responses = list(pool.map(confirm, range(1, 7)))
        self.assertTrue(all(result == responses[0] for result in responses))
        with self.app.app_context():
            self.assertEqual(len(database.get_user_readings(self.owner)), 1)

    def test_settings_validate_required_question_period_and_counts(self):
        for spread, bad in (
            ('detailed', {}), ('daily', {'count': '2'}), ('detailed', {'count': '12'}),
            ('period', {'period': 'none'}), ('daily', {'topic': 'custom'}),
            ('daily', {'question': 'x' * 1001}), ('daily', {'topic': 'fake'}),
        ):
            with self.subTest(spread=spread, bad=bad):
                response = self.client.post('/magic/setup/' + spread, data={'csrf_token': 'test-csrf', **bad})
                self.assertEqual(response.status_code, 400)
        with self.app.app_context():
            self.assertEqual(database.get_db().execute('SELECT count(*) FROM reading_deals').fetchone()[0], 0)

    def test_custom_draws_twenty_from_two_fans_and_keeps_positions(self):
        names = [f'Моя позиция {n}' for n in range(1, 21)]
        deal = self.deal('custom', count='20', position_names='\n'.join(names))
        content = self.client.get(deal).text
        self.assertEqual(len(re.findall(r'data-slot="(\d+)"', content)), 24)
        self.assertEqual(content.count('class="card-fan"'), 2)
        result = self.confirm(deal, [str(n) for n in range(24, 4, -1)])
        self.assertEqual(result.status_code, 200)
        self.assertEqual(len(set(card['image'] for card in result.json['cards'])), 20)
        page = self.client.get(result.json['url']).text
        self.assertIn('Моя позиция 20', page)
        self.assertIn('Задать уточнение', page)

    def test_follow_ups_share_history_and_enforce_both_limits(self):
        deal = self.deal('detailed', count='5', question='Главный вопрос?')
        url = self.confirm(deal, ['1', '2', '3', '4', '5']).json['url']
        def ask(question, draw=False):
            return self.client.post(url + '/follow-up',
                data=dict(csrf_token='test-csrf', question=question, draw='1' if draw else '0'))
        first = ask('Есть ли опора?', True)
        self.assertEqual(first.status_code, 303)
        self.assertEqual(ask('Есть ли опора?', True).location, first.location)
        self.assertNotIn('?view=', ask('Хочу ещё карту', True).location)
        second = ask('Как действовать?')
        self.assertIn('?view=', second.location)
        self.assertIn('К уточнению «Есть ли опора?»', self.client.get(second.location).text)
        self.assertNotIn('?view=', ask('Третье уточнение').location)
        with self.app.app_context():
            reading_id = int(url.rsplit('/', 1)[1])
            saved = readings.follow_ups(reading_id)
            original = database.get_reading(self.owner, reading_id)
            self.assertEqual(len(saved), 2)
            self.assertNotIn(saved[0]['extra_card_id'], {item['card_id'] for item in original['cards']})
            self.assertIsNone(saved[1]['extra_card_id'])
        another = self.app.test_client()
        self.sign_in(another, self.other)
        self.assertEqual(another.post(url + '/follow-up',
                                      data=dict(csrf_token='test-csrf', question='Чужой?')).status_code, 404)

    def test_local_custom_quota_is_atomic_and_expires_after_a_day(self):
        with patch('readings.now_utc', return_value=self.now):
            options = dict(count='2', position_names='Желание\nОпора')
            first = self.deal('custom', **options)
            second = self.deal('custom', **options)
            result = self.confirm(first, ['1', '2'])
            self.assertEqual(result.status_code, 200)
            self.assertEqual(self.confirm(first, ['1', '2']).json, result.json)
            blocked = self.confirm(second, ['1', '2'])
            self.assertEqual(blocked.status_code, 429)
            self.assertIn('24 ч', blocked.json['error'])
            with self.app.app_context():
                database.delete_reading(self.owner, int(result.json['url'].rsplit('/', 1)[1]))
            self.assertEqual(self.confirm(second, ['1', '2']).status_code, 429)
        with patch('readings.now_utc', return_value=self.now + timedelta(days=1)):
            self.assertEqual(self.confirm(self.deal('custom', **options), ['1', '2']).status_code, 200)

    def test_legacy_reading_survives_additive_migration(self):
        with self.app.app_context():
            reading_id = database.save_reading(
                self.owner, 'today', 'general', 'daily',
                [{'card_id': 0, 'position': 1, 'is_reversed': False}], interpretation='Старое толкование.')
        with sqlite3.connect(self.settings['DATABASE']) as connection:
            connection.execute('ALTER TABLE readings DROP COLUMN interpretation_status')
        connection.close()
        migrated = create_app(self.settings)
        with migrated.test_client() as browser:
            self.sign_in(browser, self.owner)
            url = f'/magic/readings/{reading_id}'
            self.assertEqual(browser.get(f'/magic/setup/daily/result/{reading_id}').location, url)
            self.assertIn('Старое толкование.', browser.get(url).text)
            self.assertIn(url, browser.get('/magic/history').text)
