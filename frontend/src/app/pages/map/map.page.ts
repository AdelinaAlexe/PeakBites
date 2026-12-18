import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import esriConfig from '@arcgis/core/config';
import ArcGISMap from '@arcgis/core/Map';
import MapView from '@arcgis/core/views/MapView';
import Search from '@arcgis/core/widgets/Search';
import type { LayerSearchSourceProperties } from '@arcgis/core/widgets/Search/LayerSearchSource';
import FeatureLayer from '@arcgis/core/layers/FeatureLayer';
import FeatureFilter from '@arcgis/core/layers/support/FeatureFilter';
import GraphicsLayer from '@arcgis/core/layers/GraphicsLayer';
import Graphic from '@arcgis/core/Graphic';
import Point from '@arcgis/core/geometry/Point';
import Polyline from '@arcgis/core/geometry/Polyline';
import type FeatureLayerView from '@arcgis/core/views/layers/FeatureLayerView';
import * as route from '@arcgis/core/rest/route';
import RouteParameters from '@arcgis/core/rest/support/RouteParameters';
import FeatureSet from '@arcgis/core/rest/support/FeatureSet';
import Stop from '@arcgis/core/rest/support/Stop';
import { Router } from '@angular/router';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { environment } from '../../../environments/environment';
import {
  LOCAL_FIELDS,
  LocalFilters,
  MASIVE,
  MAX_ALTITUDINE,
  SPECIFICURI_CULINARE,
  TIPURI_LOCAL,
} from '../../models/local.model';
import { MapLayersService, PeakLayers } from '../../services/map-layers.service';
import { AuthService } from '../../services/auth.service';
import { ItinerariesService } from '../../services/itineraries.service';
import { NewItinerary } from '../../models/api.models';
import { isJwtExpired } from '../../services/jwt.util';
import { LocalDetails } from './local-details/local-details';

type Status = { kind: 'info' | 'empty' | 'error'; text: string } | null;
type RouteStop = { id: string; nume: string; lon: number; lat: number; local: boolean };
const ROUTE_TEMP_KEY = 'pb_pending_route';
const ROUTE_URL = 'https://route-api.arcgis.com/arcgis/rest/services/World/Route/NAServer/Route_World';

@Component({
  selector: 'app-map-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatCheckboxModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatProgressBarModule,
    MatSnackBarModule,
    LocalDetails,
  ],
  templateUrl: './map.page.html',
  styleUrl: './map.page.scss',
})
export class MapPage implements AfterViewInit, OnDestroy {
  @ViewChild('mapViewNode', { static: true }) private mapViewEl!: ElementRef<HTMLDivElement>;

  private readonly layersService = inject(MapLayersService);
  private readonly auth = inject(AuthService);
  private readonly itineraries = inject(ItinerariesService);
  private readonly router = inject(Router);
  private readonly snack = inject(MatSnackBar);
  private view?: MapView;
  private layers?: PeakLayers;
  private localuriLayerView?: FeatureLayerView;
  private routeLayer?: GraphicsLayer;
  private routeStops: RouteStop[] = [];

  readonly tipuri = signal<string[]>([...TIPURI_LOCAL]);
  readonly specificuri = signal<string[]>([...SPECIFICURI_CULINARE]);
  readonly masive = signal<string[]>([...MASIVE]);
  readonly maxAlt = MAX_ALTITUDINE;

  readonly panelOpen = signal(true);
  readonly routePanelOpen = signal(true);
  readonly localuri = signal<RouteStop[]>([]);
  readonly stops = signal<RouteStop[]>([]);
  readonly routeTitle = signal('');
  readonly routeBusy = signal(false);
  readonly routeDone = signal(false);
  readonly routeDistance = signal<number | null>(null);
  readonly routeDuration = signal<number | null>(null);
  readonly routeError = signal<string | null>(null);
  readonly mapPickMode = signal(false);
  readonly loading = signal(false);
  readonly status = signal<Status>(null);
  /** Attributes of the local whose details panel is open (null = closed). */
  readonly selectedLocal = signal<Record<string, unknown> | null>(null);
  readonly layerToggles = signal<{ key: keyof PeakLayers; label: string; visible: boolean }[]>([
    { key: 'localuri', label: 'Localuri montane', visible: true },
    { key: 'zone', label: 'Zone montane', visible: true },
    { key: 'trasee', label: 'Trasee montane', visible: true },
  ]);

