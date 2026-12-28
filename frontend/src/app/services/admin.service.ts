import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { User } from '../models/api.models';
import { LocalProposal, LocalRecord } from '../models/local-admin.model';

@Injectable({ providedIn: 'root' })
export class AdminService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/admin`;

  proposals(): Observable<LocalProposal[]> {
    return this.http.get<LocalProposal[]>(`${this.base}/propuneri?status=in_asteptare`);
  }

  approveProposal(proposalId: string): Observable<LocalRecord> {
    return this.http.post<LocalRecord>(
      `${this.base}/propuneri/${encodeURIComponent(proposalId)}/aproba`,
      {},
    );
  }

  rejectProposal(proposalId: string): Observable<LocalProposal> {
    return this.http.post<LocalProposal>(
      `${this.base}/propuneri/${encodeURIComponent(proposalId)}/respinge`,
      {},
    );
  }

  users(): Observable<User[]> {
    return this.http.get<User[]>(`${this.base}/utilizatori`);
  }

  assignOwner(localId: string, ownerId: string): Observable<LocalRecord> {
    return this.http.patch<LocalRecord>(
      `${this.base}/localuri/${encodeURIComponent(localId)}/owner`,
      { owner_id: ownerId },
    );
  }
}
