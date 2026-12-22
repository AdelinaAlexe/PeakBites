from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt, get_jwt_identity

from services.arcgis_service import LAYER_FIELDS, ArcGISError
from services.firebase_service import LOCALURI, PROPUNERI
from services.local_service import invalid_message, validate_edit, validate_proposal
from utils.decorators import role_required
from utils.helpers import arcgis, firebase, now_iso, valid_key

localuri_bp = Blueprint('localuri', __name__, url_prefix='/api/localuri')

NOT_FOUND = 'Localul nu există.'
ARCGIS_DOWN = 'Harta nu a putut fi actualizată. Încearcă din nou.'


def sorted_newest(items):
    return sorted(items, key=lambda item: item.get('created_at', ''), reverse=True)


# ---------- owner: own locals

@localuri_bp.get('/mine')
@role_required('proprietar')
def my_localuri():
    return jsonify(firebase().find_by(LOCALURI, 'owner_id', get_jwt_identity()))


@localuri_bp.put('/<local_id>')
@role_required('proprietar', 'admin')
def edit_local(local_id):
    fb = firebase()
    local = fb.get_by_id(LOCALURI, local_id) if valid_key(local_id) else None
    if not local:
        return jsonify(error=NOT_FOUND), 404
    if get_jwt().get('rol') != 'admin' and local.get('owner_id') != get_jwt_identity():
        return jsonify(error='Poți edita doar localurile tale.'), 403

    changes, invalid = validate_edit(request.get_json(silent=True))
    if invalid:
        return jsonify(error=invalid_message(invalid)), 400

    # the map is updated first: if ArcGIS fails, Firebase stays unchanged (no desync)
    map_changes = {k: v for k, v in changes.items() if k in LAYER_FIELDS}
    if map_changes:
        try:
            arcgis().update_feature(local['arcgis_objectid'], map_changes)
        except ArcGISError as error:
            current_app.logger.error('ArcGIS update failed: %s', error)
            return jsonify(error=ARCGIS_DOWN), 502

    fb.update(LOCALURI, local_id, changes)
    return jsonify({**local, **changes})


# ---------- owner: proposals for new locals

@localuri_bp.post('/propuneri')
@role_required('proprietar')
def propose_local():
    data, invalid = validate_proposal(request.get_json(silent=True))
    if invalid:
        return jsonify(error=invalid_message(invalid)), 400

    proposal = {**data, 'owner_id': get_jwt_identity(), 'status': 'in_asteptare', 'created_at': now_iso()}
    proposal['id'] = firebase().create(PROPUNERI, proposal)
    return jsonify(proposal), 201


@localuri_bp.get('/propuneri/mine')
@role_required('proprietar')
def my_proposals():
    return jsonify(sorted_newest(firebase().find_by(PROPUNERI, 'owner_id', get_jwt_identity())))


# ---------- public details (program, price) for the map panel

@localuri_bp.get('/<local_id>')
def get_local(local_id):
    local = firebase().get_by_id(LOCALURI, local_id) if valid_key(local_id) else None
    if not local:
        return jsonify(error=NOT_FOUND), 404
    return jsonify(local)