  readonly form = new FormGroup({
    tipuri: new FormControl<string[]>([], { nonNullable: true }),
    specific: new FormControl<string | null>(null),
    masiv: new FormControl<string | null>(null),
    altitudineMax: new FormControl<number | null>(null, [
      Validators.min(0),
      Validators.max(MAX_ALTITUDINE),
      Validators.pattern(/^\d+$/),
    ]),
  });

  ngAfterViewInit(): void {
    if (environment.arcgisApiKey) {
      esriConfig.apiKey = environment.arcgisApiKey;
    }

    this.layers = this.layersService.createLayers();
    const map = new ArcGISMap({
      basemap: 'topo-vector',
      layers: [this.layers.zone, this.layers.trasee, this.layers.localuri],
    });

    this.view = new MapView({
      container: this.mapViewEl.nativeElement,
      map,
      center: [25.0, 45.9],
      zoom: 7,
    });
    this.routeLayer = new GraphicsLayer({ title: 'Traseul meu' });
    this.view.map?.add(this.routeLayer);
    void this.loadLocaluri();
    this.restorePendingRoute();

    const search = new Search({
      view: this.view,
      includeDefaultSources: false,
      allPlaceholder: 'Caută un local…',
      sources: [
        {
          layer: this.layers.localuri,
          searchFields: [LOCAL_FIELDS.nume],
          displayField: LOCAL_FIELDS.nume,
          outFields: ['*'],
          name: 'Localuri montane',
          placeholder: 'Caută un local…',
          exactMatch: false,
          zoomScale: 50000,
        } as LayerSearchSourceProperties,
      ],
    });
    this.view.ui.add(search, { position: 'top-left', index: 0 });

    // Search result -> open the details panel for that local.
    search.on('select-result', (event) => {
      const feature = event.result?.feature;
      if (feature?.attributes) this.openDetails(feature.attributes);
    });

    // Click on a pin of Localuri_Montane -> open the details panel.
    this.view.on('click', async (event) => {
      if (!this.view || !this.layers) return;
      if (this.mapPickMode()) {
        const p = event.mapPoint;
        if (p.longitude != null && p.latitude != null) {
          this.addStop({ id: `map-${Date.now()}`, nume: `Punct ${this.stops().length + 1}`, lon: p.longitude, lat: p.latitude, local: false });
        }
        this.mapPickMode.set(false);
        return;
      }
      const res = await this.view.hitTest(event, { include: [this.layers.localuri] });
      const hit = res.results.find((r) => r.type === 'graphic') as { graphic?: { attributes?: Record<string, unknown> } } | undefined;
      if (hit?.graphic?.attributes) {
        this.openDetails(hit.graphic.attributes);
        const g = hit.graphic as unknown as Graphic;
        const p = g.geometry as Point;
        const a = hit.graphic.attributes;
        if (p && typeof p.longitude === 'number' && typeof p.latitude === 'number') {
          this.addStop({ id: String(a[LOCAL_FIELDS.id] ?? Date.now()), nume: String(a['nume'] ?? 'Local'), lon: p.longitude, lat: p.latitude, local: true });
        }
      }
    });
  }

  private async loadLocaluri(): Promise<void> {
    if (!this.layers) return;
    try {
      const layer = this.layers.localuri;
      await layer.load();
      await this.loadFilterOptions(layer);
      const { features } = await layer.queryFeatures({ where: '1=1', outFields: ['*'], returnGeometry: true });
      this.localuri.set(features.flatMap((f) => {
        const p = f.geometry as Point;
        if (!p || typeof p.longitude !== 'number' || typeof p.latitude !== 'number') return [];
        return [{ id: String(f.attributes[LOCAL_FIELDS.id]), nume: String(f.attributes['nume'] ?? 'Local'), lon: p.longitude, lat: p.latitude, local: true }];
      }));
    } catch (e) { console.error('Nu s-au putut încărca localurile pentru traseu.', e); }
  }

