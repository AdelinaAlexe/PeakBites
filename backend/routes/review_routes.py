from flask import Blueprint, jsonify, request
from flask_jwt_extended import jwt_required

from models.constants import MAX_COMENTARIU, MIN_COMENTARIU, REVIEW_TARGETS
from services.firebase_service import LOCALURI, RECENZII, TRASEE
from utils.helpers import current_user, firebase, is_int, now_iso, round_1, valid_key

reviews_bp = Blueprint('reviews', __name__, url_prefix='/api/reviews')

TARGET_NODES = {'local': LOCALURI, 'itinerary': TRASEE}


def reviews_for(target_type, target_id):
    """Reviews of one local / itinerary, newest first."""
    reviews = [r for r in firebase().find_by(RECENZII, 'target_id', target_id) if r.get('target_type') == target_type]
    return sorted(reviews, key=lambda r: r.get('created_at', ''), reverse=True)


def summarize(reviews):
    total = len(reviews)
    medie = round_1(sum(r['nota'] for r in reviews) / total) if total else 0
    return {'medie': medie, 'total': total}


@reviews_bp.get('')
def get_reviews():
    target_type = request.args.get('target_type')
    target_id = request.args.get('target_id', '')
    if target_type not in REVIEW_TARGETS or not target_id:
        return jsonify(error='Parametrii target_type și target_id sunt obligatorii.'), 400
    if not valid_key(target_id):
        return jsonify(medie=0, total=0, reviews=[])

    reviews = reviews_for(target_type, target_id)
    return jsonify(**summarize(reviews), reviews=reviews)


@reviews_bp.post('')
@jwt_required()
def add_review():
    user = current_user()
    if not user:
        return jsonify(error='Autentificare necesară sau token invalid.'), 401

    data = request.get_json(silent=True) or {}
    target_type = data.get('target_type')
    # ArcGIS ObjectIds may arrive as numbers
    target_id = str(data['target_id']) if is_int(data.get('target_id')) else data.get('target_id')
    nota = data.get('nota')
    comentariu = data.get('comentariu')
    comentariu = comentariu.strip() if isinstance(comentariu, str) else ''

    if (
        target_type not in REVIEW_TARGETS
        or not valid_key(target_id)
        or not is_int(nota)
        or not 1 <= nota <= 5
        or not MIN_COMENTARIU <= len(comentariu) <= MAX_COMENTARIU
    ):
        return jsonify(error=f'Recenzie invalidă (nota 1–5, comentariu {MIN_COMENTARIU}–{MAX_COMENTARIU} caractere).'), 400

    fb = firebase()
    if not fb.exists(TARGET_NODES[target_type], target_id):
        return jsonify(error='Localul sau traseul nu există.'), 404
    if any(r.get('user_id') == user['id'] for r in reviews_for(target_type, target_id)):
        return jsonify(error='Ai adăugat deja o recenzie aici.'), 409

    review = {
        'target_type': target_type,
        'target_id': target_id,
        'user_id': user['id'],
        'user_nume': user['nume'],
        'nota': nota,
        'comentariu': comentariu,
        'created_at': now_iso(),
    }
    review['id'] = fb.create(RECENZII, review)
    return jsonify(review), 201
