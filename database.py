"""SQLite connections and storage functions; no authentication or card generation."""
import sqlite3
import unicodedata
from datetime import datetime, timezone
from pathlib import Path

from flask import current_app, g


def utc_now():
    return datetime.now(timezone.utc).isoformat(timespec="microseconds")


def get_db():
    if "db" not in g:
        connection = sqlite3.connect(current_app.config["DATABASE"], timeout=10)
        connection.row_factory = sqlite3.Row
        connection.execute("PRAGMA foreign_keys = ON")
        g.db = connection
    return g.db


def close_db(error=None):
    connection = g.pop("db", None)
    if connection is not None:
        connection.close()  # Uncommitted writes are rolled back.


def init_db():
    # CREATE IF NOT EXISTS never replaces or clears existing records.
    with get_db() as connection:
        connection.executescript("""
            BEGIN;
            CREATE TABLE IF NOT EXISTS oauth_attempts (
                state_hash TEXT PRIMARY KEY, nonce_hash TEXT NOT NULL,
                verifier TEXT NOT NULL, expires_at REAL NOT NULL
            );
            CREATE TABLE IF NOT EXISTS users (
                id INTEGER PRIMARY KEY,
                provider TEXT NOT NULL CHECK(length(trim(provider)) > 0),
                provider_user_id TEXT NOT NULL CHECK(length(trim(provider_user_id)) > 0),
                display_name TEXT NOT NULL,
                avatar_url TEXT,
                created_at TEXT NOT NULL,
                last_login_at TEXT NOT NULL,
                UNIQUE(provider, provider_user_id)
            );
            CREATE TABLE IF NOT EXISTS readings (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                created_at TEXT NOT NULL,
                period TEXT NOT NULL CHECK(length(trim(period)) > 0),
                topic TEXT NOT NULL CHECK(length(trim(topic)) > 0),
                spread_type TEXT NOT NULL CHECK(length(trim(spread_type)) > 0),
                question TEXT,
                interpretation TEXT
            );
            CREATE TABLE IF NOT EXISTS daily_card_awards (
                id INTEGER PRIMARY KEY,
                user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                arcana_id TEXT NOT NULL,
                received_at TEXT NOT NULL,
                reading_id INTEGER REFERENCES readings(id) ON DELETE SET NULL,
                UNIQUE(user_id, received_at)
            );
            CREATE INDEX IF NOT EXISTS awards_owner ON daily_card_awards(user_id, id DESC);
            CREATE INDEX IF NOT EXISTS readings_owner ON readings(user_id, created_at);
            CREATE TABLE IF NOT EXISTS reading_cards (
                reading_id INTEGER NOT NULL REFERENCES readings(id) ON DELETE CASCADE,
                card_id INTEGER NOT NULL CHECK(typeof(card_id) = 'integer' AND card_id BETWEEN 0 AND 77),
                position INTEGER NOT NULL CHECK(typeof(position) = 'integer' AND position >= 0),
                is_reversed INTEGER NOT NULL CHECK(is_reversed IN (0, 1)),
                PRIMARY KEY(reading_id, position),
                UNIQUE(reading_id, card_id)
            );
        """)
        connection.execute("""CREATE TABLE IF NOT EXISTS reading_deals (
            token TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            settings TEXT NOT NULL,
            expires_at TEXT NOT NULL,
            reading_id INTEGER UNIQUE REFERENCES readings(id) ON DELETE CASCADE
        )""")
        connection.execute("""CREATE INDEX IF NOT EXISTS pending_deals_expiry
                              ON reading_deals(expires_at) WHERE reading_id IS NULL""")
        deal_cards_schema = """CREATE TABLE IF NOT EXISTS reading_deal_cards (
            token TEXT NOT NULL REFERENCES reading_deals(token) ON DELETE CASCADE,
            slot INTEGER NOT NULL CHECK(slot BETWEEN 1 AND 24),
            card_id INTEGER NOT NULL CHECK(card_id BETWEEN 0 AND 77),
            is_reversed INTEGER NOT NULL CHECK(is_reversed IN (0, 1)),
            PRIMARY KEY(token, slot),
            UNIQUE(token, card_id)
        )"""
        connection.execute(deal_cards_schema)
        existing = connection.execute(
            "SELECT sql FROM sqlite_master WHERE name='reading_deal_cards'").fetchone()['sql']
        if 'BETWEEN 1 AND 12' in existing:
            connection.execute(deal_cards_schema.replace('reading_deal_cards', 'reading_deal_cards_new', 1))
            connection.execute('INSERT INTO reading_deal_cards_new SELECT * FROM reading_deal_cards')
            connection.execute('DROP TABLE reading_deal_cards')
            connection.execute('ALTER TABLE reading_deal_cards_new RENAME TO reading_deal_cards')
        connection.execute("""CREATE TABLE IF NOT EXISTS spread_quota_uses (
            user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
            spread_type TEXT NOT NULL,
            mode TEXT NOT NULL CHECK(mode IN ('local', 'ai')),
            used_at REAL NOT NULL
        )""")
        connection.execute("""CREATE INDEX IF NOT EXISTS spread_quota_window
            ON spread_quota_uses(user_id, spread_type, mode, used_at)""")
        connection.execute("""CREATE TABLE IF NOT EXISTS reading_interpretations (
            id INTEGER PRIMARY KEY,
            reading_id INTEGER NOT NULL REFERENCES readings(id) ON DELETE CASCADE,
            topic TEXT NOT NULL,
            question TEXT NOT NULL,
            status TEXT NOT NULL,
            interpretation TEXT NOT NULL,
            UNIQUE(reading_id, topic, question)
        )""")
        connection.execute("""CREATE TABLE IF NOT EXISTS ai_attempts (
            id INTEGER PRIMARY KEY,
            interpretation_id INTEGER REFERENCES reading_interpretations(id) ON DELETE SET NULL,
            user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
            started_at REAL NOT NULL,
            lease_until REAL NOT NULL
        )""")
        connection.execute("CREATE INDEX IF NOT EXISTS ai_attempt_time ON ai_attempts(started_at)")
        connection.execute("CREATE INDEX IF NOT EXISTS ai_attempt_owner ON ai_attempts(user_id, started_at)")
        columns = {row['name'] for row in connection.execute('PRAGMA table_info(reading_interpretations)')}
        ai_columns = {
            'ai_status': "TEXT NOT NULL DEFAULT 'idle'", 'ai_text': 'TEXT', 'ai_error': 'TEXT',
            'model': 'TEXT', 'generated_at': 'TEXT', 'prompt_version': 'TEXT', 'input_tokens': 'INTEGER',
            'output_tokens': 'INTEGER', 'total_tokens': 'INTEGER', 'attempt_id': 'INTEGER',
            'is_follow_up': 'INTEGER NOT NULL DEFAULT 0', 'extra_card_id': 'INTEGER',
            'extra_reversed': 'INTEGER NOT NULL DEFAULT 0',
        }
        for column, definition in ai_columns.items():
            if column not in columns:
                connection.execute(f'ALTER TABLE reading_interpretations ADD COLUMN {column} {definition}')
        connection.execute("""CREATE INDEX IF NOT EXISTS ai_running ON reading_interpretations(attempt_id)
                              WHERE ai_status = 'running'""")
        columns = {row['name'] for row in connection.execute('PRAGMA table_info(readings)')}
        if 'interpretation_status' not in columns:
            connection.execute("ALTER TABLE readings ADD COLUMN interpretation_status TEXT NOT NULL DEFAULT 'pending'")
            connection.execute("UPDATE readings SET interpretation_status='saved' WHERE interpretation IS NOT NULL")
        for column in ('ai_admitted', 'allow_reversed'):
            if column not in columns:
                connection.execute(f'ALTER TABLE readings ADD COLUMN {column} INTEGER NOT NULL DEFAULT 0')
        columns = {row['name'] for row in connection.execute('PRAGMA table_info(reading_cards)')}
        if 'position_name' not in columns:
            connection.execute('ALTER TABLE reading_cards ADD COLUMN position_name TEXT')
        # Additive migration: preserve every existing account and reading.
        columns = {row['name'] for row in connection.execute('PRAGMA table_info(users)')}
        for column in ('first_name', 'preferred_name'):
            if column not in columns:
                connection.execute(f'ALTER TABLE users ADD COLUMN {column} TEXT')