  private async loadFilterOptions(layer: FeatureLayer): Promise<void> {
    try {
      const { features } = await layer.queryFeatures({
        where: '1=1',
        outFields: [LOCAL_FIELDS.tipLocal, LOCAL_FIELDS.specificCulinar, LOCAL_FIELDS.masiv],
        returnGeometry: false,
      });
      const options = (field: string, fallback: readonly string[]) => {
        const values = [...new Set(features
          .map((feature) => feature.attributes[field])
          .filter((value): value is string => typeof value === 'string' && value.trim().length > 0))];
        return values.length ? values.sort((a, b) => a.localeCompare(b)) : [...fallback];
      };
      this.tipuri.set(options(LOCAL_FIELDS.tipLocal, TIPURI_LOCAL));
      this.specificuri.set(options(LOCAL_FIELDS.specificCulinar, SPECIFICURI_CULINARE));
      this.masive.set(options(LOCAL_FIELDS.masiv, MASIVE));
    } catch (e) {
      console.error('Nu s-au putut încărca valorile filtrelor din stratul localurilor.', e);
    }
  }

  addLocalStop(id: string): void {
    const local = this.localuri().find((item) => item.id === id);
    if (local) this.addStop(local);
  }

  addStop(stop: RouteStop): void {
    this.routeStops.push(stop);
    this.stops.set([...this.routeStops]);
    this.routeDone.set(false);
    this.routeError.set(null);
  }

  removeStop(index: number): void {
    this.routeStops.splice(index, 1);
    this.stops.set([...this.routeStops]);
    this.routeDone.set(false);
  }

  moveStop(index: number, delta: number): void {
    const target = index + delta;
    if (target < 0 || target >= this.routeStops.length) return;
    [this.routeStops[index], this.routeStops[target]] = [this.routeStops[target], this.routeStops[index]];
    this.stops.set([...this.routeStops]);
    this.routeDone.set(false);
  }

  clearRoute(): void {
    this.routeStops = [];
    this.stops.set([]);
    this.routeLayer?.removeAll();
    this.routeDone.set(false);
    this.routeDistance.set(null);
    this.routeDuration.set(null);
    this.routeError.set(null);
    this.routeTitle.set('');
    this.mapPickMode.set(false);
    sessionStorage.removeItem(ROUTE_TEMP_KEY);
  }

  async calculateRoute(): Promise<void> {
    this.routeError.set(null);
    if (this.routeStops.length < 2) { this.routeError.set('Selectați minim 2 puncte'); return; }
    this.routeBusy.set(true);
    try {
      let coordinates: [number, number][];
      let km: number;
      let minutes: number;
      if (environment.arcgisApiKey) {
        const params = new RouteParameters({
          apiKey: environment.arcgisApiKey,
          stops: new FeatureSet({ features: this.routeStops.map((s) => new Stop({ geometry: new Point({ longitude: s.lon, latitude: s.lat }) })) }),
          returnRoutes: true,
          returnDirections: false,
          outSpatialReference: { wkid: 4326 },
        });
        const result = await route.solve(ROUTE_URL, params);
        const geometry = result.routeResults[0]?.route?.geometry as Polyline | undefined;
        if (!geometry) throw new Error('Empty route result');
        coordinates = geometry.paths.flatMap((path) => path.map(([x, y]) => [x, y] as [number, number]));
        const attrs = result.routeResults[0]?.route?.attributes ?? {};
        km = Number(attrs['Total_Kilometers'] ?? attrs['Shape_Length'] ?? 0);
        if (!km && Number.isFinite(Number(attrs['Total_Meters']))) km = Number(attrs['Total_Meters']) / 1000;
        minutes = Number(attrs['Total_Minutes'] ?? attrs['Total_TravelTime'] ?? 0);
        if (!km || !minutes) {
          const estimate = this.estimateRoute(this.routeStops.map((s) => [s.lon, s.lat]));
          km ||= estimate.km; minutes ||= estimate.minutes;
        }
      } else {
        coordinates = this.routeStops.map((s) => [s.lon, s.lat]);
        const estimate = this.estimateRoute(coordinates);
        km = estimate.km; minutes = estimate.minutes;
      }
      this.drawRoute(coordinates);
      this.routeDistance.set(Math.round(km * 10) / 10);
      this.routeDuration.set(Math.round(minutes));
      this.routeDone.set(true);
      this.persistPendingRoute();
    } catch (e) {
      console.error(e);
      this.routeError.set('Nu s-a putut calcula ruta');
    } finally { this.routeBusy.set(false); }
  }

