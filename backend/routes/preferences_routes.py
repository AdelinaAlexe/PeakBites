from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from models.constants import MAX_ALTITUDINE, MAX_BUGET, SPECIFICURI_CULINARE
from services.firebase_service import PREFERINTE
from utils.helpers import firebase, is_number

preferences_bp = Blueprint('preferences', __name__, url_prefix='/api/preferences')


def normalize(prefs):
    # Firebase does not store null values or empty lists, so missing fields get their defaults
    prefs = prefs or {}
    return {
        'buget': prefs.get('buget'),
        'specific': prefs.get('specific') or [],
        'altitudine_max': prefs.get('altitudine_max'),
    }


def nullable_number_in(value, minimum, maximum):
    return value is None or (is_number(value) and minimum <= value <= maximum)


@preferences_bp.get('')
@jwt_required()
def get_preferences():
    return jsonify(normalize(firebase().get_by_id(PREFERINTE, get_jwt_identity())))


@preferences_bp.put('')
@jwt_required()
def save_preferences():
    data = request.get_json(silent=True) or {}
    prefs = {
        'buget': data.get('buget'),
        'specific': data.get('specific') if data.get('specific') is not None else [],
        'altitudine_max': data.get('altitudine_max'),
    }
    specific = prefs['specific']

    if (
        not nullable_number_in(prefs['buget'], 0, MAX_BUGET)
        or not nullable_number_in(prefs['altitudine_max'], 0, MAX_ALTITUDINE)
        or not isinstance(specific, list)
        or not all(s in SPECIFICURI_CULINARE for s in specific)
    ):
        return jsonify(error='Preferințe invalide.'), 400

    prefs['specific'] = list(dict.fromkeys(specific))  # without duplicates
    # preferinte/{user_id}: 1:1 with the user
    firebase().set(PREFERINTE, get_jwt_identity(), {k: v for k, v in prefs.items() if v is not None})
    return jsonify(normalize(prefs))
