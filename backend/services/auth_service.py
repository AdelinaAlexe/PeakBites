import re

import bcrypt

ROLURI_INREGISTRARE = ('utilizator', 'proprietar')
ROLURI = ROLURI_INREGISTRARE + ('admin',)

EMAIL_RE = re.compile(r'^[^\s@]+@[^\s@]+\.[^\s@]+$')
MIN_NUME = 2
MIN_PAROLA = 6
MAX_PAROLA_BYTES = 72  # bcrypt only uses the first 72 bytes


def normalize_email(email):
    return str(email or '').strip().lower()


def hash_password(parola):
    return bcrypt.hashpw(parola.encode(), bcrypt.gensalt()).decode()


def check_password(parola, parola_hash):
    if not parola_hash:
        return False
    try:
        return bcrypt.checkpw(parola.encode(), parola_hash.encode())
    except ValueError:
        # password longer than 72 bytes or malformed hash
        return False


def public_user(user):
    """The user as the frontend expects it: { id, nume, email, rol }."""
    return {
        'id': user['id'],
        'nume': user['nume'],
        'email': user['email'],
        'rol': user['rol'],
    }


def validate_registration(data):
    """Returns (clean data, None) or (None, error message)."""
    nume = str(data.get('nume') or '').strip()
    email = normalize_email(data.get('email'))
    parola = data.get('parola')
    rol = data.get('rol')

    if (
        len(nume) < MIN_NUME
        or not EMAIL_RE.match(email)
        or not isinstance(parola, str)
        or len(parola) < MIN_PAROLA
        or len(parola.encode()) > MAX_PAROLA_BYTES
        or rol not in ROLURI_INREGISTRARE
    ):
        return None, 'Date de înregistrare invalide.'
    return {'nume': nume, 'email': email, 'parola': parola, 'rol': rol}, None
