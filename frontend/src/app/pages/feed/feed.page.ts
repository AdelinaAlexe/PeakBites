import { Component, effect, inject, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { Itinerary, ReviewSummary, apiErrorMessage } from '../../models/api.models';
import { AuthService } from '../../services/auth.service';
import { ItinerariesService } from '../../services/itineraries.service';
import { ReviewsService } from '../../services/reviews.service';
import { StarRating } from '../../components/star-rating/star-rating';
import { ReviewList } from '../../components/review-list/review-list';
import { ReviewForm } from '../../components/review-form/review-form';

type FeedTab = 'public' | 'mine';

@Component({
  selector: 'app-feed-page',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatProgressBarModule, MatSnackBarModule, MatTabsModule, StarRating, ReviewList, ReviewForm],
  templateUrl: './feed.page.html',
  styleUrl: './feed.page.scss',
})
export class FeedPage {
  readonly auth = inject(AuthService);
  private readonly itineraries = inject(ItinerariesService);
  private readonly reviewsService = inject(ReviewsService);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);

  readonly tab = signal<FeedTab>('public');
  readonly items = signal<Itinerary[]>([]);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly expandedId = signal<string | null>(null);
  readonly reviews = signal<Record<string, ReviewSummary>>({});

  constructor() {
    // Reload when the tab or the login state changes (liked_by_me depends on the user).
    effect(() => {
      const logged = this.auth.isLoggedIn();
      if (!logged && this.tab() === 'mine') this.tab.set('public');
      const tab = this.tab();
      untracked(() => this.load(tab));
    });
  }

  onTabChange(index: number): void {
    this.tab.set(index === 1 ? 'mine' : 'public');
  }

  load(tab: FeedTab = this.tab()): void {
    this.loading.set(true);
    this.error.set(null);
    this.expandedId.set(null);
    (tab === 'mine' ? this.itineraries.getMine() : this.itineraries.getPublic()).subscribe({
      next: (list) => {
        this.items.set(list);
        this.loading.set(false);
      },
      error: (e) => {
        this.error.set(apiErrorMessage(e, 'Traseele nu au putut fi încărcate.'));
        this.loading.set(false);
      },
    });
  }

  like(it: Itinerary): void {
    if (!this.auth.isLoggedIn()) {
      this.askLogin('Autentifică-te ca să apreciezi traseele.');
      return;
    }
    // Optimistic update, reverted on error.
    const before = { likes: it.likes, liked_by_me: it.liked_by_me };
    this.patch(it.id, { liked_by_me: !before.liked_by_me, likes: before.likes + (before.liked_by_me ? -1 : 1) });
    this.itineraries.toggleLike(it.id).subscribe({
      next: (res) => this.patch(it.id, res),
      error: (e) => {
        this.patch(it.id, before);
        this.snack.open(apiErrorMessage(e, 'Aprecierea nu a putut fi salvată.'), 'OK', { duration: 3000 });
      },
    });
  }

  deleteItinerary(it: Itinerary): void {
    this.itineraries.delete(it.id).subscribe({
      next: () => {
        this.items.update((items) => items.filter((item) => item.id !== it.id));
        this.snack.open('Traseul a fost șters.', 'OK', { duration: 2500 });
      },
      error: (e) => this.snack.open(apiErrorMessage(e, 'Traseul nu a putut fi șters.'), 'OK', { duration: 3000 }),
    });
  }

  togglePublic(it: Itinerary): void {
    const next = !it.public;
    this.itineraries.setPublic(it.id, next).subscribe({
      next: (updated) => {
        this.patch(it.id, { public: updated.public });
        this.snack.open(updated.public ? 'Traseul este acum public în Feed.' : 'Traseul a fost ascuns din Feed.', 'OK', { duration: 2500 });
      },
      error: (e) => this.snack.open(apiErrorMessage(e, 'Vizibilitatea nu a putut fi schimbată.'), 'OK', { duration: 3000 }),
    });
  }

  toggleReviews(it: Itinerary): void {
    if (this.expandedId() === it.id) {
      this.expandedId.set(null);
      return;
    }
    this.expandedId.set(it.id);
    this.loadReviews(it.id);
  }

  loadReviews(id: string): void {
    this.reviewsService.getFor('itinerary', id).subscribe({
      next: (s) => {
        this.reviews.update((map) => ({ ...map, [id]: s }));
        this.patch(id, { medie_note: s.medie, nr_recenzii: s.total });
      },
      error: (e) => this.snack.open(apiErrorMessage(e, 'Recenziile nu au putut fi încărcate.'), 'OK', { duration: 3000 }),
    });
  }

  askLogin(message: string): void {
    this.snack
      .open(message, 'Autentificare', { duration: 4000 })
      .onAction()
      .subscribe(() => this.router.navigate(['/profil']));
  }

  difficultyClass(d: Itinerary['dificultate']): string {
    return d === 'Ușor' ? 'easy' : d === 'Mediu' ? 'medium' : 'hard';
  }

  private patch(id: string, changes: Partial<Itinerary>): void {
    this.items.update((list) => list.map((i) => (i.id === id ? { ...i, ...changes } : i)));
  }
}
