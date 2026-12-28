import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { apiErrorMessage } from '../../models/api.models';
import { MASIVE, SPECIFICURI_CULINARE, TIPURI_LOCAL } from '../../models/local.model';
import { LocalData, LocalProposal, LocalRecord } from '../../models/local-admin.model';
import { LocaluriService } from '../../services/localuri.service';

type LocalForm = FormGroup<{
  nume: FormControl<string>;
  tip_local: FormControl<string>;
  specific_culinar: FormControl<string>;
  masiv: FormControl<string>;
  altitudine: FormControl<number | null>;
  lat: FormControl<number | null>;
  lng: FormControl<number | null>;
  program: FormControl<string>;
  pret_mediu: FormControl<number | null>;
}>;

function createLocalForm(): LocalForm {
  return new FormGroup({
    nume: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    tip_local: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    specific_culinar: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    masiv: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    altitudine: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
    lat: new FormControl<number | null>(null, [Validators.required]),
    lng: new FormControl<number | null>(null, [Validators.required]),
    program: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    pret_mediu: new FormControl<number | null>(null, [Validators.required, Validators.min(0)]),
  });
}

function localPayload(form: LocalForm): LocalData {
  const value = form.getRawValue();
  return {
    nume: value.nume.trim(),
    tip_local: value.tip_local.trim(),
    specific_culinar: value.specific_culinar.trim(),
    masiv: value.masiv.trim(),
    altitudine: value.altitudine ?? 0,
    lat: value.lat ?? 0,
    lng: value.lng ?? 0,
    program: value.program.trim(),
    pret_mediu: value.pret_mediu ?? 0,
  };
}

@Component({
  selector: 'app-owner-panel-page',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './owner-panel.page.html',
  styleUrl: './owner-panel.page.scss',
})
export class OwnerPanelPage {
  private readonly localuri = inject(LocaluriService);

  readonly proposals = signal<LocalProposal[]>([]);
  readonly locals = signal<LocalRecord[]>([]);
  readonly tipuriLocal = TIPURI_LOCAL;
  readonly specificuriCulinare = SPECIFICURI_CULINARE;
  readonly masive = MASIVE;
  readonly editingId = signal<string | null>(null);
  readonly loading = signal(true);
  readonly busy = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly proposalForm = createLocalForm();
  readonly editForm = createLocalForm();

  constructor() {
    this.load();
  }

  load(): void {
    this.loading.set(true);
    this.error.set(null);
    let remaining = 2;
    const loaded = () => {
      remaining -= 1;
      if (remaining === 0) this.loading.set(false);
    };

    this.localuri.myProposals().pipe(finalize(loaded)).subscribe({
      next: (items) => this.proposals.set(items),
      error: (e: unknown) => this.error.set(apiErrorMessage(e, 'Propunerile nu au putut fi încărcate.')),
    });
    this.localuri.myLocals().pipe(finalize(loaded)).subscribe({
      next: (items) => this.locals.set(items),
      error: (e: unknown) => this.error.set(apiErrorMessage(e, 'Localurile nu au putut fi încărcate.')),
    });
  }

  submitProposal(): void {
    this.proposalForm.markAllAsTouched();
    if (this.proposalForm.invalid || this.busy()) return;

    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.localuri.propose(localPayload(this.proposalForm)).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (proposal) => {
        this.proposals.update((items) => [proposal, ...items]);
        this.proposalForm.reset();
        this.notice.set('Propunerea a fost trimisă.');
      },
      error: (e: unknown) => this.error.set(apiErrorMessage(e, 'Propunerea nu a putut fi trimisă.')),
    });
  }

  startEdit(local: LocalRecord): void {
    this.editingId.set(local.id);
    this.editForm.reset({
      nume: local.nume,
      tip_local: local.tip_local,
      specific_culinar: local.specific_culinar,
      masiv: local.masiv,
      altitudine: local.altitudine,
      lat: local.lat,
      lng: local.lng,
      program: local.program,
      pret_mediu: local.pret_mediu,
    });
  }

  cancelEdit(): void {
    this.editingId.set(null);
    this.editForm.reset();
  }

  saveEdit(localId: string): void {
    this.editForm.markAllAsTouched();
    if (this.editForm.invalid || this.busy()) return;

    this.busy.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.localuri.update(localId, localPayload(this.editForm)).pipe(finalize(() => this.busy.set(false))).subscribe({
      next: (updated) => {
        this.locals.update((items) => items.map((item) => item.id === localId ? updated : item));
        this.cancelEdit();
        this.notice.set('Localul a fost actualizat.');
      },
      error: (e: unknown) => this.error.set(apiErrorMessage(e, 'Localul nu a putut fi actualizat.')),
    });
  }
}
