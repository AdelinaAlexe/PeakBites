"""Tests for owner edits, proposals, admin approval and statistics (no Firebase, no ArcGIS).

Run from the backend folder:
    python -m unittest discover tests
"""
import unittest

from app import create_app
from services.arcgis_service import ArcGISError
from services.auth_service import hash_password
from tests.fake_firebase import FakeFirebase

PROPOSAL = {
    'nume': 'Cabana Test', 'tip_local': 'Cabană', 'specific_culinar': 'Ardelenesc', 'masiv': 'Bucegi',
    'altitudine': 1800, 'lat': 45.41, 'lng': 25.47, 'program': '09:00-20:00', 'pret_mediu': 55,
}


class FakeArcGIS:
    def __init__(self):
        self.features = {}
        self.next_id = 100
        self.fail = False
        self.calls = []

    def _check(self, name):
        self.calls.append(name)
        if self.fail:
            raise ArcGISError(f'{name}: service unavailable')

    def add_feature(self, local):
        self._check('add')
        self.next_id += 1
        self.features[self.next_id] = dict(local)
        return self.next_id

    def update_feature(self, object_id, attributes):
        self._check('update')
        self.features.setdefault(int(object_id), {}).update(attributes)

    def delete_feature(self, object_id):
        self._check('delete')
        self.features.pop(int(object_id), None)


class OwnerAdminTestCase(unittest.TestCase):
    def setUp(self):
        self.fb = FakeFirebase()
        self.arcgis = FakeArcGIS()
        self.app = create_app(firebase=self.fb, arcgis=self.arcgis)
        self.app.config['JWT_SECRET_KEY'] = 'test-secret-key-with-at-least-32-bytes'
        self.client = self.app.test_client()

        self.fb.create('utilizatori', {'nume': 'Admin', 'email': 'admin@test.ro',
                                       'parola_hash': hash_password('admin-pass'), 'rol': 'admin'})
        self.admin = self.login('admin@test.ro', 'admin-pass')
        self.owner, self.owner_id = self.register('owner@test.ro', 'proprietar')
        self.other_owner, _ = self.register('owner2@test.ro', 'proprietar')
        self.user, self.user_id = self.register('user@test.ro', 'utilizator')

        self.fb.set('localuri', '1', {'arcgis_objectid': 1, 'nume': 'Cabana Babele', 'tip_local': 'Cabană',
                                      'specific_culinar': 'Tradițional românesc', 'masiv': 'Bucegi',
                                      'altitudine': 2206, 'program': '08:00-22:00', 'pret_mediu': 60,
                                      'owner_id': self.owner_id, 'status': 'aprobat'})

    def login(self, email, parola):
        res = self.client.post('/api/auth/login', json={'email': email, 'parola': parola})
        return {'Authorization': f"Bearer {res.json['token']}"}

    def register(self, email, rol):
        res = self.client.post('/api/auth/register', json={'nume': email.split('@')[0], 'email': email,
                                                           'parola': 'parola123', 'rol': rol})
        return {'Authorization': f"Bearer {res.json['token']}"}, res.json['user']['id']

    def propose(self, headers=None, **overrides):
        return self.client.post('/api/localuri/propuneri', json={**PROPOSAL, **overrides}, headers=headers or self.owner)


