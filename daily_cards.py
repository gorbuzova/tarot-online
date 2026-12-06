"""Atomic rolling 24-hour welcome awards using server UTC."""
import secrets
from datetime import datetime, timedelta, timezone
from flask import current_app
from arcana import ready_arcana
from database import get_db


def now_utc():
    return datetime.now(timezone.utc)


def expires_at(award):
    received = datetime.fromisoformat(award['received_at'])
    return (received if received.tzinfo else received.replace(tzinfo=timezone.utc)) + timedelta(hours=24)


def get_or_issue_card(user_id, *, with_status=False):
    connection = get_db()
    # Acquire the write lock BEFORE reading. Concurrent logins serialize here.
    with connection:
        connection.execute('BEGIN IMMEDIATE')
        now = now_utc().astimezone(timezone.utc)
        latest = connection.execute(
            'SELECT * FROM daily_card_awards WHERE user_id = ? ORDER BY id DESC LIMIT 1',
            (user_id,),
        ).fetchone()
        if latest and now < expires_at(latest):
            return (latest, False) if with_status else latest
        available = [card for card in ready_arcana(current_app.static_folder) if card['welcome_enabled']]
        if not available:
            raise ValueError('No resource-complete animations available')
        if latest and len(available) > 1:
            available = [card for card in available if card['id'] != latest['arcana_id']]
        card = secrets.choice(available)
        award_id = connection.execute(
            'INSERT INTO daily_card_awards (user_id, arcana_id, received_at) VALUES (?, ?, ?)',
            (user_id, card['id'], now.isoformat(timespec='microseconds')),
        ).lastrowid
        award = connection.execute('SELECT * FROM daily_card_awards WHERE id = ?', (award_id,)).fetchone()
        return (award, True) if with_status else award


def get_award(user_id, award_id):
    return get_db().execute('SELECT * FROM daily_card_awards WHERE user_id = ? AND id = ?',
                            (user_id, award_id)).fetchone()


def latest_award(user_id):
    return get_db().execute('SELECT * FROM daily_card_awards WHERE user_id = ? ORDER BY id DESC LIMIT 1',
                            (user_id,)).fetchone()


def current_award(user_id):
    award = latest_award(user_id)
    if award and now_utc() < expires_at(award):
        return award
    return None


def award_history(user_id):
    return get_db().execute('SELECT * FROM daily_card_awards WHERE user_id = ? ORDER BY id DESC',
                            (user_id,)).fetchall()
