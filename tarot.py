"""Authenticated navigation, spread configuration, card selection and results."""
import secrets
from flask import Blueprint, abort, current_app, flash, g, jsonify, redirect, render_template, request, session, url_for
from auth import login_required
import ai_generation
import database
import daily_cards
import readings
from arcana import ARCANA, ANIMATION_RESOURCES, DECK, ready_arcana
from readings import HOME_SPREADS, PERIODS, SPREADS, TOPICS

tarot = Blueprint('tarot', __name__, url_prefix='/magic')


def require_csrf():
    expected = session.get('logout_csrf', '')
    supplied = request.form.get('csrf_token', '')
    if not expected or not secrets.compare_digest(expected.encode(), supplied.encode()):
        abort(400)


@tarot.get('/history')
@login_required
def history():
    user_id = g.user['id']
    return render_template('tarot/history.html', active='history', awards=daily_cards.award_history(user_id),
                           arcana=ARCANA, saved=database.get_user_readings(user_id), spreads=SPREADS, topics=TOPICS)


@tarot.route('/setup/<spread_type>', methods=['GET', 'POST'])
@login_required
def setup(spread_type):
    if spread_type not in SPREADS:
        abort(404)
    if spread_type == 'question':
        if request.method == 'POST':
            require_csrf()
        return redirect(url_for('tarot.setup', spread_type='detailed'), code=303)
    spread = SPREADS[spread_type]
    user_id = g.user['id']
    award = daily_cards.current_award(user_id) if spread_type == 'daily' else None
    values = dict(count=spread['count'], topic='general', question='', allow_reversed=True)
    deal = readings.get_deal(user_id, request.args['draft']) if 'draft' in request.args else None
    if deal and deal['reading_id'] is None and deal['settings']['spread_type'] == spread_type:
        values.update(deal['settings'])
        if spread_type == 'custom':
            values['position_names'] = '\n'.join(values['position_names'])
    error = None
    if request.method == 'POST':
        require_csrf()
        values.update(request.form.to_dict(), allow_reversed=request.form.get('allow_reversed') == '1')
        try:
            settings = readings.settings_for(spread_type, request.form)
            settings['ai_consent'] = settings['ai_consent'] and ai_generation.available()
            now = readings.now_utc().timestamp()
            deadline = readings.quota_deadline(database.get_db(), user_id, spread_type, settings['ai_consent'], now)
            if deadline:
                raise readings.SpreadLimit(deadline, now, settings['ai_consent'])
            token = readings.start_deal(user_id, settings)
        except ValueError as exc:
            error = str(exc)
        else:
            return redirect(url_for('tarot.choose', token=token), code=303)
    return render_template('tarot/setup.html', spread=spread, spread_type=spread_type,
                           periods=PERIODS, topics=TOPICS, active='spreads', award=award, values=values,
                           error=error, ai_available=ai_generation.available()), 400 if error else 200


@tarot.get('/spread/<token>')
@login_required
def choose(token):
    deal = readings.get_deal(g.user['id'], token)
    if deal is None:
        abort(404)
    if deal['reading_id'] is not None:
        return redirect(url_for('tarot.result', reading_id=deal['reading_id']))
    settings = deal['settings']
    available = not readings.expired(deal)
    return render_template('tarot/choose.html', token=token, settings=settings, active='spreads',
                           spread=SPREADS[settings['spread_type']], available=available,
                           slots=range(1, settings.get('slot_count', readings.SLOT_COUNT) + 1)), 200 if available else 410


@tarot.post('/spread/<token>/confirm')
@login_required
def confirm(token):
    require_csrf()
    user_id = g.user['id']
    json_response = request.accept_mimetypes.best == 'application/json'
    try:
        reading_id = readings.confirm_deal(user_id, token, request.form.getlist('positions'))
    except LookupError:
        abort(404)
    except (ValueError, readings.SelectionExpired) as exc:
        expired = isinstance(exc, readings.SelectionExpired)
        message = 'Время выбора истекло. Начни расклад заново.' if expired else str(exc)
        status = 410 if expired else 429 if isinstance(exc, readings.SpreadLimit) else 400
        if json_response:
            return jsonify(error=message), status
        flash(message)
        return redirect(url_for('tarot.choose', token=token), code=303)
    reading = database.get_reading(user_id, reading_id)
    ai_generation.start(reading, reading, automatic=True)
    result_url = url_for('tarot.result', reading_id=reading_id)
    if json_response:
        cards = reading['cards']
        return jsonify(url=result_url, cards=[
            dict(image=url_for('static', filename=DECK[item['card_id']]['image']),
                 reversed=bool(item['is_reversed'])) for item in cards
        ])
    return redirect(result_url, code=303)


