"""Spread configuration, private deals and the interpretation provider contract."""
import json
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone

from flask import current_app

from arcana import DECK, spread_arcana
from database import get_db, get_reading, insert_reading

PERIODS = {'today': 'Сегодня', 'week': 'Неделя', 'month': 'Месяц', 'year': 'Год'}
TOPICS = {
    'general': 'Общее толкование', 'love': 'Любовь и отношения', 'career': 'Работа и карьера',
    'study': 'Учёба и развитие', 'finance': 'Финансы', 'growth': 'Самопознание',
    'custom': 'Собственный вопрос',
}
SPREADS = {
    'daily': dict(title='Одна карта', count=1, counts=(1,), count_label='Одна карта',
                  description='Один образ для размышления о ситуации.', periods=()),
    'period': dict(title='Прогноз на период', count=3, counts=(2, 3, 5), count_label='2, 3 или 5 карт',
                   description='Выбери период и рассмотри его в нескольких аспектах.', periods=tuple(PERIODS)),
    'question': dict(title='Ответ на вопрос', count=3, counts=(1, 3, 5), count_label='1, 3 или 5 карт',
                     description='Рассмотри интересующий вопрос с разных сторон.', periods=()),
    'detailed': dict(title='Подробный расклад', count=5, counts=(5, 7, 9), count_label='5, 7 или 9 карт',
                      description='Исследуй ситуацию, её ресурсы и возможные шаги.', periods=tuple(PERIODS)),
}
SLOT_COUNT = 12
DEAL_LIFETIME = timedelta(minutes=45)
LENSES = {
    'general': 'Что этот образ помогает заметить в ситуации? Какой небольшой шаг ты можешь выбрать?',
    'love': 'Как здесь проявляются взаимность, границы и возможность честно поговорить?',
    'career': 'Какой навык, решение или рабочую договорённость стоит пересмотреть?',
    'study': 'Что сейчас поможет учиться: практика, обратная связь или смена подхода?',
    'finance': 'Какие расходы, обязательства или ресурсы стоит проверить по фактам?',
    'growth': 'Какая привычка или потребность здесь заслуживает более внимательного отношения?',
    'custom': 'Как этот образ меняет взгляд на твой вопрос? Что в этой ситуации зависит от тебя?',
}
POSITION_LABELS = ('Суть ситуации', 'Что влияет', 'Возможный шаг', 'Опора', 'Что требует внимания',
                   'Скрытый ресурс', 'Другая перспектива', 'Чему можно научиться', 'Что взять с собой')


def now_utc():
    return datetime.now(timezone.utc)


def validate_context(topic, question, required=False):
    question = question.strip()
    if topic not in TOPICS or len(question) > 1000:
        raise ValueError('Проверь сферу и длину вопроса.')
    if (required or topic == 'custom') and not question:
        raise ValueError('Сформулируй вопрос для расклада.')
    return topic, question


def settings_for(spread_type, form):
    spread = SPREADS[spread_type]
    count = form.get('count', str(spread['count']))
    if count not in {str(n) for n in spread['counts']}:
        raise ValueError('Выбери доступное количество карт.')
    period = form.get('period') or ('today' if spread_type == 'daily' else 'none')
    allowed_periods = (spread['periods'] if spread_type == 'period'
                       else (*spread['periods'], 'today' if spread_type == 'daily' else 'none'))
    if period not in allowed_periods:
        raise ValueError('Выбери доступный период.')
    topic, question = validate_context(form.get('topic', 'general'), form.get('question', ''),
                                       required=spread_type == 'question')
    return dict(count=int(count), spread_type=spread_type, period=period, topic=topic,
                question=question, allow_reversed=form.get('allow_reversed') == '1',
                ai_consent=form.get('ai_consent') == '1')


def start_deal(user_id, settings):
    token = secrets.token_urlsafe(24)
    now = now_utc()
    pool = [card['number'] for card in spread_arcana(current_app.static_folder)]
    if len(pool) < SLOT_COUNT:
        raise ValueError('Сейчас недостаточно доступных карт. Попробуй позже.')
    cards = secrets.SystemRandom().sample(pool, SLOT_COUNT)
    with get_db() as connection:
        connection.execute('DELETE FROM reading_deals WHERE reading_id IS NULL AND expires_at <= ?',
                           (now.isoformat(),))
        connection.execute('INSERT INTO reading_deals VALUES (?, ?, ?, ?, NULL)',
                           (token, user_id, json.dumps(settings, ensure_ascii=False),
                            (now + DEAL_LIFETIME).isoformat()))
        connection.executemany('INSERT INTO reading_deal_cards VALUES (?, ?, ?, ?)', [
            (token, slot, card, secrets.randbelow(2) if settings['allow_reversed'] else 0)
            for slot, card in enumerate(cards, 1)
        ])
    return token


