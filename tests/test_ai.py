import io
import json
import unittest
from concurrent.futures import ThreadPoolExecutor
from threading import Barrier
from unittest.mock import patch
from urllib.error import HTTPError, URLError

from ai_client import Completion, GenerationError, complete
from ai_prompt import PROMPT_VERSION
import ai_generation
import database
import test_readings


class AIFlowTest(unittest.TestCase):
    deal = test_readings.ReadingTest.deal
    confirm = test_readings.ReadingTest.confirm
    sign_in = test_readings.ReadingTest.sign_in
    def setUp(self):
        test_readings.ReadingTest.setUp(self)
        self.app.config.update(AI_ENABLED=True, AI_API_KEY='test-secret-123', AI_PROVIDER='cloudru',
                               AI_USER_DAILY_LIMIT=10, AI_GLOBAL_DAILY_LIMIT=100, AI_CONCURRENCY=3)
        executor = patch.object(ai_generation.EXECUTOR, 'submit')
        self.submit = executor.start()
        self.addCleanup(executor.stop)

    def result_url(self, *, consent=False, reversed_card=True):
        with patch('readings.secrets.SystemRandom.sample', return_value=list(range(11, 23))), \
                patch('readings.secrets.randbelow', return_value=int(reversed_card)):
            deal = self.deal('period', period='week', count='3', allow_reversed='1',
                             ai_consent='1' if consent else '0', question='Как начать рассказ?')
        return self.confirm(deal, ['2', '1', '12']).json['url']

    def post_generation(self, url, attempt=0, client=None):
        path, _, query = url.partition('?')
        return (client or self.client).post(path + '/generation' + ('?' + query if query else ''),
            data=dict(csrf_token='test-csrf', ai_consent='1', attempt=str(attempt)))

    def finish_call(self, index=-1, *, error=None):
        _, app, context, attempt, messages = self.submit.call_args_list[index].args
        answer = Completion('## Вывод\n\n<script>alert(1)</script>', 'response-model', 11, 22, 33)
        with patch('ai_client.complete', return_value=answer, side_effect=error) as provider:
            ai_generation.run(app, context, attempt, messages)
            provider.assert_called_once()
        return context, attempt, messages

    def test_automatic_after_consent_saved_payload_safe_rendering_and_history(self):
        url = self.result_url(consent=True)
        self.submit.assert_called_once()
        pending = self.client.get(url)
        self.assertIn('Готовим толкование', pending.text)
        self.assertNotIn('test-secret-123', pending.text)
        self.assertEqual(self.client.get(url + '/generation').json['state'], 'running')
        context, _, messages = self.finish_call()
        self.assertEqual([msg['role'] for msg in messages], ['system', 'user'])
        body = json.loads(messages[1]['content'])
        self.assertEqual(set(body), {'тип_расклада', 'название_расклада', 'период', 'сфера', 'вопрос', 'карты'})
        self.assertEqual(body['вопрос'], 'Как начать рассказ?')
        self.assertEqual(body['сфера'], 'Общее толкование')
        self.assertEqual([item['порядок'] for item in body['карты']], [1, 2, 3])
        self.assertEqual([item['название'] for item in body['карты']], ['Повешенный', 'Справедливость', 'Туз Жезлов'])
        self.assertEqual(body['карты'][1]['ориентация'], 'перевёрнутая')
        self.assertEqual(body['карты'][1]['позиция'], 'На что опереться')
        self.assertIn('предвзятость', body['карты'][1]['ключевые_значения'])
        with self.app.app_context():
            saved = database.get_db().execute('SELECT * FROM reading_interpretations WHERE id=?', (context,)).fetchone()
            self.assertEqual((saved['model'], saved['total_tokens'], saved['prompt_version']),
                             ('response-model', 33, PROMPT_VERSION))
            self.assertTrue(saved['generated_at'])
        self.app.config['AI_ENABLED'] = False
        page = self.client.get(url)
        self.assertIn('<h3>Вывод</h3>', page.text)
        self.assertIn('&lt;script&gt;alert(1)&lt;/script&gt;', page.text)
        self.assertNotIn('<script>alert(1)</script>', page.text)
        self.assertIn(url, self.client.get('/magic/history').text)
        self.assertEqual(self.client.get(url + '/generation').json['state'], 'succeeded')
        self.submit.assert_called_once()

    def test_requires_consent_owner_csrf_and_key(self):
        url = self.result_url()
        page = self.client.get(url).text
        self.assertIn('Согласен отправить данные расклада в Cloud.ru', page)
        self.assertNotIn('Не указывай конфиденциальную информацию', page)
        for spread_type in ('daily', 'period', 'detailed', 'custom'):
            with self.subTest(spread_type=spread_type):
                setup = self.client.get(f'/magic/setup/{spread_type}').text
                self.assertIn('Получить ИИ-толкование', setup)
                self.assertNotIn('Cloud.ru', setup)
        self.assertEqual(self.client.post(url + '/generation', data={'csrf_token': 'test-csrf'}).status_code, 400)
        self.assertEqual(self.client.post(url + '/generation', data={'ai_consent': '1', 'attempt': '0'}).status_code, 400)
        stranger = self.app.test_client()
        self.sign_in(stranger, self.other)
        self.assertEqual(stranger.get(url + '/generation').status_code, 404)
        self.assertEqual(self.post_generation(url, client=stranger).status_code, 404)
        guest = self.app.test_client()
        self.assertEqual(guest.get(url + '/generation').status_code, 302)
        self.app.config['AI_API_KEY'] = ''
        self.assertEqual(self.post_generation(url).status_code, 303)
        self.submit.assert_not_called()
        self.assertIn('Вопрос для размышления', self.client.get(url).text)

    def test_variant_and_repeat_are_idempotent(self):
        url = self.confirm(self.deal(), ['1']).json['url']
        params = dict(topic='love', question='Как обсудить планы?', csrf_token='test-csrf', ai_consent='1')
        first = self.client.post(url, data=params).location
        self.assertEqual(first, self.client.post(url, data=params).location)
        self.submit.assert_called_once()
        _, _, messages = self.finish_call()
        self.assertIn('Как обсудить планы?', messages[1]['content'])
        self.assertIn('Любовь и отношения', messages[1]['content'])
        self.assertEqual(first, self.client.post(url, data=params).location)
        self.submit.assert_called_once()
        self.assertIn('ИИ-толкование', self.client.get(first).text)
        self.assertEqual(self.client.get(url + '/generation').json['state'], 'idle')

    def test_failing_and_stale_attempts_allow_explicit_retry(self):
        url = self.result_url()
        self.post_generation(url)
        _, attempt, _ = self.finish_call(error=GenerationError('billing'))
        self.assertIn('Не удалось получить ИИ-толкование', self.client.get(url).text)
        self.assertNotIn('billing', self.client.get(url).text)
        self.post_generation(url)
        self.submit.assert_called_once()
        self.post_generation(url, attempt=attempt)
        self.assertEqual(self.submit.call_count, 2)
        _, _, _, current, _ = self.submit.call_args.args
        with self.app.app_context(), database.get_db() as connection:
            connection.execute('UPDATE ai_attempts SET lease_until=0 WHERE id=?', (current,))
        self.assertEqual(self.client.get(url + '/generation').json['state'], 'failed')
        self.post_generation(url, attempt=current)
        self.assertEqual(self.submit.call_count, 3)
        self.finish_call(index=1)
        self.assertEqual(self.client.get(url + '/generation').json['state'], 'running')
        self.finish_call()
        self.assertEqual(self.client.get(url + '/generation').json['state'], 'succeeded')

    def test_global_and_user_quota_include_failed_attempts_and_persist(self):
        self.app.config.update(AI_USER_DAILY_LIMIT=1, AI_GLOBAL_DAILY_LIMIT=1)
        url = self.result_url()
        self.post_generation(url)
        self.finish_call(error=GenerationError('provider_unavailable'))
        second = self.result_url(consent=True)
        self.assertEqual(self.client.get(second + '/generation').json['state'], 'limit')
        self.sign_in(self.client, self.other)
        other = self.result_url(consent=True)
        self.assertEqual(self.client.get(other + '/generation').json['state'], 'limit')
        self.submit.assert_called_once()
        self.app.config['AI_GLOBAL_DAILY_LIMIT'] = 2
        self.post_generation(other)
        self.finish_call()
        self.sign_in(self.client, self.owner)
        with self.app.app_context():
            self.assertEqual(database.get_db().execute('SELECT count(*) FROM ai_attempts').fetchone()[0], 2)
        with patch('ai_generation.time.time', return_value=ai_generation.time.time() + 86401):
            self.post_generation(second)
        self.assertEqual(self.submit.call_count, 3)

    def test_custom_ai_window_and_follow_up_share_the_original_reading(self):
        options = dict(count='2', position_names='Моя цель\nМоя опора', question='Как начать?')
        first = self.confirm(self.deal('custom', **options, ai_consent='1'), ['1', '2']).json['url']
        self.finish_call()
        local = self.confirm(self.deal('custom', **options), ['2', '1']).json['url']
        self.post_generation(local)
        self.assertEqual(self.client.get(local + '/generation').json['state'], 'limit')
        self.assertIn('через 72 ч', self.client.get(local).text)
        response = self.client.post(first + '/follow-up',
            data=dict(csrf_token='test-csrf', question='Что даст опору?', draw='1', ai_consent='1'))
        self.assertEqual(response.status_code, 303)
        _, _, messages = self.finish_call()
        body = json.loads(messages[1]['content'])
        self.assertEqual(body['исходный_вопрос'], 'Как начать?')
        self.assertEqual(body['вопрос'], 'Что даст опору?')
        self.assertEqual([item['позиция'] for item in body['карты']][:2], ['Моя цель', 'Моя опора'])
        self.assertEqual(len(body['карты']), 3)
        self.assertIn('Что даст опору?', self.client.get(response.location).text)
        with patch('ai_generation.time.time', return_value=ai_generation.time.time() + 3*86400 + 1):
            self.post_generation(local)
        self.assertEqual(self.submit.call_count, 3)

    def test_parallel_claims_per_user_and_global_slots(self):
        self.app.config['AI_CONCURRENCY'] = 1
        url = self.result_url()
        barrier = Barrier(4)
        def run(_):
            with self.app.test_client() as tab:
                self.sign_in(tab, self.owner)
                barrier.wait(timeout=10)
                return self.post_generation(url, client=tab).status_code
        with ThreadPoolExecutor(max_workers=4) as calls:
            self.assertEqual(list(calls.map(run, range(4))), [303] * 4)
        self.submit.assert_called_once()
        second = self.result_url(consent=True)
        self.assertEqual(self.client.get(second + '/generation').json['state'], 'busy')
        self.sign_in(self.client, self.other)
        url = self.result_url(consent=True)
        self.assertEqual(self.client.get(url + '/generation').json['state'], 'busy')
        self.submit.assert_called_once()


