import re
from datetime import datetime, timezone

from flask import current_app
from flask_jwt_extended import get_jwt_identity

from services.firebase_service import UTILIZATORI

# Firebase keys cannot contain . # $ [ ] /
KEY_RE = re.compile(r'^[A-Za-z0-9_-]{1,128}$')


def firebase():
    return current_app.extensions['firebase']


def arcgis():
    return current_app.extensions['arcgis']


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def valid_key(value):
    """True if the value can be used as a Firebase key (ids coming from the URL or the body)."""
    return isinstance(value, str) and bool(KEY_RE.match(value))


def is_number(value):
    # bool is a subclass of int in Python, so True/False must be excluded explicitly
    return isinstance(value, (int, float)) and not isinstance(value, bool) and value == value and abs(value) != float('inf')


def is_int(value):
    return isinstance(value, int) and not isinstance(value, bool)


def current_user():
    """The logged-in user from Firebase, or None if the account no longer exists."""
    user_id = get_jwt_identity()
    return firebase().get_by_id(UTILIZATORI, user_id) if valid_key(user_id) else None


def round_1(value):
    """Rounds to one decimal, half up (like Math.round in the frontend)."""
    return int(value * 10 + 0.5) / 10
