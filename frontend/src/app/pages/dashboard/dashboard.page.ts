import { Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import {
  ArcElement,
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  ChartConfiguration,
  DoughnutController,
  Legend,
  LinearScale,
  Tooltip,
} from 'chart.js';
import { Stats, apiErrorMessage } from '../../models/api.models';
import { StatsService } from '../../services/stats.service';

// Register only what we use (keeps the bundle small).
Chart.register(BarController, BarElement, CategoryScale, LinearScale, DoughnutController, ArcElement, Tooltip, Legend);

/** App palette (see styles.scss / bottom-nav). */
const GREEN = '#2e7d50';
const ORANGE = '#e8712c';
const AMBER = '#f2a93b';
const PALETTE = ['#2e7d50', '#e8712c', '#f2a93b', '#5b8c6e', '#c0392b', '#7aa88a', '#b5651d', '#1f3d2b'];
const FONT = { family: 'Inter, Roboto, sans-serif' };

@Component({
  selector: 'app-dashboard-page',
  standalone: true,
  imports: [MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  templateUrl: './dashboard.page.html',
  styleUrl: './dashboard.page.scss',
})
export class DashboardPage {
  private readonly statsService = inject(StatsService);

  readonly stats = signal<Stats | null>(null);
  readonly loading = signal(true);
  readonly error = signal<string | null>(null);

  private readonly masivCanvas = viewChild<ElementRef<HTMLCanvasElement>>('masivChart');
  private readonly tipCanvas = viewChild<ElementRef<HTMLCanvasElement>>('tipChart');
  private readonly altCanvas = viewChild<ElementRef<HTMLCanvasElement>>('altChart');
  private readonly ratingCanvas = viewChild<ElementRef<HTMLCanvasElement>>('ratingChart');
  private charts: Chart[] = [];

  /** Overall average rating, weighted by the number of reviews of each massif. */
  readonly ratingGeneral = computed(() => {
    const s = this.stats();
    if (!s) return 0;
    const all = Object.values(s.rating_pe_masiv);
    const total = all.reduce((n, r) => n + r.total, 0);
    return total ? Math.round((all.reduce((n, r) => n + r.medie * r.total, 0) / total) * 10) / 10 : 0;
  });

  readonly hasRatings = computed(() => (this.stats()?.total_recenzii ?? 0) > 0);

  constructor() {
    inject(DestroyRef).onDestroy(() => this.destroyCharts());

    // Draw the charts once both the data and the <canvas> elements exist.
    effect(() => {
      const s = this.stats();
      const canvases = [this.masivCanvas(), this.tipCanvas(), this.altCanvas(), this.ratingCanvas()];
      if (s && canvases.every(Boolean)) this.renderCharts(s, canvases.map((c) => c!.nativeElement));
    });

    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    this.statsService.get().subscribe({
      next: (s) => {
        this.stats.set(s);
        this.loading.set(false);
      },
      error: (e) => {
        this.destroyCharts();
        this.stats.set(null);
        this.error.set(apiErrorMessage(e, 'Statisticile nu au putut fi încărcate.'));
        this.loading.set(false);
      },
    });
  }

  private renderCharts(s: Stats, [masiv, tip, alt, rating]: HTMLCanvasElement[]): void {
    this.destroyCharts();
    const base = {
      responsive: true,
      maintainAspectRatio: false,
      plugins: { legend: { display: false, labels: { font: FONT } }, tooltip: { bodyFont: FONT, titleFont: FONT } },
    };
    const axes = (stepSize?: number, max?: number) => ({
      x: { grid: { display: false }, ticks: { font: FONT } },
      y: { beginAtZero: true, max, ticks: { font: FONT, precision: 0, stepSize }, grid: { color: 'rgba(31,61,43,0.08)' } },
    });

    const bar = (el: HTMLCanvasElement, labels: string[], data: number[], color: string | string[], label: string): ChartConfiguration<'bar'> => ({
      type: 'bar',
      data: { labels, datasets: [{ label, data, backgroundColor: color, borderRadius: 8, maxBarThickness: 42 }] },
      options: { ...base, scales: axes() },
    });

    const ratingLabels = Object.keys(s.rating_pe_masiv);
    this.charts = [
      new Chart(masiv, bar(masiv, Object.keys(s.pe_masiv), Object.values(s.pe_masiv), GREEN, 'Localuri')),
      new Chart(tip, {
        type: 'doughnut',
        data: { labels: Object.keys(s.pe_tip), datasets: [{ data: Object.values(s.pe_tip), backgroundColor: PALETTE, borderColor: '#fff', borderWidth: 3 }] },
        options: { ...base, cutout: '62%', plugins: { ...base.plugins, legend: { display: true, position: 'bottom', labels: { font: FONT, usePointStyle: true } } } },
      }),
      new Chart(alt, bar(alt, Object.keys(s.pe_altitudine).map((k) => `${k} m`), Object.values(s.pe_altitudine), [AMBER, ORANGE, GREEN, '#1f3d2b'], 'Localuri')),
      new Chart(rating, {
        type: 'bar',
        data: {
          labels: ratingLabels,
          datasets: [{ label: 'Notă medie', data: ratingLabels.map((m) => s.rating_pe_masiv[m].medie), backgroundColor: ORANGE, borderRadius: 8, maxBarThickness: 26 }],
        },
        options: {
          ...base,
          indexAxis: 'y',
          scales: {
            x: { beginAtZero: true, max: 5, ticks: { font: FONT, stepSize: 1 }, grid: { color: 'rgba(31,61,43,0.08)' } },
            y: { grid: { display: false }, ticks: { font: FONT } },
          },
          plugins: {
            ...base.plugins,
            tooltip: {
              ...base.plugins.tooltip,
              callbacks: { label: (ctx) => ` ${ctx.parsed.x} / 5 (${s.rating_pe_masiv[ratingLabels[ctx.dataIndex]].total} recenzii)` },
            },
          },
        },
      }),
    ];
  }

  private destroyCharts(): void {
    this.charts.forEach((c) => c.destroy());
    this.charts = [];
  }
}