class AIClientTest(unittest.TestCase):
    def config(self):
        return dict(AI_API_KEY='test-secret-123', AI_BASE_URL='https://foundation-models.api.cloud.ru/v1',
                    AI_TIMEOUT=120, AI_MODEL='GigaChat/GigaChat-4-708B-A41', AI_PROVIDER='cloudru',
                    AI_MAX_OUTPUT_TOKENS=1500)

    def test_openai_protocol_and_only_final_content(self):
        wire = io.BytesIO(json.dumps({
            'model': 'served-model', 'choices': [{'finish_reason': 'stop', 'message': {
                'reasoning_content': 'private', 'content': '<think>more private</think>## Ответ'}}],
            'usage': {'prompt_tokens': 2, 'completion_tokens': 3, 'total_tokens': 5},
        }).encode())
        messages = [{'role': 'user', 'content': 'Проект'}]
        with patch('ai_client.build_opener') as opener:
            opener.return_value.open.return_value = wire
            result = complete(self.config(), messages)
        req = opener.return_value.open.call_args.args[0]
        self.assertEqual(req.full_url, 'https://foundation-models.api.cloud.ru/v1/chat/completions')
        self.assertEqual(req.get_header('Authorization'), 'Bearer test-secret-123')
        self.assertEqual(json.loads(req.data), dict(model='GigaChat/GigaChat-4-708B-A41',
                         messages=messages, max_tokens=1500, stream=False))
        self.assertEqual(result, Completion('## Ответ', 'served-model', 2, 3, 5))

    def test_http_and_network_failures_are_sanitized_and_not_retried(self):
        for code, category in ((401,'credentials'), (402,'billing'), (403,'forbidden'),
                               (404,'model_unavailable'), (429,'provider_limit'), (503,'provider_unavailable')):
            with self.subTest(code=code), patch('ai_client.build_opener') as opener:
                opener.return_value.open.side_effect = HTTPError('', code, 'test-secret-123', None, io.BytesIO())
                with self.assertRaisesRegex(GenerationError, '^' + category + '$'):
                    complete(self.config(), [])
                opener.return_value.open.assert_called_once()
        for error, category in ((TimeoutError(), 'timeout'), (URLError('secret'), 'network')):
            with patch('ai_client.build_opener') as opener:
                opener.return_value.open.side_effect = error
                with self.assertRaisesRegex(GenerationError, '^' + category + '$'):
                    complete(self.config(), [])

    def test_empty_truncated_or_malformed_responses(self):
        for data, reason in ((b'not-json', 'invalid_response'), (b'{}', 'invalid_response'),
            (b'{"choices":[{"finish_reason":"stop","message":{"content":""}}]}', 'invalid_response'),
            (b'{"choices":[{"finish_reason":"length","message":{"content":"partial"}}]}', 'incomplete')):
            with patch('ai_client.build_opener') as opener:
                opener.return_value.open.return_value = io.BytesIO(data)
                with self.assertRaisesRegex(GenerationError, '^' + reason + '$'):
                    complete(self.config(), [])
