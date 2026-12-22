"""Edits on the Localuri_Montane feature layer through the ArcGIS REST API."""
import json

import requests

from config import Config

OBJECT_ID_FIELD = 'ObjectId'
# the attributes stored in the layer; program, pret_mediu etc. stay only in Firebase
LAYER_FIELDS = ('nume', 'tip_local', 'specific_culinar', 'masiv', 'altitudine')
TIMEOUT = 20


class ArcGISError(Exception):
    pass


class ArcGISService:
    def __init__(self, url=None, api_key=None):
        self.url = (url or Config.ARCGIS_LOCALURI_URL).rstrip('/')
        self.api_key = api_key if api_key is not None else Config.ARCGIS_API_KEY

    @staticmethod
    def layer_attributes(local):
        return {field: local[field] for field in LAYER_FIELDS if field in local}

    def _edit(self, operation, payload):
        if not self.api_key:
            raise ArcGISError('ARCGIS_API_KEY is missing from backend/.env')
        try:
            response = requests.post(
                f'{self.url}/{operation}',
                data={**payload, 'f': 'json', 'token': self.api_key},
                timeout=TIMEOUT,
            )
            response.raise_for_status()
            body = response.json()
        except (requests.RequestException, ValueError) as error:
            raise ArcGISError(f'{operation}: {error}') from error

        # ArcGIS answers 200 even when the edit fails, so the result itself must be checked
        if 'error' in body:
            raise ArcGISError(f"{operation}: {body['error'].get('message')}")
        results = body.get(f'{operation[:-8]}Results') or []  # addFeatures -> addResults
        if not results or not results[0].get('success'):
            message = (results[0].get('error') or {}).get('description') if results else 'no result'
            raise ArcGISError(f'{operation}: {message}')
        return results[0]

    def add_feature(self, local):
        """Adds a point for the local and returns the ObjectId given by ArcGIS."""
        feature = {
            'geometry': {'x': local['lng'], 'y': local['lat'], 'spatialReference': {'wkid': 4326}},
            'attributes': self.layer_attributes(local),
        }
        result = self._edit('addFeatures', {'features': json.dumps([feature])})
        return result['objectId']

    def update_feature(self, object_id, attributes):
        attributes = {**self.layer_attributes(attributes), OBJECT_ID_FIELD: int(object_id)}
        self._edit('updateFeatures', {'features': json.dumps([{'attributes': attributes}])})

    def delete_feature(self, object_id):
        self._edit('deleteFeatures', {'objectIds': str(int(object_id))})