def validate_name(value):
    if not isinstance(value, str):
        raise ValueError('Укажите имя.')
    if any(unicodedata.category(c).startswith('C') for c in value):
        raise ValueError('Имя содержит недопустимые символы.')
    name = ' '.join(unicodedata.normalize('NFC', value).split())
    if not 1 <= len(name) <= 50 or not any(c.isalpha() for c in name):
        raise ValueError('Имя должно содержать от 1 до 50 символов.')
    if any(not (unicodedata.category(c)[0] in ('L', 'M') or c in " -’'") for c in name):
        raise ValueError('Используйте буквы, пробелы, дефис или апостроф.')
    return name


def set_preferred_name(user_id, name):
    name = validate_name(name)
    with get_db() as connection:
        connection.execute('UPDATE users SET preferred_name = ? WHERE id = ?', (name, user_id))
    return get_user(user_id)


def greeting_name(user):
    # A provider's name fields may contain a surname or a nickname.
    return user['preferred_name'] or ''


def init_app(app):
    database_path = Path(app.config["DATABASE"]).resolve()
    if database_path.is_relative_to(Path(app.static_folder).resolve()):
        raise ValueError("The database must be outside static/.")
    database_path.parent.mkdir(parents=True, exist_ok=True)
    app.teardown_appcontext(close_db)
    with app.app_context():
        init_db()


