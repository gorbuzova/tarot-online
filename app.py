from flask import Flask, g, render_template, session

import database
from config import load_config


def create_app(test_config=None):
    app = Flask(__name__, instance_relative_config=True)
    app.config.update(load_config(app.instance_path))
    if test_config is not None:
        app.config.update(test_config)
    database.init_app(app)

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
        return render_template("magic.html")

    return app
