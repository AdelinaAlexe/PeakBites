import { Component, inject, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { User, apiErrorMessage } from '../../models/api.models';
import { LocalProposal } from '../../models/local-admin.model';
import { AdminService } from '../../services/admin.service';

@Component({
  selector: 'app-admin-panel-page',
  standalone: true,
  imports: [ReactiveFormsModule, MatButtonModule, MatFormFieldModule, MatInputModule, MatSelectModule],
  templateUrl: './admin-panel.page.html',
  styleUrl: './admin-panel.page.scss',
})
export class AdminPanelPage {
  private readonly admin = inject(AdminService);

  readonly proposals = signal<LocalProposal[]>([]);
  readonly owners = signal<User[]>([]);
  readonly loading = signal(true);
  readonly busyId = signal<string | null>(null);
  readonly assigning = signal(false);
  readonly error = signal<string | null>(null);
  readonly notice = signal<string | null>(null);
  readonly assignForm = new FormGroup({
    local_id: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
    owner_id: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
  });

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
    this.admin.proposals().pipe(finalize(loaded)).subscribe({
      next: (items) => this.proposals.set(items),
      error: (e: unknown) => this.error.set(apiErrorMessage(e, 'Propunerile nu au putut fi încărcate.')),
    });
    this.admin.users().pipe(finalize(loaded)).subscribe({
      next: (users) => this.owners.set(users.filter((user) => user.rol === 'proprietar')),
      error: (e: unknown) => this.error.set(apiErrorMessage(e, 'Utilizatorii nu au putut fi încărcați.')),
    });
  }

  approve(proposal: LocalProposal): void {
    this.process(proposal, true);
  }

  reject(proposal: LocalProposal): void {
    this.process(proposal, false);
  }

  assignOwner(): void {
    this.assignForm.markAllAsTouched();
    if (this.assignForm.invalid || this.assigning()) return;
    const { local_id, owner_id } = this.assignForm.getRawValue();
    this.assigning.set(true);
    this.error.set(null);
    this.notice.set(null);
    this.admin.assignOwner(local_id.trim(), owner_id).pipe(finalize(() => this.assigning.set(false))).subscribe({
      next: () => {
        this.assignForm.reset();
        this.notice.set('Proprietarul a fost alocat localului.');
      },
      error: (e: unknown) => this.error.set(apiErrorMessage(e, 'Proprietarul nu a putut fi alocat.')),
    });
  }

  private process(proposal: LocalProposal, approve: boolean): void {
    if (this.busyId()) return;
    this.busyId.set(proposal.id);
    this.error.set(null);
    this.notice.set(null);
    const request = approve
      ? this.admin.approveProposal(proposal.id)
      : this.admin.rejectProposal(proposal.id);
    request.pipe(finalize(() => this.busyId.set(null))).subscribe({
      next: () => {
        this.proposals.update((items) => items.filter((item) => item.id !== proposal.id));
        this.notice.set(approve ? 'Propunerea a fost aprobată.' : 'Propunerea a fost respinsă.');
      },
      error: (e: unknown) => this.error.set(apiErrorMessage(e, 'Propunerea nu a putut fi procesată.')),
    });
  }
}
