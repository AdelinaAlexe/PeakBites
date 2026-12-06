# PeakBites

Interactive map of restaurants, cabins and cafés in the mountain areas of Romania, with filtering by type, cuisine, mountain range and altitude, gastronomic route planning, reviews and a community feed.

## Team

- Teodora-Cristina Dumitrescu - team lead / frontend (Angular + ArcGIS)
- Adelina Maria Alexe - backend (Flask + Firebase + GIS data)

## Stack

- Frontend: Angular, Angular Material, `@arcgis/core`
- Backend: Python Flask, Flask-JWT-Extended, bcrypt, firebase-admin
- Database: Firebase Realtime Database
- GIS: ArcGIS Online (Localuri_Montane, Zone_Montane, Trasee_Montane)

## Structure

```
PeakBites/
├── backend/    # Flask REST API
├── frontend/   # Angular SPA
└── docs/       # documentation and diagrams
```

See `backend/README.md` and `frontend/README.md` for setup.
