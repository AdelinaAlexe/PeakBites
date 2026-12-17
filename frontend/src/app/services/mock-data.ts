/**
 * MOCK data used while the real ArcGIS Online layer URLs are not available.
 * Delete/ignore once `environment.layers.*Url` are filled in.
 */
import { LOCAL_FIELDS, LocalAttributes, MASIVE, SPECIFICURI_CULINARE, TIPURI_LOCAL } from '../models/local.model';

/** Approximate centers [lon, lat] and altitude range for each massif. */
const MASIV_INFO: Record<string, { center: [number, number]; alt: [number, number] }> = {
  Bucegi: { center: [25.46, 45.4], alt: [900, 2500] },
  Făgăraș: { center: [24.6, 45.6], alt: [700, 2400] },
  'Piatra Craiului': { center: [25.22, 45.52], alt: [800, 2000] },
  Retezat: { center: [22.88, 45.36], alt: [800, 2200] },
  Apuseni: { center: [22.7, 46.55], alt: [600, 1700] },
  Ceahlău: { center: [25.95, 46.97], alt: [600, 1900] },
  Rodnei: { center: [24.7, 47.58], alt: [700, 2200] },
  Parâng: { center: [23.55, 45.37], alt: [900, 2300] },
};

const PREFIX: Record<string, string[]> = {
  Restaurant: ['Restaurant', 'Han', 'Popasul'],
  Cabană: ['Cabana', 'Refugiul', 'Cabana'],
  Cafenea: ['Cafeneaua', 'Coffee Corner', 'Ceainăria'],
  'Fast-food': ['Bistro', 'Grill Stop', 'Snack'],
};
const SUFFIX = ['Vulturilor', 'Brazilor', 'Izvorul Rece', 'Poiana Soarelui', 'Crestei', 'Lupului', 'Mioriței', 'Zimbrului', 'Stâna Veche', 'Vârful Alb'];

/** Deterministic pseudo-random generator so mock data is stable between reloads. */
function rng(seed: number): () => number {
  return () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
}

export interface MockPoint {
  lon: number;
  lat: number;
  attributes: LocalAttributes;
}

export function generateMockLocaluri(count = 28): MockPoint[] {
  const r = rng(42);
  const pick = <T>(arr: readonly T[]) => arr[Math.floor(r() * arr.length)];
  return Array.from({ length: count }, (_, i) => {
    const masiv = MASIVE[i % MASIVE.length];
    const info = MASIV_INFO[masiv];
    const tip = pick(TIPURI_LOCAL);
    return {
      lon: info.center[0] + (r() - 0.5) * 0.3,
      lat: info.center[1] + (r() - 0.5) * 0.2,
      attributes: {
        [LOCAL_FIELDS.id]: i + 1,
        nume: `${pick(PREFIX[tip])} ${pick(SUFFIX)}`,
        tip_local: tip,
        specific_culinar: pick(SPECIFICURI_CULINARE),
        masiv,
        altitudine: Math.round(info.alt[0] + r() * (info.alt[1] - info.alt[0])),
      },
    };
  });
}

/** Rough rectangular-ish polygons around each massif center. */
export function generateMockZone(): { rings: number[][][]; attributes: Record<string, unknown> }[] {
  return MASIVE.map((masiv, i) => {
    const [x, y] = MASIV_INFO[masiv].center;
    const dx = 0.25;
    const dy = 0.15;
    return {
      rings: [[[x - dx, y - dy * 0.6], [x - dx * 0.4, y + dy], [x + dx, y + dy * 0.7], [x + dx * 0.8, y - dy], [x - dx, y - dy * 0.6]]],
      attributes: { ObjectId: i + 1, nume: `Masivul ${masiv}` },
    };
  });
}

export function generateMockTrasee(): { paths: number[][][]; attributes: Record<string, unknown> }[] {
  return [
    { name: 'Bușteni – Babele – Omu', pts: [[25.53, 45.41], [25.47, 45.41], [25.46, 45.45]], dif: 'Mediu' },
    { name: 'Bâlea Lac – Negoiu', pts: [[24.62, 45.6], [24.56, 45.6], [24.53, 45.59]], dif: 'Dificil' },
    { name: 'Zărnești – Cabana Curmătura', pts: [[25.29, 45.56], [25.25, 45.55], [25.24, 45.54]], dif: 'Ușor' },
    { name: 'Carnic – Lacul Bucura', pts: [[22.93, 45.4], [22.88, 45.37], [22.87, 45.36]], dif: 'Mediu' },
    { name: 'Durău – Vârful Toaca', pts: [[26.03, 46.99], [25.98, 46.98], [25.95, 46.97]], dif: 'Mediu' },
  ].map((t, i) => ({ paths: [t.pts], attributes: { ObjectId: i + 1, nume: t.name, dificultate: t.dif } }));
}