class LocalTests(OwnerAdminTestCase):
    def test_public_details(self):
        res = self.client.get('/api/localuri/1')
        self.assertEqual((res.status_code, res.json['program']), (200, '08:00-22:00'))
        self.assertEqual(self.client.get('/api/localuri/99').status_code, 404)

    def test_my_localuri(self):
        res = self.client.get('/api/localuri/mine', headers=self.owner)
        self.assertEqual([l['id'] for l in res.json], ['1'])
        self.assertEqual(self.client.get('/api/localuri/mine', headers=self.other_owner).json, [])
        self.assertEqual(self.client.get('/api/localuri/mine', headers=self.user).status_code, 403)

    def test_owner_edits_firebase_only_fields(self):
        res = self.client.put('/api/localuri/1', json={'program': '10:00-18:00', 'pret_mediu': 70}, headers=self.owner)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.fb.get_by_id('localuri', '1')['pret_mediu'], 70)
        self.assertEqual(self.arcgis.calls, [])  # nothing shown on the map changed

    def test_owner_edits_map_field(self):
        res = self.client.put('/api/localuri/1', json={'specific_culinar': 'Grill'}, headers=self.owner)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(self.arcgis.features[1], {'specific_culinar': 'Grill'})
        self.assertEqual(self.fb.get_by_id('localuri', '1')['specific_culinar'], 'Grill')

    def test_arcgis_failure_keeps_firebase_unchanged(self):
        self.arcgis.fail = True
        res = self.client.put('/api/localuri/1', json={'tip_local': 'Restaurant'}, headers=self.owner)
        self.assertEqual(res.status_code, 502)
        self.assertEqual(self.fb.get_by_id('localuri', '1')['tip_local'], 'Cabană')

    def test_edit_permissions(self):
        body = {'program': '10:00-18:00'}
        self.assertEqual(self.client.put('/api/localuri/1', json=body, headers=self.other_owner).status_code, 403)
        self.assertEqual(self.client.put('/api/localuri/1', json=body, headers=self.user).status_code, 403)
        self.assertEqual(self.client.put('/api/localuri/1', json=body).status_code, 401)
        self.assertEqual(self.client.put('/api/localuri/1', json=body, headers=self.admin).status_code, 200)
        self.assertEqual(self.client.put('/api/localuri/99', json=body, headers=self.owner).status_code, 404)

    def test_edit_invalid(self):
        for body in ({}, {'nume': 'Alt nume'}, {'pret_mediu': -5}, {'tip_local': 'Bar'}, {'program': ''}):
            with self.subTest(body=body):
                self.assertEqual(self.client.put('/api/localuri/1', json=body, headers=self.owner).status_code, 400)


class ProposalTests(OwnerAdminTestCase):
    def test_propose_and_list_mine(self):
        res = self.propose()
        self.assertEqual(res.status_code, 201)
        self.assertEqual((res.json['status'], res.json['owner_id']), ('in_asteptare', self.owner_id))
        mine = self.client.get('/api/localuri/propuneri/mine', headers=self.owner).json
        self.assertEqual([p['id'] for p in mine], [res.json['id']])
        self.assertEqual(self.client.get('/api/localuri/propuneri/mine', headers=self.other_owner).json, [])

    def test_only_owners_propose(self):
        self.assertEqual(self.propose(headers=self.user).status_code, 403)
        self.assertEqual(self.client.post('/api/localuri/propuneri', json=PROPOSAL).status_code, 401)

    def test_invalid_proposal(self):
        for overrides in ({'nume': ' '}, {'tip_local': 'Bar'}, {'masiv': 'Alpi'}, {'altitudine': 3000},
                          {'altitudine': 1800.5}, {'lat': 52.5}, {'lng': 13.4}, {'pret_mediu': 'ieftin'}):
            with self.subTest(overrides=overrides):
                res = self.propose(**overrides)
                self.assertEqual(res.status_code, 400)
                self.assertIn(next(iter(overrides)), res.json['error'])
        missing = {k: v for k, v in PROPOSAL.items() if k != 'lat'}
        self.assertEqual(self.client.post('/api/localuri/propuneri', json=missing, headers=self.owner).status_code, 400)

    def test_optional_fields(self):
        body = {k: v for k, v in PROPOSAL.items() if k not in ('program', 'pret_mediu')}
        self.assertEqual(self.client.post('/api/localuri/propuneri', json=body, headers=self.owner).status_code, 201)


