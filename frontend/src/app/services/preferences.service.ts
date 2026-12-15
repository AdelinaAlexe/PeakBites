import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { Preferences } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class PreferencesService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/preferences`;

  get(): Observable<Preferences> {
    return this.http.get<Preferences>(this.base);
  }

  save(prefs: Preferences): Observable<Preferences> {
    return this.http.put<Preferences>(this.base, prefs);
  }
}
