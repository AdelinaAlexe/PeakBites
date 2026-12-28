/**
 * MOCK BACKEND — active only when `environment.useMockApi === true`.
 *
 * Intercepts every request to `environment.apiUrl` and answers it locally,
 * following the same JSON contract as the future Flask API.
 * Data is persisted in localStorage under `pb_mock_db`
 * (clear it from DevTools -> Application -> Local Storage to reset the demo data).
 */
import { HttpErrorResponse, HttpEvent, HttpInterceptorFn, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable, delay, mergeMap, of, throwError, timer } from 'rxjs';
import { environment } from '../../environments/environment';
import { Itinerary, NewItinerary, Preferences, Review, ReviewTarget, Rol, Stats, User } from '../models/api.models';
import { MASIVE, MAX_ALTITUDINE, TIPURI_LOCAL } from '../models/local.model';
import { base64UrlEncode, decodeJwt } from '../services/jwt.util';
import { generateMockLocaluri } from '../services/mock-data';

const DB_KEY = 'pb_mock_db';
const LATENCY_MS = 300;
const TOKEN_TTL_S = 8 * 60 * 60;
const ROLES: Rol[] = ['utilizator', 'proprietar'];
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface MockUser extends User {
  parola: string;
}
type MockItinerary = Omit<Itinerary, 'likes' | 'liked_by_me' | 'medie_note' | 'nr_recenzii'>;
interface MockDb {
  seq: number;
  users: MockUser[];
  reviews: Review[];
  itineraries: MockItinerary[];
  likes: Record<string, string[]>;
  preferences: Record<string, Preferences>;
}

// ---------------------------------------------------------------- seed data

function daysAgo(n: number): string {
  return new Date(Date.now() - n * 86_400_000).toISOString();
}

function seed(): MockDb {
  const demo = { id: 'u1', nume: 'Demo Drumeț' };
  const owner = { id: 'u2', nume: 'Ion Cabanierul' };
  const it = (
    id: string, titlu: string, descriere: string, autor: { id: string; nume: string }, masiv: string,
    dificultate: Itinerary['dificultate'], distanta_km: number, durata_ore: number, localuri: string[], isPublic = true, age = 3,
  ): MockItinerary => ({
    id, titlu, descriere, autor, masiv, dificultate, distanta_km, durata_ore, public: isPublic, created_at: daysAgo(age),
    localuri: localuri.map((nume, i) => ({ id: `${id}-l${i + 1}`, nume })),
  });

  const review = (id: string, t: ReviewTarget, tid: string, u: { id: string; nume: string }, nota: number, comentariu: string, age: number): Review =>
    ({ id, target_type: t, target_id: tid, user_id: u.id, user_nume: u.nume, nota, comentariu, created_at: daysAgo(age) });

  return {
    seq: 100,
    users: [
      { ...demo, email: 'demo@peakbites.ro', parola: 'demo123', rol: 'utilizator' },
      { ...owner, email: 'owner@peakbites.ro', parola: 'owner123', rol: 'proprietar' },
    ],
    itineraries: [
      it('i1', 'Gusturi din Bucegi', 'Urcare cu telecabina, papanași la Babele și ciorbă la Omu.', demo, 'Bucegi', 'Mediu', 14.5, 6, ['Cabana Babele', 'Cabana Omu'], true, 2),
      it('i2', 'Creasta Făgărașului gourmet', 'Două zile pe creastă, cu oprire la Bâlea Lac pentru păstrăv.', owner, 'Făgăraș', 'Dificil', 28, 14, ['Cabana Bâlea Lac', 'Refugiul Negoiu'], true, 5),
      it('i3', 'Piatra Craiului relaxat', 'Traseu ușor din Zărnești, cu brânzeturi locale la Curmătura.', owner, 'Piatra Craiului', 'Ușor', 9, 4, ['Cabana Curmătura'], true, 8),
      it('i4', 'Retezat și lacurile glaciare', 'Carnic – Bucura, cu masă tradițională la Pietrele.', demo, 'Retezat', 'Mediu', 18, 8, ['Cabana Pietrele', 'Popasul Carnic'], true, 12),
      it('i5', 'Ceahlău la răsărit', 'Durău – Toaca, cu plăcinte la Dochia.', owner, 'Ceahlău', 'Mediu', 12, 5, ['Cabana Dochia'], true, 20),
      it('i6', 'Plan personal Apuseni', 'Traseu salvat, încă nepublicat.', demo, 'Apuseni', 'Ușor', 7, 3, ['Cabana Padiș'], false, 1),
    ],
    likes: { i1: ['u2'], i2: ['u1'], i3: ['u1', 'u2'], i5: ['u2'] },
    reviews: [
      review('r1', 'local', '1', owner, 5, 'Mâncare excelentă și priveliște superbă!', 4),
      review('r2', 'local', '1', demo, 4, 'Porții mari, dar cam aglomerat în weekend.', 2),
      review('r3', 'local', '2', demo, 3, 'Ok pentru o pauză scurtă.', 6),
      review('r4', 'itinerary', 'i1', owner, 5, 'Traseu superb, papanașii merită urcarea!', 1),
      review('r5', 'itinerary', 'i3', demo, 4, 'Perfect pentru începători.', 7),
    ],
    preferences: {
      u1: { buget: 80, specific: ['Tradițional românesc', 'Ardelenesc'], altitudine_max: 2000 },
    },
  };
}

