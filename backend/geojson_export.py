"""Builds the GeoJSON files uploaded to ArcGIS Online from the JSON files in data/.

    data/localuri.json -> data/geojson/localuri_montane.geojson  (Localuri_Montane)
    data/zone.json     -> data/geojson/zone_montane.geojson      (Zone_Montane)
    data/trasee.json   -> data/geojson/trasee_montane.geojson    (Trasee_Montane)

Usage (from the backend folder):
    python geojson_export.py
"""
import json
import math
import os

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, 'data')
OUT_DIR = os.path.join(DATA_DIR, 'geojson')

# same values as frontend/src/app/models/local.model.ts and api.models.ts
TIPURI_LOCAL = {'Restaurant', 'Cabană', 'Cafenea', 'Fast-food'}
SPECIFICURI_CULINARE = {
    'Tradițional românesc', 'Ardelenesc', 'Pescăresc', 'Vegetarian', 'Internațional', 'Grill', 'Patiserie',
}
MASIVE = {'Bucegi', 'Făgăraș', 'Piatra Craiului', 'Retezat', 'Apuseni', 'Ceahlău', 'Rodnei', 'Parâng'}
DIFICULTATI = {'Ușor', 'Mediu', 'Dificil'}
MAX_ALTITUDINE = 2544

# Romania's bounding box, to catch swapped or mistyped coordinates
LNG_RANGE = (20.2, 29.7)
LAT_RANGE = (43.6, 48.3)

ZONE_POINTS = 24


def read(name):
    with open(os.path.join(DATA_DIR, name), encoding='utf-8') as file:
        return json.load(file)


def write(name, features):
    os.makedirs(OUT_DIR, exist_ok=True)
    path = os.path.join(OUT_DIR, name)
    with open(path, 'w', encoding='utf-8') as file:
        json.dump({'type': 'FeatureCollection', 'features': features}, file, ensure_ascii=False, indent=2)
        file.write('\n')
    print(f'{os.path.relpath(path, BASE_DIR)}: {len(features)} features')


def check_point(lng, lat, where):
    if not (LNG_RANGE[0] <= lng <= LNG_RANGE[1] and LAT_RANGE[0] <= lat <= LAT_RANGE[1]):
        raise ValueError(f'{where}: coordinates outside Romania ({lng}, {lat})')


def check_value(value, allowed, field, where):
    if value not in allowed:
        raise ValueError(f'{where}: invalid {field} "{value}"')


def distance_km(a, b):
    """Haversine distance between two [lng, lat] points."""
    lng1, lat1, lng2, lat2 = map(math.radians, (*a, *b))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lng2 - lng1) / 2) ** 2
    return 2 * 6371 * math.asin(math.sqrt(h))


def localuri_features():
    features, ids = [], set()
    for local in read('localuri.json'):
        where = f"local {local.get('arcgis_objectid')} ({local.get('nume')})"
        if local['arcgis_objectid'] in ids:
            raise ValueError(f'{where}: duplicate arcgis_objectid')
        ids.add(local['arcgis_objectid'])
        check_value(local['tip_local'], TIPURI_LOCAL, 'tip_local', where)
        check_value(local['specific_culinar'], SPECIFICURI_CULINARE, 'specific_culinar', where)
        check_value(local['masiv'], MASIVE, 'masiv', where)
        if not 0 < local['altitudine'] <= MAX_ALTITUDINE:
            raise ValueError(f"{where}: altitudine {local['altitudine']} out of range")
        check_point(local['lng'], local['lat'], where)

        features.append({
            'type': 'Feature',
            'geometry': {'type': 'Point', 'coordinates': [local['lng'], local['lat']]},
            # only the map fields; program and pret_mediu stay in Firebase
            'properties': {
                'nume': local['nume'],
                'tip_local': local['tip_local'],
                'specific_culinar': local['specific_culinar'],
                'masiv': local['masiv'],
                'altitudine': local['altitudine'],
            },
        })
    return features


def zone_features():
    """Simplified massif outlines: an ellipse around each massif's center."""
    features = []
    for zona in read('zone.json'):
        check_value(zona['nume'], MASIVE, 'nume', f"zona {zona['nume']}")
        (cx, cy), (rx, ry) = zona['center'], zona['radius']
        ring = [
            [round(cx + rx * math.cos(2 * math.pi * i / ZONE_POINTS), 5),
             round(cy + ry * math.sin(2 * math.pi * i / ZONE_POINTS), 5)]
            for i in range(ZONE_POINTS)
        ]
        ring.append(ring[0])
        features.append({
            'type': 'Feature',
            'geometry': {'type': 'Polygon', 'coordinates': [ring]},
            'properties': {'nume': zona['nume']},
        })
    return features


def trasee_features():
    features = []
    for traseu in read('trasee.json'):
        where = f"traseu {traseu['nume']}"
        check_value(traseu['masiv'], MASIVE, 'masiv', where)
        check_value(traseu['dificultate'], DIFICULTATI, 'dificultate', where)
        points = traseu['puncte']
        if len(points) < 2:
            raise ValueError(f'{where}: needs at least 2 points')
        for lng, lat in points:
            check_point(lng, lat, where)

        length = sum(distance_km(a, b) for a, b in zip(points, points[1:]))
        features.append({
            'type': 'Feature',
            'geometry': {'type': 'LineString', 'coordinates': points},
            'properties': {
                'nume': traseu['nume'],
                'masiv': traseu['masiv'],
                'dificultate': traseu['dificultate'],
                'lungime_km': round(length, 1),
            },
        })
    return features


def main():
    write('localuri_montane.geojson', localuri_features())
    write('zone_montane.geojson', zone_features())
    write('trasee_montane.geojson', trasee_features())


if __name__ == '__main__':
    main()
