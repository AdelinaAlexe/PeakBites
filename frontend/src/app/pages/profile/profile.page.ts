import { Component, effect, inject, signal, untracked } from '@angular/core';
import { AbstractControl, FormControl, FormGroup, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar, MatSnackBarModule } from '@angular/material/snack-bar';
import { MatTabsModule } from '@angular/material/tabs';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { environment } from '../../../environments/environment';
import { Rol, apiErrorMessage } from '../../models/api.models';
import { MAX_ALTITUDINE, SPECIFICURI_CULINARE } from '../../models/local.model';
import { AuthService } from '../../services/auth.service';
import { PreferencesService } from '../../services/preferences.service';
import { Router, RouterLink } from '@angular/router';

const MAX_BUGET = 10000;
const ROUTE_TEMP_KEY = 'pb_pending_route';

function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  return group.get('parola')?.value === group.get('confirmare')?.value ? null : { mismatch: true };
}

@Component({
  selector: 'app-profile-page',
  standalone: true,
  imports: [
    ReactiveFormsModule,
    MatButtonModule,
    MatButtonToggleModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    MatSnackBarModule,
    MatTabsModule,
    MatProgressBarModule,
    RouterLink,
  ],
  templateUrl: './profile.page.html',
  styleUrl: './profile.page.scss',
})
export class ProfilePage {
  readonly auth = inject(AuthService);
  private readonly prefsService = inject(PreferencesService);
  private readonly snack = inject(MatSnackBar);
  private readonly router = inject(Router);

  readonly useMock = environment.useMockApi;
  readonly specificuri = SPECIFICURI_CULINARE;
  readonly maxAlt = MAX_ALTITUDINE;
  readonly maxBuget = MAX_BUGET;

  readonly hidePassword = signal(true);
  readonly loginBusy = signal(false);
  readonly loginError = signal<string | null>(null);
  readonly registerBusy = signal(false);
  readonly registerError = signal<string | null>(null);
  readonly prefsBusy = signal(false);
  readonly prefsLoading = signal(false);
  readonly prefsError = signal<string | null>(null);

  readonly loginForm = new FormGroup({
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
    parola: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(6)] }),
  });

  readonly registerForm = new FormGroup(
    {
      nume: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(2), Validators.maxLength(50)] }),
      email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email] }),
      parola: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.minLength(6)] }),
      confirmare: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      rol: new FormControl<Rol>('utilizator', { nonNullable: true, validators: [Validators.required] }),
    },
    { validators: passwordsMatch },
  );

  readonly prefsForm = new FormGroup({
    buget: new FormControl<number | null>(null, [Validators.min(0), Validators.max(MAX_BUGET)]),
    specific: new FormControl<string[]>([], { nonNullable: true }),
    altitudine_max: new FormControl<number | null>(null, [Validators.min(0), Validators.max(MAX_ALTITUDINE), Validators.pattern(/^\d+$/)]),
  });

  constructor() {
    // Load preferences each time the user logs in.
    effect(() => {
      if (this.auth.isLoggedIn()) untracked(() => this.loadPreferences());
    });
  }

  // ---------------- auth

  login(): void {
    this.loginForm.markAllAsTouched();
    this.loginError.set(null);
    if (this.loginForm.invalid) return;

    this.loginBusy.set(true);
    this.auth.login(this.loginForm.getRawValue()).subscribe({
      next: (user) => {
        this.loginBusy.set(false);
        this.loginForm.reset();
        this.snack.open(`Bine ai revenit, ${user.nume}!`, 'OK', { duration: 3000 });
        if (sessionStorage.getItem(ROUTE_TEMP_KEY)) void this.router.navigate(['/harta']);
      },
      error: (e: unknown) => {
        this.loginBusy.set(false);
        this.loginError.set(
          e instanceof HttpErrorResponse && e.status === 401
            ? 'Email sau parolă incorectă.'
            : apiErrorMessage(e, 'Autentificarea a eșuat.'),
        );
      },
    });
  }

  register(): void {
    this.registerForm.markAllAsTouched();
    this.registerError.set(null);
    if (this.registerForm.invalid) return;

    const { nume, email, parola, rol } = this.registerForm.getRawValue();
    this.registerBusy.set(true);
    this.auth.register({ nume: nume.trim(), email: email.trim(), parola, rol }).subscribe({
      next: (user) => {
        this.registerBusy.set(false);
        this.registerForm.reset({ rol: 'utilizator' });
        this.snack.open(`Cont creat. Bun venit, ${user.nume}!`, 'OK', { duration: 3000 });
        if (sessionStorage.getItem(ROUTE_TEMP_KEY)) void this.router.navigate(['/harta']);
      },
      error: (e: unknown) => {
        this.registerBusy.set(false);
        this.registerError.set(
          e instanceof HttpErrorResponse && e.status === 409
            ? 'Există deja un cont cu acest email.'
            : apiErrorMessage(e, 'Înregistrarea a eșuat.'),
        );
      },
    });
  }

  fillDemo(email: string, parola: string): void {
    this.loginForm.setValue({ email, parola });
  }

  logout(): void {
    this.auth.logout();
    this.prefsForm.reset({ buget: null, specific: [], altitudine_max: null });
    this.snack.open('Te-ai delogat.', 'OK', { duration: 2500 });
  }

  // ---------------- preferences

  loadPreferences(): void {
    this.prefsLoading.set(true);
    this.prefsError.set(null);
    this.prefsService.get().subscribe({
      next: (p) => {
        this.prefsForm.reset({ buget: p.buget, specific: p.specific ?? [], altitudine_max: p.altitudine_max });
        this.prefsLoading.set(false);
      },
      error: (e) => {
        this.prefsError.set(apiErrorMessage(e, 'Preferințele nu au putut fi încărcate.'));
        this.prefsLoading.set(false);
      },
    });
  }

  savePreferences(): void {
    this.prefsForm.markAllAsTouched();
    this.prefsError.set(null);
    if (this.prefsForm.invalid) return;

    const raw = this.prefsForm.getRawValue();
    const toNum = (v: unknown) => (v === null || v === '' || v === undefined ? null : Number(v));
    this.prefsBusy.set(true);
    this.prefsService.save({ buget: toNum(raw.buget), specific: raw.specific, altitudine_max: toNum(raw.altitudine_max) }).subscribe({
      next: () => {
        this.prefsBusy.set(false);
        this.prefsForm.markAsPristine();
        this.snack.open('Preferințele au fost salvate.', 'OK', { duration: 2500 });
      },
      error: (e) => {
        this.prefsBusy.set(false);
        this.prefsError.set(apiErrorMessage(e, 'Preferințele nu au putut fi salvate.'));
      },
    });
  }
}
