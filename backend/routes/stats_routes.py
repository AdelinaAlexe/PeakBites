from collections import Counter, defaultdict

from flask import Blueprint, jsonify

from models.constants import MASIVE, TIPURI_LOCAL
from routes.review_routes import summarize
from services.firebase_service import LOCALURI, RECENZII
from utils.helpers import firebase

stats_bp = Blueprint('stats', __name__, url_prefix='/api/stats')

# altitude intervals for the dashboard chart: (label, minimum inclusive, maximum exclusive)
ALTITUDINI = (('<1000', 0, 1000), ('1000-1500', 1000, 1500), ('1500-2000', 1500, 2000), ('>2000', 2000, 10000))
TOP = 5


def altitude_bucket(altitudine):
    for label, low, high in ALTITUDINI:
        if low <= altitudine < high:
            return label
    return None


@stats_bp.get('')
def get_stats():
    fb = firebase()
    localuri = [l for l in fb.get_all(LOCALURI) if l.get('status', 'aprobat') == 'aprobat']

    reviews_by_local = defaultdict(list)
    for review in fb.get_all(RECENZII):
        if review.get('target_type') == 'local':
            reviews_by_local[review.get('target_id')].append(review)

    pe_masiv = Counter(l.get('masiv') for l in localuri)
    pe_tip = Counter(l.get('tip_local') for l in localuri)
    pe_altitudine = Counter(altitude_bucket(l.get('altitudine', 0)) for l in localuri)

    # average rating per massif, from the reviews of its locals
    rating_pe_masiv = {}
    for masiv in MASIVE:
        reviews = [r for l in localuri if l.get('masiv') == masiv for r in reviews_by_local.get(l['id'], [])]
        rating_pe_masiv[masiv] = summarize(reviews)

    rated = []
    for local in localuri:
        stats = summarize(reviews_by_local.get(local['id'], []))
        if stats['total']:
            rated.append({'id': local['id'], 'nume': local.get('nume'), 'masiv': local.get('masiv'), **stats})
    rated.sort(key=lambda l: (l['medie'], l['total']), reverse=True)

    altitudini = [l['altitudine'] for l in localuri if isinstance(l.get('altitudine'), (int, float))]
    return jsonify({
        'total_localuri': len(localuri),
        'total_recenzii': sum(len(r) for r in reviews_by_local.values()),
        'altitudine_medie': round(sum(altitudini) / len(altitudini)) if altitudini else 0,
        # every category is present (0 when empty), so the charts keep the same order
        'pe_masiv': {masiv: pe_masiv.get(masiv, 0) for masiv in MASIVE},
        'pe_tip': {tip: pe_tip.get(tip, 0) for tip in TIPURI_LOCAL},
        'pe_altitudine': {label: pe_altitudine.get(label, 0) for label, _, _ in ALTITUDINI},
        'rating_pe_masiv': rating_pe_masiv,
        'top_localuri': rated[:TOP],
    })
