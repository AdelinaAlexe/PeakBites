# PeakBites Backend

Flask REST API for PeakBites (Firebase Realtime Database + ArcGIS Online).

## Structure

```
backend/
├── app.py              # Flask entry point
├── config.py           # configuration loaded from .env
├── seed_data.py        # initial Firebase data population
├── requirements.txt
├── .env.example
├── data/               # GeoJSON and JSON seed files
├── models/             # data models (users, localuri, trasee, recenzii)
├── routes/             # API endpoints grouped by resource
├── services/           # Firebase, ArcGIS, auth, route optimization
├── utils/              # helpers and role decorators
└── tests/
```

## Setup

```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cp .env.example .env
```

Place the Firebase service account key at `backend/firebase-credentials.json` (not committed).

## API groups

- `/api/auth` - register, login, session validation
- `/api/localuri` - list, filter, owner edits
- `/api/routes`, `/api/itineraries` - route optimization, saved itineraries, feed
- `/api/reviews` - ratings and comments
- `/api/admin` - proposal validation, role management
- `/api/stats` - dashboard statistics
