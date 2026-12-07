import os
from datetime import timedelta

from dotenv import load_dotenv

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
load_dotenv(os.path.join(BASE_DIR, '.env'))


class Config:
    FLASK_ENV = os.getenv('FLASK_ENV', 'production')
    DEBUG = FLASK_ENV == 'development'
    PORT = int(os.getenv('FLASK_PORT', '5000'))

    JWT_SECRET_KEY = os.getenv('JWT_SECRET_KEY')
    JWT_ACCESS_TOKEN_EXPIRES = timedelta(hours=24)

    # relative paths are resolved from the backend folder
    FIREBASE_CREDENTIALS_PATH = os.path.join(
        BASE_DIR, os.getenv('FIREBASE_CREDENTIALS_PATH', 'firebase-credentials.json')
    )
    FIREBASE_DATABASE_URL = os.getenv('FIREBASE_DATABASE_URL')

    ARCGIS_API_KEY = os.getenv('ARCGIS_API_KEY')

    REQUIRED = ['JWT_SECRET_KEY', 'FIREBASE_DATABASE_URL']

    @classmethod
    def validate(cls):
        missing = [name for name in cls.REQUIRED if not getattr(cls, name)]
        if missing:
            raise RuntimeError(f"Missing values in backend/.env: {', '.join(missing)}")
        if not os.path.isfile(cls.FIREBASE_CREDENTIALS_PATH):
            raise RuntimeError(f"Firebase key file not found: {cls.FIREBASE_CREDENTIALS_PATH}")
