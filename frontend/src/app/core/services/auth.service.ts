import { Injectable, computed, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, catchError, map, of, tap } from 'rxjs';
import { background } from '../http/api-error';
import { environment } from '../../../environments/environment';
import { AuthResponse } from '../models/models';

const STORAGE_KEY = 'yedpro_auth';

@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly api = environment.apiUrl;
  private _auth = signal<AuthResponse | null>(this.restore());

  readonly current = this._auth.asReadonly();
  readonly isLoggedIn = computed(() => !!this._auth());
  readonly fullName = computed(() => this._auth()?.fullName ?? '');
  readonly avatarUrl = computed(() => this._auth()?.avatarUrl ?? null);

  constructor(private http: HttpClient) {}

  get token(): string | null { return this._auth()?.token ?? null; }
  get userId(): string | null { return this._auth()?.userId ?? null; }

  hasRole(role: string): boolean { return this._auth()?.roles?.includes(role) ?? false; }
  get isArtisan() { return this.hasRole('Artisan'); }
  get isClient() { return this.hasRole('Client'); }
  get isAdmin() { return this.hasRole('Admin'); }
  /** Équipe : administrateur ou modérateur. */
  get isStaff() { return this.isAdmin || this.hasRole('Moderator'); }

  login(email: string, password: string): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.api}/auth/login`, { email, password })
      .pipe(tap(r => this.persist(r)));
  }

  register(payload: any): Observable<AuthResponse> {
    return this.http.post<AuthResponse>(`${this.api}/auth/register`, payload)
      .pipe(tap(r => this.persist(r)));
  }

  /** Rôles du moment : un accès à l'administration peut être donné ou retiré après la connexion. */
  refreshRoles(): Observable<boolean> {
    return this.http.get<string[]>(`${this.api}/users/me/roles`, { context: background() }).pipe(
      map(roles => {
        const cur = this._auth();
        if (cur && [...cur.roles].sort().join() !== [...roles].sort().join()) this.persist({ ...cur, roles });
        return true;
      }),
      catchError(() => of(false)));
  }

  logout(): void {
    localStorage.removeItem(STORAGE_KEY);
    this._auth.set(null);
  }

  /** Met à jour l'avatar dans la session (barre du haut) après changement de photo. */
  setAvatar(url: string): void {
    const cur = this._auth();
    if (cur) this.persist({ ...cur, avatarUrl: url });
  }

  private persist(r: AuthResponse) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(r));
    this._auth.set(r);
  }

  private restore(): AuthResponse | null {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    try {
      const r = JSON.parse(raw) as AuthResponse;
      if (new Date(r.expiresAt) < new Date()) { localStorage.removeItem(STORAGE_KEY); return null; }
      return r;
    } catch { return null; }
  }
}
