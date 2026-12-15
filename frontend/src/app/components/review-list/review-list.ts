import { Component, input } from '@angular/core';
import { Review } from '../../models/api.models';
import { StarRating } from '../star-rating/star-rating';

@Component({
  selector: 'app-review-list',
  standalone: true,
  imports: [StarRating],
  template: `
    @for (r of reviews(); track r.id) {
      <article class="review">
        <header>
          <span class="avatar" aria-hidden="true">{{ r.user_nume.charAt(0) }}</span>
          <div class="meta">
            <strong>{{ r.user_nume }}</strong>
            <time [attr.datetime]="r.created_at">{{ formatDate(r.created_at) }}</time>
          </div>
          <app-star-rating [value]="r.nota" [readonly]="true" [size]="16" />
        </header>
        <p>{{ r.comentariu }}</p>
      </article>
    } @empty {
      <p class="empty">Nicio recenzie încă. Fii primul care lasă una!</p>
    }
  `,
  styles: [
    `
      :host { display: flex; flex-direction: column; gap: 10px; }
      .review { padding: 10px 12px; border-radius: 14px; background: rgba(31, 61, 43, 0.05); }
      header { display: flex; align-items: center; gap: 10px; }
      .avatar { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; font-weight: 600; color: #fff; background: linear-gradient(135deg, #2e7d50, #e8712c); }
      .meta { flex: 1; display: flex; flex-direction: column; line-height: 1.2; }
      time { font-size: 12px; color: var(--pb-muted); }
      p { margin: 6px 0 0; white-space: pre-line; }
      .empty { margin: 0; color: var(--pb-muted); font-style: italic; }
    `,
  ],
})
export class ReviewList {
  readonly reviews = input<Review[]>([]);

  formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('ro-RO', { day: 'numeric', month: 'short', year: 'numeric' });
  }
}
