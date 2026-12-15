/** Field names of the Localuri_Montane layer. Change here if the AGOL schema differs. */
export const LOCAL_FIELDS = {
  /** Unique id of a local; stored in Firebase as `arcgis_objectid` and used as review `target_id`. */
  id: 'ObjectID',
  nume: 'nume',
  tipLocal: 'tip_local',
  specificCulinar: 'specific_culinar',
  masiv: 'masiv',
  altitudine: 'altitudine',
} as const;

export const TIPURI_LOCAL = ['Restaurant', 'Cabană', 'Cafenea', 'Fast-food'] as const;

export const SPECIFICURI_CULINARE = [
  'Tradițional românesc',
  'Ardelenesc',
  'Pescăresc',
  'Vegetarian',
  'Internațional',
  'Grill',
  'Patiserie',
] as const;

export const MASIVE = [
  'Bucegi',
  'Făgăraș',
  'Piatra Craiului',
  'Retezat',
  'Apuseni',
  'Ceahlău',
  'Rodnei',
  'Parâng',
] as const;

/** Highest peak in Romania (Moldoveanu) — upper bound for altitude validation. */
export const MAX_ALTITUDINE = 2544;

export interface LocalFilters {
  tipuri: string[];
  specific: string | null;
  masiv: string | null;
  altitudineMax: number | null;
}

export interface LocalAttributes {
  ObjectID: number;
  nume: string;
  tip_local: string;
  specific_culinar: string;
  masiv: string;
  altitudine: number;
}
