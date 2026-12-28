import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Itinerary, LikeResponse, NewItinerary } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class ItinerariesService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/itineraries`;

  getPublic(): Observable<Itinerary[]> {
    return this.http.get<Itinerary[]>(this.base);
  }

  getMine(): Observable<Itinerary[]> {
    return this.http.get<Itinerary[]>(`${this.base}/mine`);
  }

  create(payload: NewItinerary): Observable<Itinerary> {
    return this.http.post<Itinerary>(this.base, payload);
  }

  delete(id: string): Observable<void> {
    return this.http.delete<void>(`${this.base}/${encodeURIComponent(id)}`);
  }

  /** Publishes the itinerary in the community feed (`true`) or hides it again (`false`). */
  setPublic(id: string, isPublic: boolean): Observable<Itinerary> {
    return this.http.patch<Itinerary>(`${this.base}/${encodeURIComponent(id)}`, { public: isPublic });
  }

  toggleLike(id: string): Observable<LikeResponse> {
    return this.http.post<LikeResponse>(`${this.base}/${encodeURIComponent(id)}/like`, {});
  }
}
