import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { NewReview, Review, ReviewSummary, ReviewTarget } from '../models/api.models';

@Injectable({ providedIn: 'root' })
export class ReviewsService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/reviews`;

  getFor(targetType: ReviewTarget, targetId: string): Observable<ReviewSummary> {
    const params = new HttpParams().set('target_type', targetType).set('target_id', targetId);
    return this.http.get<ReviewSummary>(this.base, { params });
  }

  add(review: NewReview): Observable<Review> {
    return this.http.post<Review>(this.base, review);
  }
}
