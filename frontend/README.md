# PeakBites Frontend

Angular SPA with Angular Material and ArcGIS Maps SDK for JavaScript (`@arcgis/core`).

## Structure

```
frontend/src/
├── app/
│   ├── components/     # shared UI components
│   ├── pages/          # map, feed, profile, login, signup, itinerary-planner,
│   │                   # my-itineraries, owner-panel, admin-panel, dashboard
│   ├── services/       # API and ArcGIS services
│   ├── guards/         # route guards (auth, roles)
│   ├── interceptors/   # JWT interceptor
│   └── models/         # TypeScript interfaces
├── assets/
└── environments/
```

Angular config files (`angular.json`, `package.json`, `tsconfig*.json`) are generated with the Angular CLI inside this folder.
