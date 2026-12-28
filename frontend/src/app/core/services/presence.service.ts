import { Injectable, signal } from '@angular/core';
import { ApiService } from './api.service';
import { RealtimeService } from './realtime.service';
import { AuthService } from './auth.service';
import { Presence } from '../models/models';
import { t, tn } from '../i18n/i18n';

/**
 * Présence réelle des utilisateurs (« En ligne », « Actif il y a 5 min »).
 * Les composants appellent track(ids) pour les personnes affichées ; l'état initial
 * est lu par lots via l'API puis tenu à jour par les événements SignalR PresenceChanged.
 */
@Injectable({ providedIn: 'root' })
export class PresenceService {
  private readonly state = signal<Record<string, Presence>>({});
  /** Horloge (rafraîchie chaque minute) pour que « il y a X min » avance tout seul. */
  private readonly now = signal(Date.now());
  private readonly known = new Set<string>();
  private pending = new Set<string>();
  private timer?: ReturnType<typeof setTimeout>;

  constructor(private api: ApiService, rt: RealtimeService, private auth: AuthService) {
    rt.presence$.subscribe(p => this.state.update(s => ({
      ...s,
      [p.userId]: {
        userId: p.userId,
        online: p.online,
        lastSeenAt: p.online ? s[p.userId]?.lastSeenAt : (p.lastSeenAt ?? new Date().toISOString())
      }
    })));
    // Après (re)connexion au hub, des changements ont pu être manqués : on relit tout.
    rt.chatConnected$.subscribe(() => {
      this.known.forEach(id => this.pending.add(id));
      this.schedule();
    });
    setInterval(() => this.now.set(Date.now()), 60_000);
  }

  /** Demande la présence de ces utilisateurs (regroupé en un seul appel, mis en cache). */
  track(ids: Iterable<string | null | undefined>) {
    if (!this.auth.isLoggedIn()) return; // réservé aux membres connectés
    for (const id of ids) {
      if (id && !this.known.has(id)) {
        this.known.add(id);
        this.pending.add(id);
      }
    }
    this.schedule();
  }

  isOnline(userId: string | null | undefined): boolean {
    return !!userId && !!this.state()[userId]?.online;
  }

  /** « En ligne », « Actif il y a 12 min », « Actif il y a 3 h », « Actif hier »… ou "" si inconnu / trop ancien. */
  label(userId: string | null | undefined): string {
    if (!userId) return '';
    const p = this.state()[userId];
    if (!p) return '';
    if (p.online) return t('En ligne');
    const mins = this.minutesSince(p.lastSeenAt);
    if (mins == null) return '';
    if (mins < 1) return t('Actif à l’instant');
    if (mins < 60) return tn(mins, 'Actif il y a {n} min', 'Actif il y a {n} min');
    const h = Math.floor(mins / 60);
    if (h < 24) return tn(h, 'Actif il y a {n} h', 'Actif il y a {n} h');
    const d = Math.floor(h / 24);
    if (d === 1) return t('Actif hier');
    if (d < 7) return tn(d, 'Actif il y a {n} j', 'Actif il y a {n} j');
    return '';
  }

  /** Durée courte pour une pastille (« 5 min ») si l'utilisateur était actif il y a moins d'une heure. */
  recent(userId: string | null | undefined): string | null {
    if (!userId) return null;
    const p = this.state()[userId];
    if (!p || p.online) return null;
    const mins = this.minutesSince(p.lastSeenAt);
    return mins != null && mins < 60 ? tn(Math.max(1, mins), '{n} min', '{n} min') : null;
  }

  /** Déconnexion : on oublie tout. */
  reset() {
    this.state.set({});
    this.known.clear();
    this.pending.clear();
  }

  private minutesSince(iso?: string | null): number | null {
    if (!iso) return null;
    return Math.max(0, Math.floor((this.now() - Date.parse(iso)) / 60_000));
  }

  private schedule() {
    if (this.timer || this.pending.size === 0) return;
    this.timer = setTimeout(() => this.flush(), 40);
  }

  private flush() {
    this.timer = undefined;
    const ids = [...this.pending];
    this.pending.clear();
    for (let i = 0; i < ids.length; i += 100) {
      this.api.presence(ids.slice(i, i + 100)).subscribe({
        next: list => this.state.update(s => {
          const next = { ...s };
          for (const p of list) next[p.userId] = p;
          return next;
        }),
        error: () => ids.slice(i, i + 100).forEach(id => this.known.delete(id))
      });
    }
  }
}