@tarot.route('/readings/<int:reading_id>', methods=['GET', 'POST'])
@login_required
def result(reading_id):
    user_id = g.user['id']
    reading = database.get_reading(user_id, reading_id)
    if reading is None:
        abort(404)
    variant_id = request.args.get('view', type=int)
    view = readings.get_variant(reading_id, variant_id) if variant_id else reading
    if view is None:
        abort(404)
    saved_follow_ups = readings.follow_ups(reading_id)
    displayed = reading['cards']
    if view.get('is_follow_up'):
        displayed = displayed + readings.follow_up_cards(reading, saved_follow_ups, view['id'])
    cards = [{**item, 'card': DECK[item['card_id']], 'label': readings.card_position(item, len(displayed))}
             for item in displayed]
    error = None
    values = dict(topic=view['topic'], question=view['question'] or '')
    if request.method == 'POST':
        require_csrf()
        if len(cards) != 1:
            abort(400)
        values.update(topic=request.form.get('topic', ''), question=request.form.get('question', ''))
        try:
            consent = request.form.get('ai_consent') == '1' and ai_generation.available()
            variant_id = readings.reinterpret(user_id, reading_id, **values, ai_consent=consent)
        except ValueError as exc:
            error = str(exc)
        else:
            if consent:
                ai_generation.start(reading, {**reading, **values})
            same_context = (values['topic'] == reading['topic']
                            and values['question'].strip() == (reading['question'] or ''))
            return redirect(url_for('tarot.result', reading_id=reading_id,
                                    view=None if same_context else variant_id), code=303)
    context = readings.get_context(database.get_db(), reading_id, view)
    ai_state = ai_generation.display_state(context)
    retry_message = (ai_generation.retry_message(reading) if ai_generation.available()
                     and ai_state not in ('running', 'succeeded') else None)
    if not ai_generation.available() and ai_state == 'ready':
        ai_state = 'idle'
    return render_template('tarot/result.html', ai_context=context, ai_state=ai_state,
                           ai_blocks=ai_generation.text_blocks(context['ai_text']) if ai_state == 'succeeded' else (),
                           ai_available=ai_generation.available(), variant_id=variant_id, reading=reading, cards=cards, view=view, values=values,
                           topics=TOPICS, periods=PERIODS, spreads=SPREADS, error=error,
                           active='spreads', variants=readings.get_variants(reading) if len(cards) == 1 else (),
                           saved_follow_ups=saved_follow_ups, retry_message=retry_message,
                           follow_up_capacity=readings.follow_up_capacity(reading, saved_follow_ups)), 400 if error else 200


@tarot.post('/readings/<int:reading_id>/follow-up')
@login_required
def follow_up(reading_id):
    require_csrf()
    user_id = g.user['id']
    consent = request.form.get('ai_consent') == '1' and ai_generation.available()
    try:
        variant_id = readings.add_follow_up(user_id, reading_id, request.form.get('question', ''),
                                            draw=request.form.get('draw') == '1', consent=consent)
    except LookupError:
        abort(404)
    except ValueError as exc:
        flash(str(exc))
        return redirect(url_for('tarot.result', reading_id=reading_id) + '#follow-ups', code=303)
    if consent:
        reading = database.get_reading(user_id, reading_id)
        view = readings.get_variant(reading_id, variant_id)
        ai_generation.start(reading, view, automatic=True)
    return redirect(url_for('tarot.result', reading_id=reading_id, view=variant_id), code=303)


