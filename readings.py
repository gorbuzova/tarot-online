"""Spread configuration, private deals and the interpretation provider contract."""
import json
from math import ceil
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
                  description='Один взгляд на вопрос.', periods=()),
    'period': dict(title='Расклад на период', count=3, counts=(2, 3, 4), count_label='2–4 карты',
                   description='Тема периода и на что опереться.', periods=('today', 'week', 'month')),
    'detailed': dict(title='Разбор ситуации', count=5, counts=tuple(range(5, 10)), count_label='5–9 карт',
                     description='Разберись в причинах и выбери следующий шаг.', periods=()),
    'custom': dict(title='Свой расклад', count=5, counts=tuple(range(2, 21)), count_label='2–20 карт',
                   description='Задай свой смысл каждой позиции.', periods=()),
    # Keep historical links and existing drafts for this format usable.
    'question': dict(title='Ответ на вопрос', count=3, counts=(1, 3, 5), count_label='1, 3 или 5 карт',
                     description='Рассмотри вопрос с разных сторон.', periods=()),
}
HOME_SPREADS = {key: SPREADS[key] for key in ('daily', 'period', 'detailed', 'custom')}
SLOT_COUNT = 12
CUSTOM_SLOTS = 24
DEAL_LIFETIME = timedelta(minutes=45)
DAY = 86400
# Limits are applied to a completed deal or its first switch to AI, not to drafts.
QUOTAS = {'daily': (20, 5, DAY), 'period': (10, 2, DAY), 'detailed': (4, 1, DAY),
          'custom': (1, 1, 3 * DAY)}
PERIOD_POSITIONS = ('Тема периода', 'На что опереться', 'Что может помешать', 'Что сделать к концу периода')
SITUATION_POSITIONS = ('Суть ситуации', 'Причина', 'Препятствие', 'Ресурс', 'Следующий шаг',
                       'Первый вариант', 'Другой вариант', 'Что прояснить', 'На что опереться при выборе')
FOLLOW_UP_LIMITS = {'detailed': (2, 1), 'custom': (3, 3)}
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
    try:
        count = int(form.get('count', spread['count']))
    except (TypeError, ValueError):
        count = 0
    if count not in spread['counts']:
        raise ValueError('Выбери доступное количество карт.')
    period = form.get('period') or ('today' if spread_type == 'daily' else 'none')
    allowed_periods = (spread['periods'] if spread_type == 'period'
                       else (*spread['periods'], 'today' if spread_type == 'daily' else 'none'))
    if period not in allowed_periods:
        raise ValueError('Выбери доступный период.')
    topic, question = validate_context(form.get('topic', 'general'), form.get('question', ''),
                                       required=spread_type in ('question', 'detailed'))
    if spread_type == 'custom':
        labels = tuple(line.strip() for line in form.get('position_names', '').strip().splitlines())
        if len(labels) != count or any(not 1 <= len(label) <= 160 for label in labels):
            raise ValueError(f'Укажи {count} позиций, по одной на строку (до 160 знаков).')
    else:
        preset = {'period': PERIOD_POSITIONS, 'detailed': SITUATION_POSITIONS}.get(spread_type)
        labels = preset[:count] if preset else tuple(position_label(n, count) for n in range(1, count+1))
    return dict(count=count, spread_type=spread_type, period=period, topic=topic, position_names=labels,
                question=question, allow_reversed=form.get('allow_reversed') == '1',
                ai_consent=form.get('ai_consent') == '1')


def start_deal(user_id, settings):
    token = secrets.token_urlsafe(24)
    now = now_utc()
    pool = [card['number'] for card in spread_arcana(current_app.static_folder)]
    slot_count = CUSTOM_SLOTS if settings['count'] > SLOT_COUNT else SLOT_COUNT
    if len(pool) < slot_count:
        raise ValueError('Сейчас недостаточно доступных карт. Попробуй позже.')
    cards = secrets.SystemRandom().sample(pool, slot_count)
    settings = {**settings, 'slot_count': slot_count}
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


class SpreadLimit(ValueError):
    def __init__(self, deadline, now, ai):
        mode = 'с ИИ' if ai else 'без ИИ'
        super().__init__(f'Следующий расклад {mode} доступен {wait_text(deadline, now)}.')


def wait_text(deadline, now):
    minutes = max(1, ceil((deadline - now) / 60))
    hours, remainder = divmod(minutes, 60)
    if hours:
        return f'через {hours} ч' + (f' {remainder} мин' if remainder else '')
    return f'через {minutes} мин'


def quota_deadline(connection, owner, spread, ai, now):
    spread = 'detailed' if spread == 'question' else spread
    if spread not in QUOTAS:
        return None
    local_limit, ai_limit, ai_window = QUOTAS[spread]
    limit, window = (ai_limit, ai_window) if ai else (local_limit, DAY)
    row = connection.execute("""SELECT used_at FROM spread_quota_uses
        WHERE user_id=? AND spread_type=? AND mode=? AND used_at>?
        ORDER BY used_at DESC LIMIT 1 OFFSET ?""",
        (owner, spread, 'ai' if ai else 'local', now-window, limit-1)).fetchone()
    return row['used_at'] + window if row else None


