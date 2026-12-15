import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { LOCAL_FIELDS } from '../../../models/local.model';
import { ReviewSummary, apiErrorMessage } from '../../../models/api.models';
import { AuthService } from '../../../services/auth.service';
import { ReviewsService } from '../../../services/reviews.service';
import { StarRating } from '../../../components/star-rating/star-rating';
import { ReviewList } from '../../../components/review-list/review-list';
import { ReviewForm } from '../../../components/review-form/review-form';

/** Side panel shown when a pin of Localuri_Montane is clicked. */
@Component({
  selector: 'app-local-details',
  standalone: true,
  imports: [RouterLink, MatButtonModule, MatIconModule, MatProgressBarModule, StarRating, ReviewList, ReviewForm],
  templateUrl: './local-details.html',
  styleUrl: './local-details.scss',
})
export class LocalDetails {
  readonly attributes = input.required<Record<string, unknown>>();
  readonly closed = output<void>();

  readonly auth = inject(AuthService);
  private readonly reviewsService = inject(ReviewsService);

  readonly F = LOCAL_FIELDS;
  readonly summary = signal<ReviewSummary | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  /** Review target id = the configurable id field (Firebase `arcgis_objectid`). */
  readonly targetId = computed(() => String(this.attributes()[LOCAL_FIELDS.id] ?? ''));

  constructor() {
    effect(() => {
      const id = this.targetId();
      untracked(() => this.load(id));
    });
  }

  attr(field: string): string {
    const v = this.attributes()[field];
    return v === null || v === undefined || v === '' ? '—' : String(v);
  }

  load(id = this.targetId()): void {
    if (!id) return;
    this.loading.set(true);
    this.error.set(null);
    this.reviewsService.getFor('local', id).subscribe({
      next: (s) => {
        this.summary.set(s);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(apiErrorMessage(e, 'Recenziile nu au putut fi încărcate.'));
        this.loading.set(false);
      },
    });
  }
}
