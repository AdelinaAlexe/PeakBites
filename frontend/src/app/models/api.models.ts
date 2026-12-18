import { HttpErrorResponse } from '@angular/common/http';

export type Rol = 'utilizator' | 'proprietar' | 'admin';

export interface User {
  id: string;
  nume: string;
  email: string;
  rol: Rol;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface LoginRequest {
  email: string;
  parola: string;
}

export interface RegisterRequest {
  nume: string;
  email: string;
  parola: string;
  rol: Rol;
}

export type ReviewTarget = 'local' | 'itinerary';

export interface Review {
  id: string;
  target_type: ReviewTarget;
  target_id: string;
  user_id: string;
  user_nume: string;
  nota: number;
  comentariu: string;
  created_at: string;
}

export interface ReviewSummary {
  medie: number;
  total: number;
  reviews: Review[];
}

export interface NewReview {
  target_type: ReviewTarget;
  target_id: string;
  nota: number;
  comentariu: string;
}

export type Dificultate = 'Ușor' | 'Mediu' | 'Dificil';

export interface Itinerary {
  id: string;
  titlu: string;
  descriere: string;
  autor: { id: string; nume: string };
  masiv: string;
  dificultate: Dificultate;
  distanta_km: number;
  durata_ore: number;
  localuri: { id: string; nume: string }[];
  public: boolean;
  likes: number;
  liked_by_me: boolean;
  medie_note: number;
  nr_recenzii: number;
  created_at: string;
  distanta?: number;
  durata?: number;
  ruta?: [number, number][];
}

/** Payload shared by POST /itineraries and the local mock. */
export interface NewItinerary {
  titlu: string;
  localuri: { id: string; nume: string }[];
  distanta: number;
  durata: number;
  ruta: [number, number][];
}

export interface LikeResponse {
  likes: number;
  liked_by_me: boolean;
}

/** Firebase: /preferinte/{user_id} */
export interface Preferences {
  /** Maximum budget per meal, in lei. */
  buget: number | null;
  specific: string[];
  altitudine_max: number | null;
}

/** All API errors have the shape `{ "error": "message" }`. */
export interface ApiError {
  error: string;
}

export function apiErrorMessage(err: unknown, fallback = 'A apărut o eroare. Încearcă din nou.'): string {
  if (err instanceof HttpErrorResponse) {
    if (err.status === 0) return 'Serverul nu răspunde. Verifică conexiunea sau backend-ul.';
    const body = err.error as Partial<ApiError> | null;
    if (body && typeof body.error === 'string') return body.error;
  }
  return fallback;
}