def record_quota(connection, owner, spread, ai, now):
    spread = 'detailed' if spread == 'question' else spread
    if spread in QUOTAS:
        connection.execute('INSERT INTO spread_quota_uses VALUES (?, ?, ?, ?)',
                           (owner, spread, 'ai' if ai else 'local', now))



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
        now = now_utc().timestamp()
        ai = bool(settings.get('ai_consent'))
        deadline = quota_deadline(connection, user_id, settings['spread_type'], ai, now)
        if deadline:
            raise SpreadLimit(deadline, now, ai)
        labels = settings.get('position_names') or [position_label(n, settings['count'])
                                                   for n in range(1, settings['count']+1)]
        cards = [
            dict(card_id=slots[slot]['card_id'], position=position, is_reversed=bool(slots[slot]['is_reversed']),
                 position_name=labels[position-1])
            for position, slot in enumerate(positions, 1)
        ]
        interpretation = local_interpretation(interpretation_request(settings, cards))
        reading_id = insert_reading(connection, user_id, settings['period'], settings['topic'],
                                    settings['spread_type'], cards, settings['question'],
                                    interpretation.text, interpretation.status)
        record_quota(connection, user_id, settings['spread_type'], ai, now)
        connection.execute('UPDATE readings SET ai_admitted=?, allow_reversed=? WHERE id=?',
                           (ai, settings['allow_reversed'], reading_id))
        if ai:
            save_context(connection, reading_id, settings, interpretation, ai_status='ready')
        connection.execute('UPDATE reading_deals SET reading_id = ?, settings = ? WHERE token = ?', (reading_id, '{}', token))
        connection.execute('DELETE FROM reading_deal_cards WHERE token = ?', (token,))
    return reading_id


def position_label(position, count):
    if count == 1:
        return 'Основная карта'
    return POSITION_LABELS[position - 1] if 1 <= position <= len(POSITION_LABELS) else f'Позиция {position}'


def card_position(item, count):
    return item.get('position_name') or position_label(item['position'], count)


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
    base_question: str | None = None
    is_follow_up: bool = False
    earlier_answers: tuple[tuple[str, str], ...] = ()


@dataclass(frozen=True)
class Interpretation:
    status: str
    text: str


def interpretation_request(settings, cards):
    entries = []
    for item in cards:
        card = DECK[item['card_id']]
        entries.append(InterpretationCard(
            card['id'], card['name'], card_position(item, len(cards)), bool(item['is_reversed']),
            card['reversed'] if item['is_reversed'] else card['upright'], card['short'],
        ))
    return InterpretationRequest(settings['spread_type'], settings['period'], settings['topic'],
                                 settings['question'] or '', tuple(entries), settings.get('base_question'),
                                 bool(settings.get('is_follow_up')), settings.get('earlier_answers', ()))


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


def follow_ups(reading_id):
    return [dict(row) for row in get_db().execute("""SELECT * FROM reading_interpretations
        WHERE reading_id=? AND is_follow_up=1 ORDER BY id""", (reading_id,))]


def follow_up_capacity(reading, saved):
    questions, cards = FOLLOW_UP_LIMITS.get(reading['spread_type'], (0, 0))
    return questions - len(saved), cards - sum(item['extra_card_id'] is not None for item in saved)


def follow_up_cards(reading, saved, until_id=None):
    cards = []
    for item in saved:
        if until_id is not None and item['id'] > until_id:
            break
        if item['extra_card_id'] is not None:
            cards.append(dict(card_id=item['extra_card_id'], is_reversed=item['extra_reversed'],
                              position=len(reading['cards'])+len(cards)+1,
                              position_name=f'К уточнению «{item["question"]}»'))
    return cards


def context_request(reading, context):
    if not context.get('is_follow_up'):
        return interpretation_request({**reading, **context}, reading['cards'])
    saved = follow_ups(reading['id'])
    cards = reading['cards'] + follow_up_cards(reading, saved, context['id'])
    initial = get_context(get_db(), reading['id'], reading)
    prior = ([initial] if initial else []) + [item for item in saved if item['id'] < context['id']]
    earlier_answers = tuple((item['question'], item['ai_text'][:2400]) for item in prior if item['ai_text'])
    return interpretation_request({**reading, **context, 'base_question': reading['question'],
                                   'earlier_answers': earlier_answers}, cards)


def add_follow_up(user_id, reading_id, question, *, draw, consent):
    with get_db() as connection:
        connection.execute('BEGIN IMMEDIATE')
        reading = get_reading(user_id, reading_id)
        if reading is None or reading['spread_type'] not in FOLLOW_UP_LIMITS:
            raise LookupError
        topic, question = validate_context(reading['topic'], question, required=True)
        existing = get_context(connection, reading_id, {'topic': topic, 'question': question})
        if existing and existing['is_follow_up']:
            return existing['id']
        if existing or question == (reading['question'] or ''):
            raise ValueError('Этот вопрос уже есть в раскладе.')
        saved = follow_ups(reading_id)
        remaining, extra_remaining = follow_up_capacity(reading, saved)
        if remaining <= 0:
            raise ValueError('Все уточнения для этого расклада уже использованы.')
        extra = None
        if draw:
            if extra_remaining <= 0:
                raise ValueError('Все дополнительные карты уже вытянуты.')
            taken = {item['card_id'] for item in reading['cards']}
            taken.update(item['extra_card_id'] for item in saved)
            pool = [card['number'] for card in spread_arcana(current_app.static_folder)
                    if card['number'] not in taken]
            if not pool:
                raise ValueError('В колоде не осталось свободных карт.')
            extra = secrets.choice(pool)
        reversed_ = int(extra is not None and reading['allow_reversed'] and secrets.randbelow(2))
        context_id = connection.execute("""INSERT INTO reading_interpretations
            (reading_id, topic, question, status, interpretation, ai_status, is_follow_up, extra_card_id, extra_reversed)
            VALUES (?, ?, ?, 'local', '', ?, 1, ?, ?)""",
            (reading_id, topic, question, 'ready' if consent else 'idle', extra, reversed_)).lastrowid
        context = get_variant(reading_id, context_id)
        result = local_interpretation(context_request(reading, context))
        connection.execute('UPDATE reading_interpretations SET interpretation=? WHERE id=?',
                           (result.text, context_id))
    return context_id
