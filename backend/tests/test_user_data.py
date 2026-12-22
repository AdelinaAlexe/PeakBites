"""Tests for reviews, itineraries and preferences (in-memory database, no Firebase).

Run from the backend folder:
    python -m unittest discover tests
"""
import unittest

from app import create_app
from tests.fake_firebase import FakeFirebase

ROUTE = {
    'titlu': 'Gusturi din Bucegi',
    'localuri': [{'id': '1', 'nume': 'Cabana Babele'}, {'id': '2', 'nume': 'Cabana Omu'}],
    'distanta': 14.5,
    'durata': 90,
    'ruta': [[25.46, 45.40], [25.45, 45.44]],
}


class ApiTestCase(unittest.TestCase):
    def setUp(self):
        self.fb = FakeFirebase()
        self.fb.set('localuri', '1', {'nume': 'Cabana Babele', 'masiv': 'Bucegi'})
        self.fb.set('localuri', '2', {'nume': 'Cabana Omu', 'masiv': 'Bucegi'})
        self.app = create_app(firebase=self.fb)
        self.app.config['JWT_SECRET_KEY'] = 'test-secret-key-with-at-least-32-bytes'
        self.client = self.app.test_client()
        self.ana = self.login('ana@test.ro', 'Ana Pop')
        self.ion = self.login('ion@test.ro', 'Ion Pop')

    def login(self, email, nume):
        res = self.client.post('/api/auth/register', json={'nume': nume, 'email': email, 'parola': 'parola123', 'rol': 'utilizator'})
        return {'Authorization': f"Bearer {res.json['token']}"}

    def create_route(self, headers=None, **overrides):
        return self.client.post('/api/itineraries', json={**ROUTE, **overrides}, headers=headers or self.ana)


class ReviewTests(ApiTestCase):
    def review(self, headers, **overrides):
        body = {'target_type': 'local', 'target_id': '1', 'nota': 5, 'comentariu': 'Papanași excelenți', **overrides}
        return self.client.post('/api/reviews', json=body, headers=headers)

    def test_add_and_list_reviews(self):
        res = self.review(self.ana)
        self.assertEqual(res.status_code, 201)
        self.assertEqual(res.json['user_nume'], 'Ana Pop')
        self.review(self.ion, nota=4, comentariu='Cam aglomerat')

        res = self.client.get('/api/reviews?target_type=local&target_id=1')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['total'], 2)
        self.assertEqual(res.json['medie'], 4.5)
        self.assertEqual(res.json['reviews'][0]['user_nume'], 'Ion Pop')  # newest first

    def test_numeric_target_id(self):
        self.assertEqual(self.review(self.ana, target_id=1).status_code, 201)

    def test_no_reviews(self):
        res = self.client.get('/api/reviews?target_type=local&target_id=2')
        self.assertEqual(res.json, {'medie': 0, 'total': 0, 'reviews': []})

    def test_missing_params(self):
        for query in ('', '?target_type=local', '?target_type=x&target_id=1'):
            with self.subTest(query=query):
                self.assertEqual(self.client.get('/api/reviews' + query).status_code, 400)

    def test_invalid_review(self):
        for overrides in ({'nota': 0}, {'nota': 6}, {'nota': 4.5}, {'nota': True}, {'comentariu': 'ok'},
                          {'comentariu': 'x' * 501}, {'target_type': 'oras'}, {'target_id': 'a/b'}):
            with self.subTest(overrides=overrides):
                self.assertEqual(self.review(self.ana, **overrides).status_code, 400)

    def test_requires_login(self):
        self.assertEqual(self.client.post('/api/reviews', json={}).status_code, 401)

    def test_unknown_target(self):
        self.assertEqual(self.review(self.ana, target_id='99').status_code, 404)

    def test_one_review_per_target(self):
        self.review(self.ana)
        res = self.review(self.ana, comentariu='Altă părere')
        self.assertEqual(res.status_code, 409)

    def test_itinerary_review(self):
        route_id = self.create_route().json['id']
        res = self.review(self.ion, target_type='itinerary', target_id=route_id)
        self.assertEqual(res.status_code, 201)


