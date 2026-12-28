import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { LocalData, LocalProposal, LocalRecord } from '../models/local-admin.model';

@Injectable({ providedIn: 'root' })
export class LocaluriService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/localuri`;

  propose(data: LocalData): Observable<LocalProposal> {
    return this.http.post<LocalProposal>(`${this.base}/propuneri`, data);
  }

  myProposals(): Observable<LocalProposal[]> {
    return this.http.get<LocalProposal[]>(`${this.base}/propuneri/mine`);
  }

  myLocals(): Observable<LocalRecord[]> {
    return this.http.get<LocalRecord[]>(`${this.base}/mine`);
  }

  update(localId: string, data: LocalData): Observable<LocalRecord> {
    return this.http.put<LocalRecord>(`${this.base}/${encodeURIComponent(localId)}`, data);
  }
}