@tarot.route('/readings/<int:reading_id>/generation', methods=['GET', 'POST'])
@login_required
def generation(reading_id):
    reading = database.get_reading(g.user['id'], reading_id)
    if reading is None:
        abort(404)
    variant_id = request.args.get('view', type=int)
    view = readings.get_variant(reading_id, variant_id) if variant_id else reading
    if view is None:
        abort(404)
    if request.method == 'POST':
        require_csrf()
        attempt = request.form.get('attempt', type=int)
        if attempt is None or attempt < 0 or request.form.get('ai_consent') != '1':
            abort(400)
        ai_generation.start(reading, view,
                            expected_attempt=attempt)
        return redirect(url_for('tarot.result', reading_id=reading_id, view=variant_id), code=303)
    context = readings.get_context(database.get_db(), reading_id, view)
    return jsonify(state=ai_generation.display_state(context))


@tarot.get('/setup/daily/result/<int:reading_id>')
@login_required
def daily_result(reading_id):
    reading = database.get_reading(g.user['id'], reading_id)
    if not reading or reading['spread_type'] != 'daily' or len(reading['cards']) != 1:
        abort(404)
    return redirect(url_for('tarot.result', reading_id=reading_id))


@tarot.route('/profile/name', methods=['GET', 'POST'])
@login_required
def edit_name():
    error = None
    value = database.greeting_name(g.user)
    if request.method == 'POST':
        require_csrf()
        value = request.form.get('name', '')
        try:
            database.set_preferred_name(g.user['id'], value)
        except ValueError as exc:
            error = str(exc)
        else:
            flash('Имя сохранено.')
            return redirect(url_for('magic'))
    return render_template('tarot/profile.html', value=value, error=error), 400 if error else 200


@tarot.get('/animations')
@login_required
def animation_gallery():
    cards = sorted(ready_arcana(current_app.static_folder), key=lambda card: card['number'])
    return render_template('tarot/animation_gallery.html', cards=cards, active='spreads')


def get_gallery_card(arcana_id):
    card = next((card for card in ready_arcana(current_app.static_folder) if card['id'] == arcana_id), None)
    if card is None:
        abort(404)
    return card


@tarot.get('/animations/<arcana_id>')
@login_required
def gallery_card(arcana_id):
    card = get_gallery_card(arcana_id)
    return render_template('tarot/wheel_demo.html', award=None, card=card, gallery=True, autoplay=True,
                           allow_debug=False, animation_script=ANIMATION_RESOURCES[card['animation_key']][0])


@tarot.get('/animations/<arcana_id>/interpretation')
@login_required
def gallery_interpretation(arcana_id):
    return render_template('tarot/interpretation.html', award=None, card=get_gallery_card(arcana_id), gallery=True)


@tarot.get('/devil-moth-demo')
@login_required
def devil_moth_demo():
    return render_animation_demo('devil')


# Keep the original local comparison link for the bird.
@tarot.get('/devil-demo')
@login_required
def devil_bird_demo():
    return render_animation_demo('devil', bird_preview=True)


# Development playback does not write to history.
@tarot.get('/<arcana_id>-demo')
@login_required
def animation_demo(arcana_id):
    return render_animation_demo(arcana_id)


def render_animation_demo(arcana_id, *, bird_preview=False):
    if current_app.config["PRODUCTION"]:
        abort(404)
    card = ARCANA.get(arcana_id)
    if card is None or card['animation_key'] not in ANIMATION_RESOURCES:
        abort(404)
    script = ANIMATION_RESOURCES[card['animation_key']][0]
    if bird_preview:
        script = 'js/devil-story.js'
        card = dict(card, shots=(
            (9.74, 'Птица на камне'), (11.32, 'Взлёт'),
            (13.43, 'Цепь обвивает лапу'), (15.82, 'Посадка'),
            (17.52, 'Раскрытое кольцо'), (18.45, 'Свободная лапа'),
            (20.36, 'Полёт'), (22.52, 'Сборка фразы'), (24.40, 'Финал'),
        ))
    return render_template('tarot/wheel_demo.html', autoplay=True, allow_debug=True,
                           card=card, award=None, animation_script=script)


@tarot.get('/<arcana_id>-demo/interpretation')
@login_required
def demo_interpretation(arcana_id):
    if current_app.config["PRODUCTION"]:
        abort(404)
    card = ARCANA.get(arcana_id)
    if card is None or card['animation_key'] not in ANIMATION_RESOURCES:
        abort(404)
    return render_template('tarot/interpretation.html', award=None, card=card)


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
