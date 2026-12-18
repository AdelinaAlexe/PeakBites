import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../environments/environment';
import { AuthResponse, LoginRequest, RegisterRequest, User } from '../models/api.models';
import { isJwtExpired } from './jwt.util';

const TOKEN_KEY = 'pb_token';
const USER_KEY = 'pb_user';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly http = inject(HttpClient);
  private readonly base = `${environment.apiUrl}/auth`;

  private readonly _token = signal<string | null>(null);
  private readonly _user = signal<User | null>(null);

  /** Current JWT (null when logged out). */
  readonly token = this._token.asReadonly();
  readonly user = this._user.asReadonly();
  readonly isLoggedIn = computed(() => !!this._token() && !!this._user());
  readonly role = computed(() => this._user()?.rol ?? null);

  constructor() {
    const token = localStorage.getItem(TOKEN_KEY);
    const user = localStorage.getItem(USER_KEY);
    if (token && user && !isJwtExpired(token)) {
      this._token.set(token);
      this._user.set(JSON.parse(user) as User);
    } else {
      this.logout();
    }
  }

  login(data: LoginRequest): Observable<User> {
    return this.http.post<AuthResponse>(`${this.base}/login`, data).pipe(
      tap((res) => this.store(res)),
      map((res) => res.user),
    );
  }

  register(data: RegisterRequest): Observable<User> {
    return this.http.post<AuthResponse>(`${this.base}/register`, data).pipe(
      tap((res) => this.store(res)),
      map((res) => res.user),
    );
  }

  /** Validates the session against the backend and refreshes the stored user. */
  me(): Observable<User> {
    return this.http.get<User | { user: User }>(`${this.base}/me`).pipe(
      map((res) => ('user' in res ? res.user : res)),
      tap((user) => {
        this._user.set(user);
        localStorage.setItem(USER_KEY, JSON.stringify(user));
      }),
    );
  }

  logout(): void {
    this._token.set(null);
    this._user.set(null);
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }

  private store(res: AuthResponse): void {
    this._token.set(res.token);
    this._user.set(res.user);
    localStorage.setItem(TOKEN_KEY, res.token);
    localStorage.setItem(USER_KEY, JSON.stringify(res.user));
  }
}
