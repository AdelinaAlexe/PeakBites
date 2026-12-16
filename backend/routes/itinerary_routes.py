from collections import Counter, defaultdict

from flask import Blueprint, jsonify, request
from flask_jwt_extended import get_jwt_identity, jwt_required

from models.constants import MAX_DISTANTA, MAX_DURATA, MAX_TITLU
from routes.review_routes import summarize
from services.firebase_service import LOCALURI, RECENZII, TRASEE
from utils.helpers import current_user, firebase, is_number, now_iso, valid_key

itineraries_bp = Blueprint('itineraries', __name__, url_prefix='/api/itineraries')

NOT_FOUND = 'Traseul nu există.'


# ---------- helpers

def itinerary_reviews():
    """All itinerary reviews grouped by itinerary id (one read for the whole list)."""
    grouped = defaultdict(list)
    for review in firebase().get_all(RECENZII):
        if review.get('target_type') == 'itinerary':
            grouped[review.get('target_id')].append(review)
    return grouped


def to_response(it, user_id, reviews_by_id):
    """Firebase itinerary -> the Itinerary object the frontend expects."""
    likes = it.get('likes') or {}
    stats = summarize(reviews_by_id.get(it['id'], []))
    distanta = it.get('distanta', 0)
    durata = it.get('durata', 0)
    return {
        'id': it['id'],
        'titlu': it.get('titlu', ''),
        'descriere': it.get('descriere', ''),
        'autor': it.get('autor', {}),
        'masiv': it.get('masiv', ''),
        'dificultate': it.get('dificultate', 'Ușor'),
        'localuri': it.get('localuri', []),
        'ruta': it.get('ruta', []),
        'distanta': distanta,
        'durata': durata,
        'distanta_km': distanta,
        'durata_ore': round(durata / 60, 1),
        'public': it.get('public', False),
        'created_at': it.get('created_at', ''),
        'likes': len(likes),
        'liked_by_me': bool(user_id) and user_id in likes,
        'medie_note': stats['medie'],
        'nr_recenzii': stats['total'],
    }


def to_response_list(items, user_id):
    reviews_by_id = itinerary_reviews()
    items = sorted(items, key=lambda it: it.get('created_at', ''), reverse=True)
    return [to_response(it, user_id, reviews_by_id) for it in items]


def find_own(itinerary_id, user_id):
    """(itinerary, None) or (None, error response) for an itinerary the user must own."""
    it = firebase().get_by_id(TRASEE, itinerary_id) if valid_key(itinerary_id) else None
    if not it:
        return None, (jsonify(error=NOT_FOUND), 404)
    if it.get('autor', {}).get('id') != user_id:
        return None, (jsonify(error='Nu poți modifica acest traseu.'), 403)
    return it, None


def valid_point(point):
    return (
        isinstance(point, list) and len(point) == 2 and all(is_number(c) for c in point)
        and -180 <= point[0] <= 180 and -90 <= point[1] <= 90
    )


def valid_stop(stop):
    return isinstance(stop, dict) and valid_key(stop.get('id')) and isinstance(stop.get('nume'), str)


def main_masiv(localuri):
    """The massif most of the stops belong to (from the localuri saved in Firebase)."""
    fb = firebase()
    masive = [
        local.get('masiv')
        for local in (fb.get_by_id(LOCALURI, stop['id']) for stop in localuri)
        if local and local.get('masiv')
    ]
    return Counter(masive).most_common(1)[0][0] if masive else ''


# ---------- endpoints

@itineraries_bp.get('')
@jwt_required(optional=True)
def public_feed():
    items = firebase().find_by(TRASEE, 'public', True)
    return jsonify(to_response_list(items, get_jwt_identity()))


@itineraries_bp.get('/mine')
@jwt_required()
def my_itineraries():
    user_id = get_jwt_identity()
    items = firebase().find_by(TRASEE, 'autor/id', user_id)
    return jsonify(to_response_list(items, user_id))


@itineraries_bp.post('')
@jwt_required()
def create_itinerary():
    user = current_user()
    if not user:
        return jsonify(error='Autentificare necesară sau token invalid.'), 401

    data = request.get_json(silent=True) or {}
    titlu = data.get('titlu')
    titlu = titlu.strip() if isinstance(titlu, str) else ''
    localuri = data.get('localuri')
    distanta = data.get('distanta')
    durata = data.get('durata')
    ruta = data.get('ruta')

    if (
        not titlu or len(titlu) > MAX_TITLU
        or not isinstance(localuri, list) or not all(valid_stop(s) for s in localuri)
        or not is_number(distanta) or not 0 <= distanta <= MAX_DISTANTA
        or not is_number(durata) or not 0 <= durata <= MAX_DURATA
        or not isinstance(ruta, list) or len(ruta) < 2 or not all(valid_point(p) for p in ruta)
    ):
        return jsonify(error='Date de traseu invalide.'), 400

    localuri = [{'id': s['id'], 'nume': s['nume']} for s in localuri]
    it = {
        'titlu': titlu,
        'descriere': '',
        'autor': {'id': user['id'], 'nume': user['nume']},
        'masiv': main_masiv(localuri),
        'dificultate': 'Ușor',
        'localuri': localuri,
        'distanta': distanta,  # km
        'durata': durata,      # minutes
        'ruta': ruta,          # [[lng, lat], ...]
        'public': False,
        'created_at': now_iso(),
    }
    it['id'] = firebase().create(TRASEE, it)
    return jsonify(to_response(it, user['id'], {})), 201


@itineraries_bp.patch('/<itinerary_id>')
@jwt_required()
def set_public(itinerary_id):
    """Publishes an itinerary in the community feed ({ "public": true }) or hides it again."""
    user_id = get_jwt_identity()
    it, error = find_own(itinerary_id, user_id)
    if error:
        return error

    public = (request.get_json(silent=True) or {}).get('public')
    if not isinstance(public, bool):
        return jsonify(error="Câmpul 'public' trebuie să fie true sau false."), 400

    firebase().update(TRASEE, itinerary_id, {'public': public})
    it['public'] = public
    return jsonify(to_response(it, user_id, itinerary_reviews()))


@itineraries_bp.delete('/<itinerary_id>')
@jwt_required()
def delete_itinerary(itinerary_id):
    _, error = find_own(itinerary_id, get_jwt_identity())
    if error:
        return error

    fb = firebase()
    for review in fb.find_by(RECENZII, 'target_id', itinerary_id):
        if review.get('target_type') == 'itinerary':
            fb.delete(RECENZII, review['id'])
    fb.delete(TRASEE, itinerary_id)
    return jsonify({})


@itineraries_bp.post('/<itinerary_id>/like')
@jwt_required()
def toggle_like(itinerary_id):
    user_id = get_jwt_identity()
    if not valid_key(user_id):
        return jsonify(error='Autentificare necesară sau token invalid.'), 401
    fb = firebase()
    if not valid_key(itinerary_id) or not fb.exists(TRASEE, itinerary_id):
        return jsonify(error=NOT_FOUND), 404

    likes_node = f'{TRASEE}/{itinerary_id}/likes'
    if fb.exists(likes_node, user_id):
        fb.delete(likes_node, user_id)
    else:
        fb.set(likes_node, user_id, True)

    likes = fb.get_by_id(TRASEE, itinerary_id).get('likes') or {}
    return jsonify(likes=len(likes), liked_by_me=user_id in likes)