def get_deal(user_id, token):
    row = get_db().execute('SELECT * FROM reading_deals WHERE token = ? AND user_id = ?',
                           (token, user_id)).fetchone()
    if row:
        return {**dict(row), 'settings': json.loads(row['settings'])}
    return None


def expired(deal):
    return now_utc() >= datetime.fromisoformat(deal['expires_at'])


class SelectionExpired(Exception):
    pass


def confirm_deal(user_id, token, positions):
    with get_db() as connection:
        connection.execute('BEGIN IMMEDIATE')
        deal = get_deal(user_id, token)
        if deal is None:
            raise LookupError
        if deal['reading_id'] is not None:
            return deal['reading_id']
        if expired(deal):
            raise SelectionExpired
        settings = deal['settings']
        rows = connection.execute('SELECT * FROM reading_deal_cards WHERE token = ?', (token,))
        slots = {str(row['slot']): row for row in rows}
        if (len(positions) != settings['count'] or len(set(positions)) != len(positions)
                or any(slot not in slots for slot in positions)):
            raise ValueError('Выбери указанное количество разных карт.')
        cards = [
            dict(card_id=slots[slot]['card_id'], position=position, is_reversed=bool(slots[slot]['is_reversed']))
            for position, slot in enumerate(positions, 1)
        ]
        interpretation = local_interpretation(interpretation_request(settings, cards))
        reading_id = insert_reading(connection, user_id, settings['period'], settings['topic'],
                                    settings['spread_type'], cards, settings['question'],
                                    interpretation.text, interpretation.status)
        if settings.get('ai_consent'):
            save_context(connection, reading_id, settings, interpretation, ai_status='ready')
        connection.execute('UPDATE reading_deals SET reading_id = ?, settings = ? WHERE token = ?', (reading_id, '{}', token))
        connection.execute('DELETE FROM reading_deal_cards WHERE token = ?', (token,))
    return reading_id


def position_label(position, count):
    if count == 1:
        return 'Основная карта'
    return POSITION_LABELS[position - 1] if 1 <= position <= len(POSITION_LABELS) else f'Позиция {position}'


@dataclass(frozen=True)
class InterpretationCard:
    card_id: str
    name: str
    position: str
    is_reversed: bool
    keywords: str
    summary: str


@dataclass(frozen=True)
class InterpretationRequest:
    spread_type: str
    period: str
    topic: str
    question: str
    cards: tuple[InterpretationCard, ...]


@dataclass(frozen=True)
class Interpretation:
    status: str
    text: str


def interpretation_request(settings, cards):
    entries = []
    for item in cards:
        card = DECK[item['card_id']]
        entries.append(InterpretationCard(
            card['id'], card['name'], position_label(item['position'], len(cards)), bool(item['is_reversed']),
            card['reversed'] if item['is_reversed'] else card['upright'], card['short'],
        ))
    return InterpretationRequest(settings['spread_type'], settings['period'], settings['topic'],
                                 settings['question'] or '', tuple(entries))


def local_interpretation(request):
    paragraphs = [f'{card.position} · {card.name}\n{card.keywords.capitalize()}. {card.summary}'
                  for card in request.cards]
    paragraphs.append(f"Вопрос для размышления\n{LENSES.get(request.topic, LENSES['general'])}")
    return Interpretation('local', '\n\n'.join(paragraphs))


def save_context(connection, reading_id, settings, result, ai_status='idle'):
    connection.execute("""INSERT INTO reading_interpretations
        (reading_id, topic, question, status, interpretation, ai_status) VALUES (?, ?, ?, ?, ?, ?)
        ON CONFLICT(reading_id, topic, question) DO NOTHING""",
        (reading_id, settings['topic'], settings['question'] or '', result.status, result.text, ai_status))
    return get_context(connection, reading_id, settings)['id']


def get_context(connection, reading_id, settings):
    row = connection.execute(
        'SELECT * FROM reading_interpretations WHERE reading_id=? AND topic=? AND question=?',
        (reading_id, settings['topic'], settings['question'] or '')).fetchone()
    return dict(row) if row is not None else None


def reinterpret(user_id, reading_id, topic, question, *, ai_consent=False):
    reading = get_reading(user_id, reading_id)
    if reading is None or len(reading['cards']) != 1:
        raise LookupError
    topic, question = validate_context(topic, question)
    settings = {**reading, 'topic': topic, 'question': question}
    result = local_interpretation(interpretation_request(settings, reading['cards']))
    with get_db() as connection:
        return save_context(connection, reading_id, settings, result, 'ready' if ai_consent else 'idle')


def get_variant(reading_id, variant_id):
    row = get_db().execute('SELECT * FROM reading_interpretations WHERE reading_id=? AND id=?',
                           (reading_id, variant_id)).fetchone()
    return dict(row) if row is not None else None

def get_variants(reading):
    return get_db().execute("""SELECT id, topic, question FROM reading_interpretations
        WHERE reading_id=? AND (topic<>? OR question<>?) ORDER BY id""",
        (reading['id'], reading['topic'], reading['question'] or '')).fetchall()