  saveRoute(): void {
    if (!this.routeDone()) return;
    const token = this.auth.token();
    if (!this.auth.isLoggedIn() || !token || isJwtExpired(token)) {
      if (token && isJwtExpired(token)) this.auth.logout();
      this.persistPendingRoute();
      void this.router.navigate(['/profil']);
      this.snack.open('Autentifică-te pentru a salva traseul. Traseul va fi păstrat.', 'OK', { duration: 3000 });
      return;
    }
    const payload = this.routePayload();
    if (!payload.titlu.trim()) { this.routeError.set('Introdu un titlu pentru traseu.'); return; }
    this.routeBusy.set(true);
    this.itineraries.create(payload).subscribe({
      next: () => { this.routeBusy.set(false); sessionStorage.removeItem(ROUTE_TEMP_KEY); this.snack.open('Traseul a fost salvat.', 'OK', { duration: 3000 }); },
      error: () => { this.routeBusy.set(false); this.routeError.set('Traseul nu a putut fi salvat.'); },
    });
  }

  private routePayload(): NewItinerary {
    return { titlu: this.routeTitle(), localuri: this.routeStops.filter((s) => s.local).map((s) => ({ id: s.id, nume: s.nume })),
      distanta: this.routeDistance() ?? 0, durata: this.routeDuration() ?? 0,
      ruta: this.routeLayer?.graphics.find((g) => g.geometry?.type === 'polyline')?.geometry
        ? (this.routeLayer.graphics.find((g) => g.geometry?.type === 'polyline')!.geometry as Polyline).paths.flatMap((p) => p.map(([x, y]) => [x, y] as [number, number]))
        : this.routeStops.map((s) => [s.lon, s.lat]) };
  }

