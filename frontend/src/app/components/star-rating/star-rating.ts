import { Component, computed, input, model, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Star rating: read-only display (supports halves) or interactive 1–5 selector. */
@Component({
  selector: 'app-star-rating',
  standalone: true,
  imports: [MatIconModule],
  template: `
    @if (readonly()) {
      <span class="stars" role="img" [attr.aria-label]="label()">
        @for (s of stars; track s) {
          <mat-icon [class.on]="icon(s) !== 'star_border'" [style.font-size.px]="size()" [style.width.px]="size()" [style.height.px]="size()">{{ icon(s) }}</mat-icon>
        }
      </span>
    } @else {
      <span class="stars interactive" role="radiogroup" aria-label="Alege nota">
        @for (s of stars; track s) {
          <button
            type="button"
            role="radio"
            [id]="idPrefix() + '-star-' + s"
            [attr.aria-checked]="s === value()"
            [attr.aria-label]="s + (s === 1 ? ' stea' : ' stele')"
            (click)="value.set(s)"
            (mouseenter)="hover.set(s)"
            (mouseleave)="hover.set(0)"
          >
            <mat-icon [class.on]="s <= (hover() || value())" [style.font-size.px]="size()" [style.width.px]="size()" [style.height.px]="size()">
              {{ s <= (hover() || value()) ? 'star' : 'star_border' }}
            </mat-icon>
          </button>
        }
      </span>
    }
  `,
  styles: [
    `
      .stars { display: inline-flex; align-items: center; color: #c9c2b5; }
      .on { color: #f2a93b; }
      button { border: 0; background: none; padding: 2px; cursor: pointer; color: inherit; border-radius: 50%; transition: transform 0.15s; }
      button:hover { transform: scale(1.15); }
      button:focus-visible { outline: 2px solid var(--pb-primary); }
    `,
  ],
})
export class StarRating {
  readonly value = model(0);
  readonly readonly = input(false);
  readonly size = input(20);
  readonly idPrefix = input('rating');

  readonly stars = [1, 2, 3, 4, 5];
  readonly hover = signal(0);
  readonly label = computed(() => `Notă ${this.value().toFixed(1)} din 5`);

  icon(s: number): string {
    const v = this.value();
    if (s <= v) return 'star';
    if (s - v <= 0.5) return 'star_half';
    return 'star_border';
  }
}
