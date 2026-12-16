from datetime import datetime, timezone

from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import create_access_token, get_jwt_identity, jwt_required

from services.auth_service import (
    check_password,
    hash_password,
    normalize_email,
    public_user,
    validate_registration,
)
from services.firebase_service import UTILIZATORI

auth_bp = Blueprint('auth', __name__, url_prefix='/api/auth')


def firebase():
    return current_app.extensions['firebase']


def auth_response(user, status=200):
    token = create_access_token(identity=user['id'], additional_claims={'rol': user['rol']})
    return jsonify(token=token, user=public_user(user)), status


@auth_bp.post('/register')
def register():
    data, error = validate_registration(request.get_json(silent=True) or {})
    if error:
        return jsonify(error=error), 400

    fb = firebase()
    if fb.get_user_by_email(data['email']):
        return jsonify(error='Există deja un cont cu acest email.'), 409

    user = {
        'nume': data['nume'],
        'email': data['email'],
        'parola_hash': hash_password(data['parola']),
        'rol': data['rol'],
        'created_at': datetime.now(timezone.utc).isoformat(),
    }
    user['id'] = fb.create(UTILIZATORI, user)
    return auth_response(user, 201)


@auth_bp.post('/login')
def login():
    data = request.get_json(silent=True) or {}
    email = normalize_email(data.get('email'))
    parola = data.get('parola')
    if not email or not isinstance(parola, str) or not parola:
        return jsonify(error='Completează emailul și parola.'), 400

    user = firebase().get_user_by_email(email)
    # same message for an unknown email and a wrong password
    if not user or not check_password(parola, user.get('parola_hash')):
        return jsonify(error='Email sau parolă incorectă.'), 401
    return auth_response(user)


@auth_bp.get('/me')
@jwt_required()
def me():
    user = firebase().get_by_id(UTILIZATORI, get_jwt_identity())
    if not user:
        return jsonify(error='Autentificare necesară sau token invalid.'), 401
    return jsonify(user=public_user(user))
