from flask import Flask, Response, abort, g, jsonify, redirect, render_template, request, session, url_for

import hmac
from pathlib import Path
from sqlite3 import Error as SQLiteError
from urllib.parse import urlsplit

from markupsafe import escape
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

    @app.after_request
    def security_headers(response):
        response.headers["X-Content-Type-Options"] = "nosniff"
        if app.config["PRODUCTION"]:
            response.headers["X-Frame-Options"] = "DENY"
            response.headers["Strict-Transport-Security"] = "max-age=31536000"
        return response

    @app.get("/healthz")
    def health():
        try:
            database.get_db().execute("SELECT id FROM users LIMIT 1").fetchone()
        except SQLiteError:
            return jsonify(status="unavailable"), 503, {"Cache-Control": "no-store"}
        return jsonify(status="ok"), 200, {"Cache-Control": "no-store"}

    # The configured HTTPS callback identifies the public host behind the proxy.
    callback = urlsplit(app.config["YANDEX_REDIRECT_URI"])
    public_origin = (f"https://{callback.netloc}" if app.config["PRODUCTION"]
                     and callback.scheme == "https" and callback.hostname
                     and not callback.username and not callback.password else None)

    # Derive a separate proof for IndexNow without publishing the Flask session key.
    indexnow_key = hmac.new(
        app.secret_key.encode(), f"indexnow:v1:{public_origin}".encode(), "sha256"
    ).hexdigest() if public_origin else None

    @app.get("/<string:proof>.txt")
    def indexnow_proof(proof):
        if not indexnow_key or not proof.isascii() or not hmac.compare_digest(proof, indexnow_key):
            abort(404)
        return Response(indexnow_key, mimetype="text/plain")

    @app.get("/robots.txt")
    def robots():
        rules = ["User-agent: *", "Disallow: /auth/", "Disallow: /magic/", "Disallow: /healthz"]
        if public_origin:
            rules.append(f"Sitemap: {public_origin}{url_for('sitemap')}")
        return Response("\n".join(rules) + "\n", mimetype="text/plain")

    @app.get("/sitemap.xml")
    def sitemap():
        if not public_origin:
            abort(404)
        page_url = escape(public_origin + url_for("magic"))
        return Response(
            '<?xml version="1.0" encoding="UTF-8"?>'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">'
            f'<url><loc>{page_url}</loc></url></urlset>',
            mimetype="application/xml",
        )

    @app.get("/")
    def index():
        return render_template("index.html")

    @app.get("/taro", strict_slashes=False)
    def tarot_entry():
        return redirect(url_for("magic"), code=308)

    @app.get("/magic")
    def magic():
        if g.user is not None:
            award, created = (daily_cards.get_or_issue_card(g.user["id"], with_status=True)
                              if request.method == "GET" else (None, False))
            if created:
                session["animation_pending"] = award["id"]
                return redirect(url_for("tarot.card_animation", award_id=award["id"]))
            return render_template("tarot/home.html", spreads=tarot.HOME_SPREADS, active="spreads", award=award)
        return render_template("magic.html", canonical_url=public_origin + url_for("magic") if public_origin else None)

    @app.get("/magic/start")
    def magic_start():
        # The portfolio entry explicitly requests a playback of the current award.
        if g.user is not None and request.method == "GET":
            award = daily_cards.get_or_issue_card(g.user["id"])
            session["animation_pending"] = award["id"]
            return redirect(url_for("tarot.card_animation", award_id=award["id"]))
        return redirect(url_for("magic"))

    return app
