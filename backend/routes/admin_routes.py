from flask import Blueprint, current_app, jsonify, request
from flask_jwt_extended import get_jwt_identity

from models.constants import MAX_MOTIV
from services.arcgis_service import ArcGISError
from services.auth_service import ROLURI, public_user
from services.firebase_service import LOCALURI, PROPUNERI, UTILIZATORI
from utils.decorators import role_required
from utils.helpers import arcgis, firebase, now_iso, valid_key

admin_bp = Blueprint('admin', __name__, url_prefix='/api/admin')

STATUSURI = ('in_asteptare', 'aprobat', 'respins')
LOCAL_FIELDS = ('nume', 'tip_local', 'specific_culinar', 'masiv', 'altitudine', 'lat', 'lng', 'program', 'pret_mediu')


def pending_proposal(proposal_id):
    """(proposal, None) or (None, error response) for a proposal still waiting for a decision."""
    proposal = firebase().get_by_id(PROPUNERI, proposal_id) if valid_key(proposal_id) else None
    if not proposal:
        return None, (jsonify(error='Propunerea nu există.'), 404)
    if proposal.get('status') != 'in_asteptare':
        return None, (jsonify(error='Propunerea a fost deja procesată.'), 409)
    return proposal, None


# ---------- proposals

@admin_bp.get('/propuneri')
@role_required('admin')
def list_proposals():
    status = request.args.get('status')
    fb = firebase()
    if status:
        if status not in STATUSURI:
            return jsonify(error=f"Status invalid. Valori permise: {', '.join(STATUSURI)}."), 400
        proposals = fb.find_by(PROPUNERI, 'status', status)
    else:
        proposals = fb.get_all(PROPUNERI)

    # owner name for the admin list
    names = {}
    for proposal in proposals:
        owner_id = proposal.get('owner_id')
        if owner_id not in names:
            owner = fb.get_by_id(UTILIZATORI, owner_id) if valid_key(owner_id) else None
            names[owner_id] = owner.get('nume') if owner else None
        proposal['owner_nume'] = names[owner_id]
    return jsonify(sorted(proposals, key=lambda p: p.get('created_at', ''), reverse=True))


@admin_bp.post('/propuneri/<proposal_id>/aproba')
@role_required('admin')
def approve_proposal(proposal_id):
    proposal, error = pending_proposal(proposal_id)
    if error:
        return error

    local = {field: proposal[field] for field in LOCAL_FIELDS if field in proposal}
    try:
        object_id = arcgis().add_feature(local)
    except ArcGISError as err:
        current_app.logger.error('ArcGIS add failed: %s', err)
        return jsonify(error='Localul nu a putut fi adăugat pe hartă. Propunerea a rămas în așteptare.'), 502

    # same key as the ArcGIS ObjectId, like the seeded locals
    local_id = str(object_id)
    local.update(arcgis_objectid=object_id, owner_id=proposal['owner_id'], status='aprobat')
    fb = firebase()
    try:
        fb.set(LOCALURI, local_id, local)
        fb.update(PROPUNERI, proposal_id, {'status': 'aprobat', 'local_id': local_id, 'decided_at': now_iso()})
    except Exception:
        # keep the map and the database in sync: undo the ArcGIS add
        try:
            arcgis().delete_feature(object_id)
        except ArcGISError as err:
            current_app.logger.error('ArcGIS rollback failed for ObjectId %s: %s', object_id, err)
        raise

    return jsonify({**local, 'id': local_id})


@admin_bp.post('/propuneri/<proposal_id>/respinge')
@role_required('admin')
def reject_proposal(proposal_id):
    _, error = pending_proposal(proposal_id)
    if error:
        return error

    motiv = (request.get_json(silent=True) or {}).get('motiv', '')
    motiv = motiv.strip() if isinstance(motiv, str) else ''
    if len(motiv) > MAX_MOTIV:
        return jsonify(error=f'Motivul poate avea maxim {MAX_MOTIV} de caractere.'), 400

    changes = {'status': 'respins', 'motiv': motiv, 'decided_at': now_iso()}
    firebase().update(PROPUNERI, proposal_id, changes)
    return jsonify({**firebase().get_by_id(PROPUNERI, proposal_id)})


# ---------- users and roles

@admin_bp.get('/utilizatori')
@role_required('admin')
def list_users():
    users = sorted(firebase().get_all(UTILIZATORI), key=lambda u: u.get('nume', '').lower())
    return jsonify([public_user(u) for u in users])


@admin_bp.patch('/utilizatori/<user_id>/rol')
@role_required('admin')
def change_role(user_id):
    rol = (request.get_json(silent=True) or {}).get('rol')
    if rol not in ROLURI:
        return jsonify(error=f"Rol invalid. Valori permise: {', '.join(ROLURI)}."), 400
    if user_id == get_jwt_identity():
        return jsonify(error='Nu îți poți schimba propriul rol.'), 400

    fb = firebase()
    user = fb.get_by_id(UTILIZATORI, user_id) if valid_key(user_id) else None
    if not user:
        return jsonify(error='Utilizatorul nu există.'), 404
    # the new role is used from the user's next login (it is stored in the token)
    fb.update(UTILIZATORI, user_id, {'rol': rol})
    return jsonify(public_user({**user, 'rol': rol}))


@admin_bp.patch('/localuri/<local_id>/owner')
@role_required('admin')
def set_owner(local_id):
    """Assigns an existing local (e.g. from the seed data) to an owner account."""
    owner_id = (request.get_json(silent=True) or {}).get('owner_id')
    fb = firebase()
    local = fb.get_by_id(LOCALURI, local_id) if valid_key(local_id) else None
    if not local:
        return jsonify(error='Localul nu există.'), 404
    owner = fb.get_by_id(UTILIZATORI, owner_id) if valid_key(owner_id) else None
    if not owner or owner.get('rol') != 'proprietar':
        return jsonify(error='owner_id trebuie să fie un utilizator cu rolul proprietar.'), 400

    fb.update(LOCALURI, local_id, {'owner_id': owner_id})
    return jsonify({**local, 'owner_id': owner_id})
