"""Authenticated navigation, spread configuration and general daily draws."""
import secrets
from flask import Blueprint, abort, current_app, flash, g, redirect, render_template, request, session, url_for
from auth import login_required
import database
import daily_cards
from arcana import ARCANA, ANIMATION_RESOURCES, ready_arcana

PERIODS = {'today': 'Сегодня', 'week': 'Неделя', 'month': 'Месяц', 'year': 'Год'}
TOPICS = {'general': 'Общая картина', 'love': 'Любовь и отношения', 'study': 'Учёба и карьера',
          'finance': 'Финансы', 'growth': 'Личностное развитие'}
SPREADS = {
    'daily': dict(title='Карта дня', count=1, count_label='Одна карта', description='Расклад на текущий день.', periods=(), fixed_period='today', question=None),
    'period': dict(title='Прогноз на период', count=3, count_label='Три карты', description='Выбери период и сферу жизни.', periods=('week', 'month', 'year'), fixed_period=None, question='optional'),
    'question': dict(title='Ответ на вопрос', count=3, count_label='Три карты', description='Сформулируй свой вопрос.', periods=(), fixed_period=None, question='required'),
    'detailed': dict(title='Подробный расклад', count=5, count_label='Пять карт', description='Рассмотри интересующую ситуацию подробнее.', periods=tuple(PERIODS), fixed_period=None, question='optional'),
}
tarot = Blueprint('tarot', __name__, url_prefix='/magic')

@tarot.get('/history')
@login_required
def history():
    return render_template('tarot/history.html', active='history', awards=daily_cards.award_history(g.user['id']), arcana=ARCANA)

@tarot.get('/setup/<spread_type>')
@login_required
def setup(spread_type):
    if spread_type not in SPREADS:
        abort(404)
    award = daily_cards.current_award(g.user['id']) if spread_type == 'daily' else None
    return render_template('tarot/setup.html', spread=SPREADS[spread_type], spread_type=spread_type,
                           periods=PERIODS, topics=TOPICS, active='spreads', award=award)


@tarot.post('/setup/daily/draw')
@login_required
def draw_daily():
    expected = session.get('logout_csrf', '')
    supplied = request.form.get('csrf_token', '')
    if not expected or not secrets.compare_digest(expected.encode(), supplied.encode()):
        abort(400)
    if request.form.get('topic') != 'general':
        abort(400)
    cards = ready_arcana(current_app.static_folder)
    if not cards:
        flash('Сейчас нет доступных карт. Попробуй позже.')
        return redirect(url_for('tarot.setup', spread_type='daily'), code=303)
    card = secrets.choice(cards)
    reading_id = database.save_reading(
        g.user['id'], 'today', 'general', 'daily',
        [{'card_id': card['number'], 'position': 1, 'is_reversed': False}],
        interpretation=card['interpretation'],
    )
    return redirect(url_for('tarot.daily_result', reading_id=reading_id), code=303)


@tarot.get('/setup/daily/result/<int:reading_id>')
@login_required
def daily_result(reading_id):
    reading = database.get_reading(g.user['id'], reading_id)
    if not reading or reading['spread_type'] != 'daily' or len(reading['cards']) != 1:
        abort(404)
    number = reading['cards'][0]['card_id']
    card = next((item for item in ARCANA.values() if item['number'] == number), None)
    if not card:
        abort(404)
    return render_template('tarot/interpretation.html', card=card, daily_result=True)

@tarot.route('/profile/name', methods=['GET', 'POST'])
@login_required
def edit_name():
    error = None
    value = database.greeting_name(g.user)
    if request.method == 'POST':
        expected = session.get('logout_csrf', '')
        supplied = request.form.get('csrf_token', '')
        if not expected or not secrets.compare_digest(expected.encode(), supplied.encode()):
            abort(400)
        value = request.form.get('name', '')
        try:
            database.set_preferred_name(g.user['id'], value)
        except ValueError as exc:
            error = str(exc)
        else:
            flash('Имя сохранено.')
            return redirect(url_for('magic'))
    return render_template('tarot/profile.html', value=value, error=error), 400 if error else 200


# Isolated visual prototype: it never selects or saves a reading.
@tarot.get('/wheel-of-fortune-demo')
@login_required
def wheel_demo():
    return render_template('tarot/wheel_demo.html', autoplay=True, allow_debug=True,
                           card=ARCANA['wheel-of-fortune'], award=None)


@tarot.get('/tower-demo')
@login_required
def tower_demo():
    return render_template('tarot/wheel_demo.html', autoplay=True, allow_debug=True,
                           card=ARCANA['tower'], award=None, animation_script=ANIMATION_RESOURCES['tower'][0])


@tarot.get('/tower-demo/interpretation')
@login_required
def tower_demo_interpretation():
    return render_template('tarot/interpretation.html', award=None, card=ARCANA['tower'])


@tarot.get('/cards/<int:award_id>/animation')
@login_required
def card_animation(award_id):
    award = daily_cards.get_award(g.user['id'], award_id)
    if award is None or award['arcana_id'] not in ARCANA:
        abort(404)
    # Explicit playback requests set this one-use marker. Refreshes show the settled final.
    autoplay = session.get('animation_pending') == award_id
    if autoplay:
        session.pop('animation_pending', None)
    return render_template('tarot/wheel_demo.html', award=award, card=ARCANA[award['arcana_id']],
                           autoplay=autoplay, allow_debug=current_app.config['ANIMATION_DEBUG_ENABLED'],
                           animation_script=ANIMATION_RESOURCES[ARCANA[award['arcana_id']]['animation_key']][0])


@tarot.get('/cards/<int:award_id>/replay')
@login_required
def replay_card(award_id):
    award = daily_cards.get_award(g.user['id'], award_id)
    if award is None or award['arcana_id'] not in ARCANA:
        abort(404)
    session['animation_pending'] = award_id
    return redirect(url_for('tarot.card_animation', award_id=award_id))


@tarot.get('/cards/<int:award_id>/interpretation')
@login_required
def interpretation(award_id):
    award = daily_cards.get_award(g.user['id'], award_id)
    if award is None or award['arcana_id'] not in ARCANA:
        abort(404)
    return render_template('tarot/interpretation.html', award=award, card=ARCANA[award['arcana_id']])


@tarot.get('/wheel-of-fortune-demo/interpretation')
@login_required
def demo_interpretation():
    return render_template('tarot/interpretation.html', award=None, card=ARCANA['wheel-of-fortune'])