class ItineraryTests(ApiTestCase):
    def test_create(self):
        res = self.create_route()
        self.assertEqual(res.status_code, 201)
        it = res.json
        self.assertEqual(it['autor']['nume'], 'Ana Pop')
        self.assertFalse(it['public'])
        self.assertEqual(it['masiv'], 'Bucegi')
        self.assertEqual((it['distanta_km'], it['durata_ore']), (14.5, 1.5))
        self.assertEqual((it['likes'], it['liked_by_me'], it['medie_note'], it['nr_recenzii']), (0, False, 0, 0))

    def test_create_invalid(self):
        for overrides in ({'titlu': '  '}, {'ruta': [[25.4, 45.4]]}, {'ruta': [[200, 45], [25, 45]]},
                          {'distanta': -1}, {'durata': 'mult'}, {'distanta': True},
                          {'localuri': [{'id': '1'}]}, {'localuri': 'Babele'}):
            with self.subTest(overrides=overrides):
                self.assertEqual(self.create_route(**overrides).status_code, 400)

    def test_create_requires_login(self):
        self.assertEqual(self.client.post('/api/itineraries', json=ROUTE).status_code, 401)

    def test_mine_and_feed(self):
        route_id = self.create_route().json['id']
        self.create_route(headers=self.ion, titlu='Traseul lui Ion')

        mine = self.client.get('/api/itineraries/mine', headers=self.ana).json
        self.assertEqual([it['id'] for it in mine], [route_id])
        self.assertEqual(self.client.get('/api/itineraries').json, [])  # private by default

        res = self.client.patch(f'/api/itineraries/{route_id}', json={'public': True}, headers=self.ana)
        self.assertEqual(res.status_code, 200)
        self.assertTrue(res.json['public'])
        feed = self.client.get('/api/itineraries').json
        self.assertEqual([it['id'] for it in feed], [route_id])

    def test_publish_only_by_author(self):
        route_id = self.create_route().json['id']
        res = self.client.patch(f'/api/itineraries/{route_id}', json={'public': True}, headers=self.ion)
        self.assertEqual(res.status_code, 403)
        res = self.client.patch(f'/api/itineraries/{route_id}', json={'public': 'da'}, headers=self.ana)
        self.assertEqual(res.status_code, 400)

    def test_like_toggle(self):
        route_id = self.create_route().json['id']
        url = f'/api/itineraries/{route_id}/like'
        self.assertEqual(self.client.post(url, headers=self.ion).json, {'likes': 1, 'liked_by_me': True})
        self.client.post(url, headers=self.ana)
        self.assertEqual(self.client.post(url, headers=self.ion).json, {'likes': 1, 'liked_by_me': False})

        self.client.patch(f'/api/itineraries/{route_id}', json={'public': True}, headers=self.ana)
        as_ana = self.client.get('/api/itineraries', headers=self.ana).json[0]
        anonymous = self.client.get('/api/itineraries').json[0]
        self.assertEqual((as_ana['likes'], as_ana['liked_by_me']), (1, True))
        self.assertFalse(anonymous['liked_by_me'])

    def test_like_unknown(self):
        self.assertEqual(self.client.post('/api/itineraries/nope/like', headers=self.ana).status_code, 404)

    def test_review_stats_in_feed(self):
        route_id = self.create_route().json['id']
        self.client.patch(f'/api/itineraries/{route_id}', json={'public': True}, headers=self.ana)
        self.client.post('/api/reviews', headers=self.ion, json={
            'target_type': 'itinerary', 'target_id': route_id, 'nota': 4, 'comentariu': 'Frumos traseu'})
        it = self.client.get('/api/itineraries').json[0]
        self.assertEqual((it['medie_note'], it['nr_recenzii']), (4, 1))

    def test_delete(self):
        route_id = self.create_route().json['id']
        self.client.post('/api/reviews', headers=self.ion, json={
            'target_type': 'itinerary', 'target_id': route_id, 'nota': 4, 'comentariu': 'Frumos traseu'})

        self.assertEqual(self.client.delete(f'/api/itineraries/{route_id}', headers=self.ion).status_code, 403)
        res = self.client.delete(f'/api/itineraries/{route_id}', headers=self.ana)
        self.assertEqual((res.status_code, res.json), (200, {}))
        self.assertEqual(self.fb.get_all('recenzii'), [])
        self.assertEqual(self.client.delete(f'/api/itineraries/{route_id}', headers=self.ana).status_code, 404)


class PreferenceTests(ApiTestCase):
    def test_defaults(self):
        res = self.client.get('/api/preferences', headers=self.ana)
        self.assertEqual(res.json, {'buget': None, 'specific': [], 'altitudine_max': None})

    def test_save_and_read(self):
        body = {'buget': 80, 'specific': ['Ardelenesc', 'Grill', 'Grill'], 'altitudine_max': 2000}
        res = self.client.put('/api/preferences', json=body, headers=self.ana)
        self.assertEqual(res.status_code, 200)
        self.assertEqual(res.json['specific'], ['Ardelenesc', 'Grill'])
        self.assertEqual(self.client.get('/api/preferences', headers=self.ana).json, res.json)
        # other users are not affected
        self.assertEqual(self.client.get('/api/preferences', headers=self.ion).json['buget'], None)

    def test_clear(self):
        self.client.put('/api/preferences', json={'buget': 80, 'specific': ['Grill'], 'altitudine_max': 2000}, headers=self.ana)
        self.client.put('/api/preferences', json={'buget': None, 'specific': [], 'altitudine_max': None}, headers=self.ana)
        self.assertEqual(self.client.get('/api/preferences', headers=self.ana).json,
                         {'buget': None, 'specific': [], 'altitudine_max': None})

    def test_invalid(self):
        for body in ({'buget': -1}, {'buget': 10001}, {'altitudine_max': 3000}, {'buget': 'mult'},
                     {'specific': ['Sushi']}, {'specific': 'Grill'}, {'buget': True}):
            with self.subTest(body=body):
                self.assertEqual(self.client.put('/api/preferences', json=body, headers=self.ana).status_code, 400)

    def test_requires_login(self):
        self.assertEqual(self.client.get('/api/preferences').status_code, 401)


if __name__ == '__main__':
    unittest.main()