function loadDb(): MockDb {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return JSON.parse(raw) as MockDb;
  } catch {
    /* corrupted -> reseed */
  }
  const db = seed();
  saveDb(db);
  return db;
}

function saveDb(db: MockDb): void {
  localStorage.setItem(DB_KEY, JSON.stringify(db));
}

// ---------------------------------------------------------------- helpers

function makeToken(u: MockUser): string {
  const now = Math.floor(Date.now() / 1000);
  return [
    base64UrlEncode({ alg: 'none', typ: 'JWT' }),
    base64UrlEncode({ sub: u.id, rol: u.rol, iat: now, exp: now + TOKEN_TTL_S }),
    'mock-signature',
  ].join('.');
}

function publicUser({ parola: _p, ...u }: MockUser): User {
  return u;
}

function userIdFrom(req: HttpRequest<unknown>): string | null {
  const header = req.headers.get('Authorization');
  if (!header?.startsWith('Bearer ')) return null;
  const p = decodeJwt(header.slice(7));
  if (!p || (typeof p.exp === 'number' && p.exp * 1000 <= Date.now())) return null;
  return p.sub;
}

function summarize(db: MockDb, type: ReviewTarget, id: string) {
  const reviews = db.reviews
    .filter((r) => r.target_type === type && r.target_id === id)
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  const medie = reviews.length ? Math.round((reviews.reduce((s, r) => s + r.nota, 0) / reviews.length) * 10) / 10 : 0;
  return { medie, total: reviews.length, reviews };
}

function toItinerary(db: MockDb, it: MockItinerary, uid: string | null): Itinerary {
  const likes = db.likes[it.id] ?? [];
  const s = summarize(db, 'itinerary', it.id);
  return { ...it, likes: likes.length, liked_by_me: !!uid && likes.includes(uid), medie_note: s.medie, nr_recenzii: s.total };
}

function isNullableNumberIn(v: unknown, min: number, max: number): boolean {
  return v === null || (typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max);
}

const ALTITUDINI: [string, number, number][] = [['<1000', 0, 1000], ['1000-1500', 1000, 1500], ['1500-2000', 1500, 2000], ['>2000', 2000, 10000]];

function computeStats(db: MockDb): Stats {
  const localuri = generateMockLocaluri().map((p) => ({ ...p.attributes, id: String(p.attributes.ObjectId) }));
  const reviewsOf = (id: string) => db.reviews.filter((r) => r.target_type === 'local' && r.target_id === id);
  const rate = (reviews: Review[]) => ({
    medie: reviews.length ? Math.round((reviews.reduce((s, r) => s + r.nota, 0) / reviews.length) * 10) / 10 : 0,
    total: reviews.length,
  });
  const count = <K extends string>(keys: readonly K[], pick: (l: (typeof localuri)[number]) => string | null) =>
    Object.fromEntries(keys.map((k) => [k, localuri.filter((l) => pick(l) === k).length])) as Record<string, number>;
  const bucket = (alt: number) => ALTITUDINI.find(([, lo, hi]) => alt >= lo && alt < hi)?.[0] ?? null;

  const top = localuri
    .map((l) => ({ id: l.id, nume: l.nume, masiv: l.masiv, ...rate(reviewsOf(l.id)) }))
    .filter((l) => l.total > 0)
    .sort((a, b) => b.medie - a.medie || b.total - a.total)
    .slice(0, 5);

  return {
    total_localuri: localuri.length,
    total_recenzii: localuri.reduce((s, l) => s + reviewsOf(l.id).length, 0),
    altitudine_medie: Math.round(localuri.reduce((s, l) => s + l.altitudine, 0) / localuri.length),
    pe_masiv: count(MASIVE, (l) => l.masiv),
    pe_tip: count(TIPURI_LOCAL, (l) => l.tip_local),
    pe_altitudine: count(ALTITUDINI.map(([k]) => k), (l) => bucket(l.altitudine)),
    rating_pe_masiv: Object.fromEntries(MASIVE.map((m) => [m, rate(localuri.filter((l) => l.masiv === m).flatMap((l) => reviewsOf(l.id)))])),
    top_localuri: top,
  };
}

