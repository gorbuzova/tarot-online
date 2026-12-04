from flask import Flask, g, redirect, render_template, session, url_for

from pathlib import Path
from dotenv import load_dotenv

import auth
import database
import daily_cards
import tarot
from config import load_config


def create_app(test_config=None):
    if not (test_config and test_config.get("TESTING")):
        load_dotenv(Path(__file__).with_name(".env"), override=False)
    app = Flask(__name__, instance_relative_config=True)
    app.config.update(load_config(app.instance_path))
    if test_config is not None:
        app.config.update(test_config)
    database.init_app(app)
    auth.init_app(app)
    app.register_blueprint(tarot.tarot)
    app.jinja_env.globals["greeting_name"] = database.greeting_name

    @app.before_request
    def load_current_user():
        user_id = session.get("user_id")
        g.user = None
        if user_id is not None:
            if type(user_id) is int:
                g.user = database.get_user(user_id)
            if g.user is None:
                session.pop("user_id", None)

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/magic")
    def magic():
        if g.user is not None:
            return render_template("tarot/home.html", spreads=tarot.SPREADS, active="spreads", award=daily_cards.latest_award(g.user["id"]), arcana=tarot.ARCANA)
        return render_template("magic.html")

    @app.get("/magic/start")
    def magic_start():
        # The portfolio button explicitly requests the movie. Ordinary tarot navigation doesn't.
        if g.user is not None:
            award = daily_cards.latest_award(g.user["id"])
            if award is not None:
                session["animation_pending"] = award["id"]
                return redirect(url_for("tarot.card_animation", award_id=award["id"]))
        return redirect(url_for("magic"))

    return app
