"""Auth tests with an in-memory database (they do not touch Firebase).

Run from the backend folder:
    python -m unittest discover tests
"""
import itertools
import unittest
from datetime import timedelta

from flask_jwt_extended import create_access_token, decode_token

from app import create_app
from services.auth_service import hash_password
from utils.decorators import role_required


class FakeFirebase:
    def __init__(self):
        self.data = {}
        self.ids = itertools.count(1)

    def create(self, node, item):
        item_id = f'id{next(self.ids)}'
        self.data.setdefault(node, {})[item_id] = {k: v for k, v in item.items() if k != 'id'}
        return item_id

    def get_by_id(self, node, item_id):
        item = self.data.get(node, {}).get(item_id)
        return {**item, 'id': item_id} if item else None

    def get_user_by_email(self, email):
        for item_id, item in self.data.get('utilizatori', {}).items():
            if item['email'] == email.strip().lower():
                return {**item, 'id': item_id}
        return None

    def exists(self, node, item_id):
        return item_id in self.data.get(node, {})


class AuthTests(unittest.TestCase):
    def setUp(self):
        self.fb = FakeFirebase()
        self.app = create_app(firebase=self.fb)
        self.app.config['JWT_SECRET_KEY'] = 'test-secret-key-with-at-least-32-bytes'

        @self.app.get('/api/test/admin')
        @role_required('admin')
        def admin_only():
            return {'ok': True}

        self.client = self.app.test_client()

    def register(self, **overrides):
        body = {'nume': 'Ana Pop', 'email': 'Ana@Test.ro ', 'parola': 'parola123', 'rol': 'utilizator', **overrides}
        return self.client.post('/api/auth/register', json=body)

    def bearer(self, token):
        return {'Authorization': f'Bearer {token}'}

    # ---------- register

    def test_register_returns_token_and_public_user(self):
        res = self.register()
        self.assertEqual(res.status_code, 201)
        user = res.json['user']
        self.assertEqual(set(user), {'id', 'nume', 'email', 'rol'})
        self.assertEqual(user['email'], 'ana@test.ro')
        stored = self.fb.get_by_id('utilizatori', user['id'])
        self.assertNotEqual(stored['parola_hash'], 'parola123')
        with self.app.app_context():
            claims = decode_token(res.json['token'])
        self.assertEqual(claims['sub'], user['id'])
        self.assertEqual(claims['rol'], 'utilizator')
        self.assertIn('exp', claims)

    def test_register_rejects_invalid_data(self):
        for overrides in (
            {'nume': 'A'},
            {'email': 'not-an-email'},
            {'parola': '123'},
            {'parola': 'a' * 73},
            {'rol': 'admin'},
            {'rol': None},
        ):
            with self.subTest(overrides=overrides):
                res = self.register(**overrides)
                self.assertEqual(res.status_code, 400)
                self.assertEqual(res.json, {'error': 'Date de înregistrare invalide.'})

    def test_register_without_body(self):
        res = self.client.post('/api/auth/register', data='not json')
        self.assertEqual(res.status_code, 400)

    def test_register_duplicate_email(self):
        self.register()
        res = self.register(email='ana@test.ro')
        self.assertEqual(res.status_code, 409)
        self.assertEqual(res.json['error'], 'Există deja un cont cu acest email.')

    # ---------- login

    def test_login_ok(self):
        self.register()
        res = self.client.post('/api/auth/login', json={'email': ' ANA@test.ro', 'parola': 'parola123'})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['user']['nume'], 'Ana Pop')
        self.assertIn('token', res.json)

    def test_login_wrong_password_and_unknown_email_same_error(self):
        self.register()
        wrong = self.client.post('/api/auth/login', json={'email': 'ana@test.ro', 'parola': 'gresita'})
        unknown = self.client.post('/api/auth/login', json={'email': 'x@test.ro', 'parola': 'parola123'})
        for res in (wrong, unknown):
            self.assertEqual(res.status_code, 401)
            self.assertEqual(res.json['error'], 'Email sau parolă incorectă.')

    def test_login_missing_fields(self):
        res = self.client.post('/api/auth/login', json={'email': 'ana@test.ro'})
        self.assertEqual(res.status_code, 400)

    def test_login_admin_from_seed(self):
        self.fb.create('utilizatori', {
            'nume': 'Administrator', 'email': 'admin@peakbites.ro',
            'parola_hash': hash_password('admin-pass'), 'rol': 'admin',
        })
        res = self.client.post('/api/auth/login', json={'email': 'admin@peakbites.ro', 'parola': 'admin-pass'})
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['user']['rol'], 'admin')

    # ---------- me

    def test_me_with_token(self):
        token = self.register().json['token']
        res = self.client.get('/api/auth/me', headers=self.bearer(token))
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['user']['email'], 'ana@test.ro')

    def test_me_without_token(self):
        res = self.client.get('/api/auth/me')
        self.assertEqual(res.status_code, 401)
        self.assertIn('error', res.json)

    def test_me_with_invalid_token(self):
        res = self.client.get('/api/auth/me', headers=self.bearer('abc.def.ghi'))
        self.assertEqual(res.status_code, 401)
        self.assertIn('error', res.json)

    def test_me_with_expired_token(self):
        user_id = self.register().json['user']['id']
        with self.app.app_context():
            token = create_access_token(identity=user_id, expires_delta=timedelta(seconds=-1))
        res = self.client.get('/api/auth/me', headers=self.bearer(token))
        self.assertEqual(res.status_code, 401)
        self.assertEqual(res.json['error'], 'Sesiunea a expirat. Autentifică-te din nou.')

    def test_me_for_deleted_user(self):
        token = self.register().json['token']
        self.fb.data['utilizatori'].clear()
        res = self.client.get('/api/auth/me', headers=self.bearer(token))
        self.assertEqual(res.status_code, 401)

    # ---------- roles

    def test_role_required(self):
        user_token = self.register().json['token']
        with self.app.app_context():
            admin_token = create_access_token(identity='admin1', additional_claims={'rol': 'admin'})
        self.assertEqual(self.client.get('/api/test/admin').status_code, 401)
        res = self.client.get('/api/test/admin', headers=self.bearer(user_token))
        self.assertEqual(res.status_code, 403)
        self.assertEqual(res.json['error'], 'Acces interzis.')
        self.assertEqual(self.client.get('/api/test/admin', headers=self.bearer(admin_token)).status_code, 200)


if __name__ == '__main__':
    unittest.main()
