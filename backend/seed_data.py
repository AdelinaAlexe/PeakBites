"""Initial data for Firebase: the localuri from data/localuri.json and one admin account.

Usage (from the backend folder, with the venv active):
    python seed_data.py            # add / update the seed data
    python seed_data.py --clear    # delete the seeded localuri and the admin, then exit
"""
import argparse
import json
import os
from datetime import datetime, timezone

import bcrypt

from services.firebase_service import LOCALURI, PREFERINTE, UTILIZATORI, FirebaseService

DATA_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'data', 'localuri.json')


def load_localuri():
    with open(DATA_FILE, encoding='utf-8') as file:
        return json.load(file)


def admin_credentials():
    email = os.getenv('ADMIN_EMAIL', '').strip().lower()
    password = os.getenv('ADMIN_PASSWORD', '')
    if not email or not password:
        raise SystemExit('Set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env')
    return email, password


def seed_localuri(fb):
    localuri = load_localuri()
    for local in localuri:
        # the key is the ArcGIS ObjectID, so running the script again overwrites instead of duplicating
        fb.set(LOCALURI, str(local['arcgis_objectid']), {**local, 'status': 'aprobat'})
    print(f'localuri: {len(localuri)} saved')


def seed_admin(fb):
    email, password = admin_credentials()
    data = {
        'nume': 'Administrator',
        'email': email,
        'parola_hash': bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode(),
        'rol': 'admin',
    }
    existing = fb.get_user_by_email(email)
    if existing:
        fb.update(UTILIZATORI, existing['id'], data)
        print(f'admin: {email} updated')
    else:
        data['created_at'] = datetime.now(timezone.utc).isoformat()
        fb.create(UTILIZATORI, data)
        print(f'admin: {email} created')


def clear(fb):
    for local in load_localuri():
        fb.delete(LOCALURI, str(local['arcgis_objectid']))
    email, _ = admin_credentials()
    existing = fb.get_user_by_email(email)
    if existing:
        fb.delete(UTILIZATORI, existing['id'])
        fb.delete(PREFERINTE, existing['id'])
    print('seed data deleted')


def main():
    parser = argparse.ArgumentParser(description='Populate Firebase with initial data.')
    parser.add_argument('--clear', action='store_true', help='delete the seed data')
    args = parser.parse_args()

    fb = FirebaseService()
    if args.clear:
        clear(fb)
        return
    seed_localuri(fb)
    seed_admin(fb)


if __name__ == '__main__':
    main()
