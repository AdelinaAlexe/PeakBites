import { Component, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Review, ReviewTarget, apiErrorMessage } from '../../models/api.models';
import { ReviewsService } from '../../services/reviews.service';
import { StarRating } from '../star-rating/star-rating';

/** Rating (1–5) + comment form. Used for both locals (map) and itineraries (feed). */
@Component({
  selector: 'app-review-form',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatIconModule, MatInputModule, StarRating],
  template: `
    <form [formGroup]="form" (ngSubmit)="submit()" class="review-form">
      <div class="rating-row">
        <span>Nota ta:</span>
        <app-star-rating [idPrefix]="'rf-' + targetId()" [value]="form.controls.nota.value" (valueChange)="setNota($event)" [size]="26" />
      </div>
      @if (form.controls.nota.touched && form.controls.nota.invalid) {
        <p class="field-error">Alege o notă între 1 și 5 stele.</p>
      }

      <mat-form-field appearance="outline" subscriptSizing="dynamic">
        <mat-label>Comentariu</mat-label>
        <textarea [id]="'rf-comment-' + targetId()" matInput rows="3" maxlength="500" formControlName="comentariu"></textarea>
        <mat-hint align="end">{{ form.controls.comentariu.value.length }}/500</mat-hint>
        @if (form.controls.comentariu.invalid) {
          <mat-error>Comentariul trebuie să aibă între 3 și 500 de caractere.</mat-error>
        }
      </mat-form-field>

      @if (error()) {
        <p class="field-error" role="alert">{{ error() }}</p>
      }

      <button [id]="'rf-submit-' + targetId()" mat-flat-button type="submit" [disabled]="busy()">
        <mat-icon>send</mat-icon> {{ busy() ? 'Se trimite…' : 'Publică recenzia' }}
      </button>
    </form>
  `,
  styles: [
    `
      .review-form { display: flex; flex-direction: column; gap: 10px; }
      .rating-row { display: flex; align-items: center; gap: 8px; font-weight: 500; }
      .field-error { margin: 0; color: #a12a1e; font-size: 13px; }
      button { align-self: flex-end; }
    `,
  ],
})
export class ReviewForm {
  readonly targetType = input.required<ReviewTarget>();
  readonly targetId = input.required<string>();
  readonly added = output<Review>();

  private readonly reviews = inject(ReviewsService);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);

  readonly form = new FormGroup({
    nota: new FormControl(0, { nonNullable: true, validators: [Validators.min(1), Validators.max(5)] }),
    comentariu: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(500), Validators.pattern(/^\s*\S(.*\S)?\s*$/s), (c) => (c.value.trim().length < 3 ? { minlength: true } : null)],
    }),
  });

  setNota(n: number): void {
    this.form.controls.nota.setValue(n);
    this.form.controls.nota.markAsTouched();
  }

  submit(): void {
    this.form.markAllAsTouched();
    this.error.set(null);
    if (this.form.invalid) return;

    this.busy.set(true);
    const { nota, comentariu } = this.form.getRawValue();
    this.reviews.add({ target_type: this.targetType(), target_id: this.targetId(), nota, comentariu: comentariu.trim() }).subscribe({
      next: (review) => {
        this.busy.set(false);
        this.form.reset({ nota: 0, comentariu: '' });
        this.added.emit(review);
      },
      error: (e) => {
        this.busy.set(false);
        this.error.set(apiErrorMessage(e, 'Recenzia nu a putut fi salvată.'));
      },
    });
  }
}