  private restorePendingRoute(): void {
    try {
      const raw = sessionStorage.getItem(ROUTE_TEMP_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as { payload: NewItinerary; stops: RouteStop[] } | NewItinerary;
      const data = 'payload' in saved ? saved.payload : saved;
      this.routeTitle.set(data.titlu);
      this.routeDistance.set(data.distanta);
      this.routeDuration.set(data.durata);
      this.routeStops = 'payload' in saved ? saved.stops : data.localuri.map((l, i) => ({ id: l.id, nume: l.nume, lon: data.ruta[i]?.[0] ?? 0, lat: data.ruta[i]?.[1] ?? 0, local: true }));
      this.stops.set([...this.routeStops]);
      if (data.ruta.length >= 2) this.drawRoute(data.ruta);
      this.routeDone.set(data.ruta.length >= 2);
    } catch { sessionStorage.removeItem(ROUTE_TEMP_KEY); }
  }

  private persistPendingRoute(): void {
    sessionStorage.setItem(ROUTE_TEMP_KEY, JSON.stringify({ payload: this.routePayload(), stops: this.routeStops }));
  }

  private drawRoute(coords: [number, number][]): void {
    if (!this.routeLayer) return;
    this.routeLayer.removeAll();
    const line = new Polyline({ paths: [coords], spatialReference: { wkid: 4326 } });
    this.routeLayer.add(new Graphic({ geometry: line, symbol: { type: 'simple-line', color: '#315f42', width: 4 } }));
    this.routeStops.forEach((s, i) => this.routeLayer!.add(new Graphic({
      geometry: new Point({ longitude: s.lon, latitude: s.lat }),
      symbol: { type: 'text', text: String(i + 1), color: '#fff', backgroundColor: '#e8712c', borderLineColor: '#fff', borderLineSize: 1, yoffset: 10, font: { size: 12, weight: 'bold' } },
    })));
  }

  private estimateRoute(coords: [number, number][]): { km: number; minutes: number } {
    let km = 0;
    for (let i = 1; i < coords.length; i++) {
      const rad = (v: number) => v * Math.PI / 180;
      const [x1, y1] = coords[i - 1]; const [x2, y2] = coords[i];
      const a = Math.sin(rad(y2-y1)/2)**2 + Math.cos(rad(y1))*Math.cos(rad(y2))*Math.sin(rad(x2-x1)/2)**2;
      km += 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
    }
    km *= 1.35;
    return { km, minutes: km / 40 * 60 };
  }

  ngOnDestroy(): void {
    this.view?.destroy();
  }

  private openDetails(attributes: Record<string, unknown>): void {
    this.selectedLocal.set({ ...attributes });
    this.panelOpen.set(false);
  }

  togglePanel(): void {
    this.panelOpen.update((v) => !v);
    if (this.panelOpen()) this.selectedLocal.set(null);
  }

  toggleLayer(key: keyof PeakLayers, visible: boolean): void {
    if (this.layers) this.layers[key].visible = visible;
    this.layerToggles.update((list) => list.map((l) => (l.key === key ? { ...l, visible } : l)));
  }

  /** Returns an error message, or null if the filter values are valid. */
  private validate(f: LocalFilters): string | null {
    const alt = this.form.controls.altitudineMax;
    if (alt.invalid) return `Altitudinea maximă trebuie să fie un număr întreg între 0 și ${MAX_ALTITUDINE} m.`;
    if (f.tipuri.some((t) => !this.tipuri().includes(t))) return 'Tip de local invalid.';
    if (f.specific && !this.specificuri().includes(f.specific)) return 'Specific culinar invalid.';
    if (f.masiv && !this.masive().includes(f.masiv)) return 'Masiv montan invalid.';
    return null;
  }

  async applyFilters(): Promise<void> {
    if (!this.layers) return;
    this.form.markAllAsTouched();
    const raw = this.form.getRawValue();
    const altRaw = raw.altitudineMax as unknown;
    const filters: LocalFilters = {
      tipuri: raw.tipuri ?? [],
      specific: raw.specific || null,
      masiv: raw.masiv || null,
      altitudineMax: altRaw === null || altRaw === '' ? null : Number(altRaw),
    };

    const error = this.validate(filters);
    if (error) {
      this.status.set({ kind: 'error', text: error });
      return;
    }

    const expr = this.layersService.buildDefinitionExpression(filters);
    console.log('Filter expr:', expr);
    await this.runQuery(expr);
  }

  async resetFilters(): Promise<void> {
    this.form.reset({ tipuri: [], specific: null, masiv: null, altitudineMax: null });
    await this.runQuery('');
    this.status.set(null);
  }

  private async runQuery(expression: string): Promise<void> {
    const layer = this.layers!.localuri;
    const view = this.view;
    if (!view) {
      this.status.set({ kind: 'error', text: 'Harta nu este pregătită pentru filtrare.' });
      return;
    }

    const where = expression || '1=1';
    layer.definitionExpression = where;
    layer.refresh();
    this.loading.set(true);
    try {
      this.localuriLayerView ??= await view.whenLayerView(layer);
      this.localuriLayerView.filter = new FeatureFilter({ where });
      const count = await layer.queryFeatureCount({ where });
      this.status.set(
        count === 0
          ? { kind: 'empty', text: 'Niciun local găsit' }
          : { kind: 'info', text: `${count} ${count === 1 ? 'local găsit' : 'localuri găsite'}` },
      );
    } catch (e) {
      console.error(e);
      const details = e instanceof Error ? e.message : String(e);
      this.status.set({ kind: 'error', text: `Eroare la filtrarea stratului: ${details}` });
    } finally {
      this.loading.set(false);
    }
  }
}
