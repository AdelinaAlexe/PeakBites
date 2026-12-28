import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Stats } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class StatsService {
  private readonly http = inject(HttpClient);

  /** Public endpoint — dashboard statistics computed from Firebase. */
  get(): Observable<Stats> {
    return this.http.get<Stats>(`${environment.apiUrl}/stats`);
  }
}
