"""Persist claims and quotas in SQLite, then run one provider call outside the request."""
from concurrent.futures import ThreadPoolExecutor
import time

from flask import current_app

import ai_client
import readings
from ai_prompt import PROMPT_VERSION, messages_for
from database import get_db, utc_now

EXECUTOR = ThreadPoolExecutor(max_workers=10, thread_name_prefix='tarot-ai')
DAY = 86400


def available():
    return bool(current_app.config['AI_ENABLED'] and current_app.config['AI_API_KEY'])


def display_state(context):
    if not context:
        return 'idle'
    if context['ai_status'] == 'running':
        attempt = get_db().execute('SELECT lease_until FROM ai_attempts WHERE id=?',
                                   (context['attempt_id'],)).fetchone()
        if not attempt or attempt['lease_until'] <= time.time():
            return 'failed'
    return context['ai_status']


def retry_at(connection, owner, spread, admitted, now):
    config = current_app.config
    deadlines = []
    for user, limit in ((owner, config['AI_USER_DAILY_LIMIT']), (None, config['AI_GLOBAL_DAILY_LIMIT'])):
        scope = 'AND user_id=?' if user is not None else ''
        params = (now - DAY, user, limit - 1) if user is not None else (now - DAY, limit - 1)
        row = connection.execute(f"""SELECT started_at FROM ai_attempts
            WHERE started_at>? {scope} ORDER BY started_at DESC LIMIT 1 OFFSET ?""", params).fetchone()
        if row:
            deadlines.append(row['started_at'] + DAY)
    if not admitted:
        deadline = readings.quota_deadline(connection, owner, spread, True, now)
        if deadline:
            deadlines.append(deadline)
    return max(deadlines, default=None)


def retry_message(reading):
    now = time.time()
    deadline = retry_at(get_db(), reading['user_id'], reading['spread_type'], reading['ai_admitted'], now)
    if deadline:
        return 'ИИ-толкование доступно ' + readings.wait_text(deadline, now) + '.'


def start(reading, settings, *, automatic=False, expected_attempt=0):
    if not available():
        return
    config = current_app.config
    with get_db() as connection:
        connection.execute('BEGIN IMMEDIATE')
        now = time.time()
        connection.execute("""UPDATE reading_interpretations SET ai_status='failed', ai_error='interrupted'
            WHERE ai_status='running' AND attempt_id IN (SELECT id FROM ai_attempts WHERE lease_until <= ?)""", (now,))
        context = readings.get_context(connection, reading['id'], settings)
        if automatic and (not context or context['ai_status'] != 'ready'):
            return
        if not context:
            if expected_attempt:
                return
            local = readings.local_interpretation(readings.interpretation_request(settings, reading['cards']))
            context_id = readings.save_context(connection, reading['id'], settings, local)
        else:
            if context['ai_status'] in ('succeeded', 'running'):
                return
            if (context['attempt_id'] or 0) != expected_attempt:
                return
            context_id = context['id']

        owner = reading['user_id']
        # Re-read under the write lock so simultaneous requests cannot admit a reading twice.
        row = connection.execute('SELECT ai_admitted FROM readings WHERE id=? AND user_id=?',
                                 (reading['id'], owner)).fetchone()
        if row is None:
            return
        admitted = row['ai_admitted']
        active_count, owner_active = connection.execute("""SELECT COUNT(*), COUNT(CASE WHEN a.user_id=? THEN 1 END)
            FROM reading_interpretations i JOIN ai_attempts a ON a.id=i.attempt_id
            WHERE i.ai_status='running'""", (owner,)).fetchone()
        reason = None
        if retry_at(connection, owner, reading['spread_type'], admitted, now):
            reason = 'limit'
        elif owner_active or active_count >= config['AI_CONCURRENCY']:
            reason = 'busy'
        if reason:
            connection.execute("UPDATE reading_interpretations SET ai_status=?, ai_error=? WHERE id=?",
                               (reason, reason, context_id))
            return

        if not admitted:
            readings.record_quota(connection, owner, reading['spread_type'], True, now)
            connection.execute('UPDATE readings SET ai_admitted=1 WHERE id=?', (reading['id'],))

        # A reservation counts towards the quota even after a timeout or interrupted process.
        # The grace period keeps a slot reserved during shutdown or lagging network cleanup.
        attempt_id = connection.execute("""INSERT INTO ai_attempts
            (interpretation_id, user_id, started_at, lease_until) VALUES (?, ?, ?, ?)""",
            (context_id, owner, now, now + config['AI_TIMEOUT'] + 45)).lastrowid
        connection.execute("""UPDATE reading_interpretations SET ai_status='running', ai_error=NULL, attempt_id=?
                              WHERE id=?""", (attempt_id, context_id))

    messages = messages_for(readings.context_request(reading, context or settings))
    app = current_app._get_current_object()
    try:
        EXECUTOR.submit(run, app, context_id, attempt_id, messages)
    except RuntimeError:
        finish(context_id, attempt_id, error='interrupted')


def finish(context_id, attempt_id, *, answer=None, error=None):
    with get_db() as connection:
        if answer:
            connection.execute("""UPDATE reading_interpretations SET ai_status='succeeded', ai_text=?, model=?,
                generated_at=?, prompt_version=?, input_tokens=?, output_tokens=?, total_tokens=?
                WHERE id=? AND attempt_id=? AND ai_status='running'""",
                (answer.text, answer.model, utc_now(), PROMPT_VERSION, answer.input_tokens, answer.output_tokens,
                 answer.total_tokens, context_id, attempt_id))
        else:
            connection.execute("""UPDATE reading_interpretations SET ai_status='failed', ai_error=?
                                  WHERE id=? AND attempt_id=? AND ai_status='running'""",
                               (error, context_id, attempt_id))


def run(app, context_id, attempt_id, messages):
    with app.app_context():
        if not available():
            finish(context_id, attempt_id, error='disabled')
            return
        try:
            answer = ai_client.complete(app.config, messages)
        except ai_client.GenerationError as exc:
            finish(context_id, attempt_id, error=str(exc))
        except Exception:
            # Exception messages from dependencies can contain outbound request data.
            app.logger.error('Unexpected interpretation provider failure')
            finish(context_id, attempt_id, error='unexpected')
        else:
            finish(context_id, attempt_id, answer=answer)


def text_blocks(text):
    blocks = []
    for line in text.splitlines():
        line = line.strip()
        if not line:
            continue
        if line.startswith('#'):
            blocks.append(('heading', line.lstrip('# ').strip('* ')))
        elif line.startswith('**') and line.endswith('**'):
            blocks.append(('heading', line.strip('* ')))
        else:
            blocks.append(('paragraph', line.replace('**', '')))
    return blocks
