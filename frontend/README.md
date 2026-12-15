# PeakBites Frontend

## Rulare locală

```bash
npm install
ng serve
```

Aplicația pornește la <http://localhost:4200>. Pentru build:

```bash
npm run build
```

## Mod demo

Aplicația rulează implicit cu `useMockApi: true` în `src/environments/environment.ts`. Datele API demo sunt păstrate local în browser. Conturi de test:

- `demo@peakbites.ro` / `demo123`
- `owner@peakbites.ro` / `owner123`

## Backend Flask și ArcGIS Online

Pornește backend-ul Flask, apoi setează `useMockApi: false` și completează `apiUrl`, `arcgisApiKey` și `layers.localuriUrl`, `layers.zoneUrl`, `layers.traseeUrl` în `src/environments/environment.ts`.
