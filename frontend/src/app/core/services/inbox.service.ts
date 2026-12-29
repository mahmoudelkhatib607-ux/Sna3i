import { Injectable, computed, effect, inject, signal } from '@angular/core';
import { Conversation } from '../models/models';
import { ApiService } from './api.service';
import { AuthService } from './auth.service';
import { PresenceService } from './presence.service';
import { RealtimeService } from './realtime.service';

/** Mes discussions, tenues à jour en direct : liste de la messagerie et pastille « non lus » de l'icône Messages. */
@Injectable({ providedIn: 'root' })
export class InboxService {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private presence = inject(PresenceService);

  readonly conversations = signal<Conversation[]>([]);
  readonly loaded = signal(false);
  /** Nombre de discussions avec des messages non lus. */
  readonly unread = computed(() => this.conversations().filter(c => c.unreadCount > 0).length);
  private timer?: ReturnType<typeof setTimeout>;
  private seq = 0;

  constructor() {
    const rt = inject(RealtimeService);
    effect(() => {
      if (this.auth.isLoggedIn()) this.refresh();
      else { this.seq++; this.conversations.set([]); this.loaded.set(false); }
    }, { allowSignalWrites: true });
    // Le hub ne diffuse que les discussions ouvertes : pour les autres, c'est la notification qui prévient.
    rt.message$.subscribe(() => this.refreshSoon());
    rt.notification$.subscribe(() => this.refreshSoon());
    rt.chatConnected$.subscribe(() => this.refreshSoon());
    rt.messagesRead$.subscribe(({ conversationId, readerId }) => readerId === this.auth.userId
      ? this.patch(conversationId, { unreadCount: 0 })
      : this.patch(conversationId, { lastMessageRead: true }));
  }

  refresh() {
    clearTimeout(this.timer);
    const seq = ++this.seq;
    this.api.conversations().subscribe({
      next: list => {
        if (seq !== this.seq) return;
        this.conversations.set(list);
        this.loaded.set(true);
        this.presence.track(list.map(c => c.otherUserId));
      },
      error: () => { if (seq === this.seq) this.loaded.set(true); }
    });
  }

  refreshSoon() {
    if (!this.auth.isLoggedIn()) return;
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), 200);
  }

  /** Discussion ouverte : plus rien de non lu, sans attendre le serveur. */
  markSeen(id: string) { this.patch(id, { unreadCount: 0 }); }

  private patch(id: string, change: Partial<Conversation>) {
    this.conversations.update(l => l.map(c => c.id === id ? { ...c, ...change } : c));
  }
}
