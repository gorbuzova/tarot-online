"""Production entry point for Gunicorn on Amvera."""
import os

from app import create_app

os.environ['APP_ENV'] = 'production'
os.environ['FLASK_DEBUG'] = '0'
os.environ.setdefault('DATABASE_PATH', '/data/tarot.sqlite3')

app = create_app()