// ---------------------------------------------------------------- interceptor

export const mockApiInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith(environment.apiUrl)) return next(req);

  const path = req.url.slice(environment.apiUrl.length).replace(/\/+$/, '') || '/';
  const method = req.method;
  const body = (req.body ?? {}) as Record<string, unknown>;
  const db = loadDb();
  const uid = userIdFrom(req);
  const me = uid ? db.users.find((u) => u.id === uid) ?? null : null;

  const ok = (data: unknown, status = 200): Observable<HttpEvent<unknown>> =>
    of(new HttpResponse({ status, body: data, url: req.url })).pipe(delay(LATENCY_MS));
  const fail = (status: number, error: string): Observable<never> =>
    timer(LATENCY_MS).pipe(mergeMap(() => throwError(() => new HttpErrorResponse({ status, error: { error }, url: req.url }))));
  const unauthorized = () => fail(401, 'Autentificare necesară sau token invalid.');

  // ---- AUTH
  if (method === 'POST' && path === '/auth/login') {
    const email = String(body['email'] ?? '').trim().toLowerCase();
    const user = db.users.find((u) => u.email === email && u.parola === body['parola']);
    return user ? ok({ token: makeToken(user), user: publicUser(user) }) : fail(401, 'Email sau parolă incorectă.');
  }

  if (method === 'POST' && path === '/auth/register') {
    const nume = String(body['nume'] ?? '').trim();
    const email = String(body['email'] ?? '').trim().toLowerCase();
    const parola = String(body['parola'] ?? '');
    const rol = body['rol'] as Rol;
    if (nume.length < 2 || !EMAIL_RE.test(email) || parola.length < 6 || !ROLES.includes(rol)) {
      return fail(400, 'Date de înregistrare invalide.');
    }
    if (db.users.some((u) => u.email === email)) return fail(409, 'Există deja un cont cu acest email.');
    const user: MockUser = { id: `u${++db.seq}`, nume, email, parola, rol };
    db.users.push(user);
    saveDb(db);
    return ok({ token: makeToken(user), user: publicUser(user) }, 201);
  }

  if (method === 'GET' && path === '/auth/me') {
    return me ? ok({ user: publicUser(me) }) : unauthorized();
  }

  // ---- REVIEWS
  if (path === '/reviews') {
    if (method === 'GET') {
      const type = req.params.get('target_type') as ReviewTarget | null;
      const id = req.params.get('target_id');
      if ((type !== 'local' && type !== 'itinerary') || !id) return fail(400, 'Parametrii target_type și target_id sunt obligatorii.');
      return ok(summarize(db, type, id));
    }
    if (method === 'POST') {
      if (!me) return unauthorized();
      const type = body['target_type'] as ReviewTarget;
      const nota = body['nota'];
      const comentariu = String(body['comentariu'] ?? '').trim();
      if ((type !== 'local' && type !== 'itinerary') || !body['target_id'] || !Number.isInteger(nota) ||
        (nota as number) < 1 || (nota as number) > 5 || comentariu.length < 3 || comentariu.length > 500) {
        return fail(400, 'Recenzie invalidă (nota 1–5, comentariu 3–500 caractere).');
      }
      const targetId = String(body['target_id']);
      if (db.reviews.some((r) => r.target_type === type && r.target_id === targetId && r.user_id === me.id)) {
        return fail(409, 'Ai adăugat deja o recenzie aici.');
      }
      const review: Review = {
        id: `r${++db.seq}`, target_type: type, target_id: targetId, user_id: me.id, user_nume: me.nume,
        nota: nota as number, comentariu, created_at: new Date().toISOString(),
      };
      db.reviews.push(review);
      saveDb(db);
      return ok(review, 201);
    }
  }

  // ---- ITINERARIES
  if (method === 'GET' && path === '/itineraries') {
    return ok(db.itineraries.filter((i) => i.public).map((i) => toItinerary(db, i, uid))
      .sort((a, b) => b.created_at.localeCompare(a.created_at)));
  }

  if (method === 'GET' && path === '/itineraries/mine') {
    if (!me) return unauthorized();
    return ok(db.itineraries.filter((i) => i.autor.id === me.id).map((i) => toItinerary(db, i, uid)));
  }

  const likeMatch = path.match(/^\/itineraries\/([^/]+)\/like$/);
  if (method === 'POST' && likeMatch) {
    if (!me) return unauthorized();
    const id = decodeURIComponent(likeMatch[1]);
    if (!db.itineraries.some((i) => i.id === id)) return fail(404, 'Traseul nu există.');
    const list = db.likes[id] ?? [];
    db.likes[id] = list.includes(me.id) ? list.filter((x) => x !== me.id) : [...list, me.id];
    saveDb(db);
    return ok({ likes: db.likes[id].length, liked_by_me: db.likes[id].includes(me.id) });
  }

  if (method === 'POST' && path === '/itineraries') {
    if (!me) return unauthorized();
    const localuri = body['localuri'];
    const distanta = body['distanta'];
    const durata = body['durata'];
    const ruta = body['ruta'];
    const titlu = String(body['titlu'] ?? '').trim();
    if (!titlu || !Array.isArray(localuri) || typeof distanta !== 'number' || !Number.isFinite(distanta) || distanta < 0 || distanta > 100000 ||
      typeof durata !== 'number' || !Number.isFinite(durata) || durata < 0 || durata > 100000 || !Array.isArray(ruta) || ruta.length < 2 ||
      !localuri.every((l) => !!l && typeof l === 'object' && typeof (l as Record<string, unknown>)['id'] === 'string' && typeof (l as Record<string, unknown>)['nume'] === 'string') ||
      !ruta.every((p) => Array.isArray(p) && p.length === 2 && typeof p[0] === 'number' && Number.isFinite(p[0]) && p[0] >= -180 && p[0] <= 180 &&
        typeof p[1] === 'number' && Number.isFinite(p[1]) && p[1] >= -90 && p[1] <= 90)) {
      return fail(400, 'Date de traseu invalide.');
    }
    const input = body as unknown as NewItinerary;
    const now = new Date().toISOString();
    const it: MockItinerary = {
      id: `i${++db.seq}`, titlu, descriere: '', autor: { id: me.id, nume: me.nume }, masiv: '',
      dificultate: 'Ușor', distanta_km: input.distanta, durata_ore: input.durata / 60,
      distanta: input.distanta, durata: input.durata, ruta: input.ruta,
      localuri: input.localuri, public: false, created_at: now,
    };
    db.itineraries.push(it);
    saveDb(db);
    return ok(toItinerary(db, it, uid), 201);
  }

  const itineraryMatch = path.match(/^\/itineraries\/([^/]+)$/);
  if (method === 'DELETE' && itineraryMatch) {
    if (!me) return unauthorized();
    const id = decodeURIComponent(itineraryMatch[1]);
    const it = db.itineraries.find((item) => item.id === id);
    if (!it) return fail(404, 'Traseul nu există.');
    if (it.autor.id !== me.id) return fail(403, 'Nu poți șterge acest traseu.');
    db.itineraries = db.itineraries.filter((item) => item.id !== id);
    delete db.likes[id];
    saveDb(db);
    return ok({});
  }

  if (method === 'PATCH' && itineraryMatch) {
    if (!me) return unauthorized();
    const id = decodeURIComponent(itineraryMatch[1]);
    const it = db.itineraries.find((item) => item.id === id);
    if (!it) return fail(404, 'Traseul nu există.');
    if (it.autor.id !== me.id) return fail(403, 'Nu poți modifica acest traseu.');
    if (typeof body['public'] !== 'boolean') return fail(400, "Câmpul 'public' trebuie să fie true sau false.");
    it.public = body['public'];
    saveDb(db);
    return ok(toItinerary(db, it, uid));
  }

  // ---- STATS (same computation as backend/routes/stats_routes.py, on the mock map locals)
  if (method === 'GET' && path === '/stats') {
    return ok(computeStats(db));
  }

  // ---- PREFERENCES
  if (path === '/preferences') {
    if (!me) return unauthorized();
    if (method === 'GET') {
      return ok(db.preferences[me.id] ?? { buget: null, specific: [], altitudine_max: null });
    }
    if (method === 'PUT') {
      const prefs: Preferences = {
        buget: (body['buget'] as number | null) ?? null,
        specific: Array.isArray(body['specific']) ? (body['specific'] as string[]) : [],
        altitudine_max: (body['altitudine_max'] as number | null) ?? null,
      };
      if (!isNullableNumberIn(prefs.buget, 0, 10000) || !isNullableNumberIn(prefs.altitudine_max, 0, MAX_ALTITUDINE)) {
        return fail(400, 'Preferințe invalide.');
      }
      db.preferences[me.id] = prefs;
      saveDb(db);
      return ok(prefs);
    }
  }

  return fail(404, `Endpoint inexistent în mock: ${method} ${path}`);
};