class AdminTests(OwnerAdminTestCase):
    def test_list_proposals(self):
        self.propose()
        res = self.client.get('/api/admin/propuneri?status=in_asteptare', headers=self.admin)
        self.assertEqual(len(res.json), 1)
        self.assertEqual(res.json[0]['owner_nume'], 'owner')
        self.assertEqual(self.client.get('/api/admin/propuneri?status=x', headers=self.admin).status_code, 400)
        self.assertEqual(self.client.get('/api/admin/propuneri', headers=self.owner).status_code, 403)

    def test_approve(self):
        proposal_id = self.propose().json['id']
        res = self.client.post(f'/api/admin/propuneri/{proposal_id}/aproba', headers=self.admin)
        self.assertEqual(res.status_code, 200)
        local_id = res.json['id']

        self.assertEqual(local_id, '101')  # the key is the ArcGIS ObjectId
        self.assertEqual(self.arcgis.features[101]['nume'], 'Cabana Test')
        local = self.fb.get_by_id('localuri', local_id)
        self.assertEqual((local['owner_id'], local['arcgis_objectid'], local['status']), (self.owner_id, 101, 'aprobat'))
        proposal = self.fb.get_by_id('propuneri', proposal_id)
        self.assertEqual((proposal['status'], proposal['local_id']), ('aprobat', local_id))
        # the owner can now edit it
        self.assertIn(local_id, [l['id'] for l in self.client.get('/api/localuri/mine', headers=self.owner).json])

        again = self.client.post(f'/api/admin/propuneri/{proposal_id}/aproba', headers=self.admin)
        self.assertEqual(again.status_code, 409)

    def test_approve_arcgis_down(self):
        proposal_id = self.propose().json['id']
        self.arcgis.fail = True
        res = self.client.post(f'/api/admin/propuneri/{proposal_id}/aproba', headers=self.admin)
        self.assertEqual(res.status_code, 502)
        self.assertEqual(self.fb.get_by_id('propuneri', proposal_id)['status'], 'in_asteptare')
        self.assertEqual(len(self.fb.get_all('localuri')), 1)

    def test_reject(self):
        proposal_id = self.propose().json['id']
        res = self.client.post(f'/api/admin/propuneri/{proposal_id}/respinge', json={'motiv': 'Date incomplete'},
                               headers=self.admin)
        self.assertEqual((res.status_code, res.json['status'], res.json['motiv']), (200, 'respins', 'Date incomplete'))
        self.assertEqual(self.arcgis.calls, [])
        self.assertEqual(self.client.post(f'/api/admin/propuneri/{proposal_id}/aproba', headers=self.admin).status_code, 409)
        self.assertEqual(self.client.post('/api/admin/propuneri/nope/respinge', headers=self.admin).status_code, 404)

    def test_users_and_roles(self):
        users = self.client.get('/api/admin/utilizatori', headers=self.admin).json
        self.assertEqual(len(users), 4)
        self.assertTrue(all('parola_hash' not in u for u in users))

        res = self.client.patch(f'/api/admin/utilizatori/{self.user_id}/rol', json={'rol': 'proprietar'}, headers=self.admin)
        self.assertEqual((res.status_code, res.json['rol']), (200, 'proprietar'))
        self.assertEqual(self.client.patch(f'/api/admin/utilizatori/{self.user_id}/rol', json={'rol': 'rege'},
                                           headers=self.admin).status_code, 400)
        admin_id = self.fb.get_user_by_email('admin@test.ro')['id']
        self.assertEqual(self.client.patch(f'/api/admin/utilizatori/{admin_id}/rol', json={'rol': 'utilizator'},
                                           headers=self.admin).status_code, 400)
        self.assertEqual(self.client.patch('/api/admin/utilizatori/nope/rol', json={'rol': 'utilizator'},
                                           headers=self.admin).status_code, 404)
        self.assertEqual(self.client.get('/api/admin/utilizatori', headers=self.user).status_code, 403)

    def test_set_owner(self):
        self.fb.set('localuri', '2', {'arcgis_objectid': 2, 'nume': 'Cabana Omu', 'masiv': 'Bucegi', 'altitudine': 2505})
        url = '/api/admin/localuri/2/owner'
        self.assertEqual(self.client.patch(url, json={'owner_id': self.owner_id}, headers=self.admin).status_code, 200)
        self.assertEqual(self.fb.get_by_id('localuri', '2')['owner_id'], self.owner_id)
        self.assertEqual(self.client.patch(url, json={'owner_id': self.user_id}, headers=self.admin).status_code, 400)


class StatsTests(OwnerAdminTestCase):
    def test_stats(self):
        self.fb.set('localuri', '2', {'nume': 'Cafeneaua Padiș', 'tip_local': 'Cafenea', 'masiv': 'Apuseni',
                                      'altitudine': 900, 'status': 'aprobat'})
        for headers, nota in ((self.user, 5), (self.owner, 4)):
            self.client.post('/api/reviews', headers=headers, json={'target_type': 'local', 'target_id': '1',
                                                                    'nota': nota, 'comentariu': 'Foarte bun'})
        stats = self.client.get('/api/stats').json
        self.assertEqual((stats['total_localuri'], stats['total_recenzii']), (2, 2))
        self.assertEqual(stats['pe_masiv']['Bucegi'], 1)
        self.assertEqual(stats['pe_masiv']['Retezat'], 0)
        self.assertEqual(stats['pe_tip'], {'Restaurant': 0, 'Cabană': 1, 'Cafenea': 1, 'Fast-food': 0})
        self.assertEqual(stats['pe_altitudine'], {'<1000': 1, '1000-1500': 0, '1500-2000': 0, '>2000': 1})
        self.assertEqual(stats['rating_pe_masiv']['Bucegi'], {'medie': 4.5, 'total': 2})
        self.assertEqual(stats['top_localuri'][0]['nume'], 'Cabana Babele')
        self.assertEqual(stats['altitudine_medie'], 1553)


if __name__ == '__main__':
    unittest.main()
