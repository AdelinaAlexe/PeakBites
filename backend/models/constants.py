"""Values shared with the frontend (frontend/src/app/models/local.model.ts and api.models.ts)."""

TIPURI_LOCAL = ('Restaurant', 'Cabană', 'Cafenea', 'Fast-food')
SPECIFICURI_CULINARE = (
    'Tradițional românesc', 'Ardelenesc', 'Pescăresc', 'Vegetarian', 'Internațional', 'Grill', 'Patiserie',
)
MASIVE = ('Bucegi', 'Făgăraș', 'Piatra Craiului', 'Retezat', 'Apuseni', 'Ceahlău', 'Rodnei', 'Parâng')
DIFICULTATI = ('Ușor', 'Mediu', 'Dificil')

# highest peak in Romania (Moldoveanu)
MAX_ALTITUDINE = 2544
MAX_BUGET = 10000

REVIEW_TARGETS = ('local', 'itinerary')
MIN_COMENTARIU = 3
MAX_COMENTARIU = 500

MAX_TITLU = 100

# Romania's bounding box, to catch swapped or mistyped coordinates
LNG_RANGE = (20.2, 29.7)
LAT_RANGE = (43.6, 48.3)

MAX_NUME_LOCAL = 100
MAX_PROGRAM = 50
MAX_PRET_MEDIU = 1000
MAX_MOTIV = 300
MAX_DISTANTA = 100000
MAX_DURATA = 100000