def create_user(provider, provider_user_id, display_name, avatar_url=None, first_name=None):
    """An existing provider account is updated, not duplicated."""
    if first_name is not None:
        try:
            first_name = validate_name(first_name)
        except ValueError:
            first_name = None
    now = utc_now()
    with get_db() as connection:
        connection.execute("""
            INSERT INTO users
                (provider, provider_user_id, display_name, avatar_url, created_at, last_login_at, first_name)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(provider, provider_user_id) DO UPDATE SET
                display_name=excluded.display_name, avatar_url=excluded.avatar_url,
                last_login_at=excluded.last_login_at, first_name=excluded.first_name
        """, (provider, str(provider_user_id), display_name, avatar_url, now, now, first_name))
    return get_user_by_provider(provider, provider_user_id)


def get_user(user_id):
    return get_db().execute("SELECT * FROM users WHERE id = ?", (user_id,)).fetchone()


def get_user_by_provider(provider, provider_user_id):
    return get_db().execute(
        "SELECT * FROM users WHERE provider = ? AND provider_user_id = ?",
        (provider, str(provider_user_id)),
    ).fetchone()


def update_user(user_id, display_name, avatar_url=None):
    with get_db() as connection:
        connection.execute(
            "UPDATE users SET display_name = ?, avatar_url = ?, last_login_at = ? WHERE id = ?",
            (display_name, avatar_url, utc_now(), user_id),
        )
    return get_user(user_id)


def save_reading(user_id, period, topic, spread_type, cards, question=None, interpretation=None):
    with get_db() as connection:
        return insert_reading(connection, user_id, period, topic, spread_type, cards, question,
                              interpretation, 'saved' if interpretation else 'pending')


def insert_reading(connection, user_id, period, topic, spread_type, cards, question, interpretation, status):
    if not cards:
        raise ValueError("A reading must contain at least one card.")
    for card in cards:
        if not isinstance(card["is_reversed"], bool):
            raise ValueError("is_reversed must be a boolean.")
    reading_id = connection.execute("""
        INSERT INTO readings (user_id, created_at, period, topic, spread_type, question,
                              interpretation, interpretation_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    """, (user_id, utc_now(), period, topic, spread_type, question, interpretation, status)).lastrowid
    connection.executemany("""
        INSERT INTO reading_cards (reading_id, card_id, position, is_reversed, position_name)
        VALUES (?, ?, ?, ?, ?)
    """, [(reading_id, card["card_id"], card["position"], int(card["is_reversed"]), card.get("position_name")) for card in cards])
    return reading_id


def get_reading(user_id, reading_id):
    row = get_db().execute(
        "SELECT * FROM readings WHERE id = ? AND user_id = ?", (reading_id, user_id)
    ).fetchone()
    if row is None:
        return None
    result = dict(row)
    result["cards"] = [dict(card) for card in get_db().execute(
        "SELECT card_id, position, is_reversed, position_name FROM reading_cards WHERE reading_id = ? ORDER BY position",
        (reading_id,),
    )]
    return result


def get_user_readings(user_id):
    return get_db().execute(
        "SELECT * FROM readings WHERE user_id = ? ORDER BY created_at DESC, id DESC", (user_id,)
    ).fetchall()


def delete_reading(user_id, reading_id):
    with get_db() as connection:
        result = connection.execute(
            "DELETE FROM readings WHERE id = ? AND user_id = ?", (reading_id, user_id)
        )
    return result.rowcount == 1
