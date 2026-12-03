"""Authenticated navigation and spread configuration; no readings are generated."""
import secrets
from flask import Blueprint, abort, flash, g, redirect, render_template, request, session, url_for
from auth import login_required
import database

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
    return render_template('tarot/history.html', active='history')

@tarot.get('/setup/<spread_type>')
@login_required
def setup(spread_type):
    if spread_type not in SPREADS:
        abort(404)
    return render_template('tarot/setup.html', spread=SPREADS[spread_type], spread_type=spread_type,
                           periods=PERIODS, topics=TOPICS, active='spreads')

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
    return render_template('tarot/wheel_demo.html')
