import { Component, Injectable, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { PresenceService } from '../../core/services/presence.service';
import { Contact } from '../../core/models/models';
import { ChatPopupComponent, OpenChat } from './chat-popup.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Gère les fenêtres de chat flottantes ouvertes (max 3) et les contacts (bulles). */
@Injectable({ providedIn: 'root' })
export class ChatDockService {
  readonly openChats = signal<OpenChat[]>([]);
  /** Artisans suivis, affichés en bulles flottantes. */
  readonly contacts = signal<Contact[]>([]);
  private api = inject(ApiService);

  /** Ouvre (ou met au premier plan) une fenêtre de chat avec un utilisateur. */
  openWith(otherId: string, name: string, avatarUrl?: string | null) {
    const already = this.openChats().find(c => c.otherId === otherId);
    if (already) return; // déjà ouverte
    this.api.startConversation(otherId).subscribe(c => {
      this.openChats.update(list => {
        if (list.some(x => x.convId === c.id)) return list;
        return [...list, { convId: c.id, otherId, name, avatarUrl }].slice(-3);
      });
    });
  }

  close(convId: string) {
    this.openChats.update(l => l.filter(x => x.convId !== convId));
  }

  loadContacts() {
    this.api.following().subscribe({ next: c => this.contacts.set(c), error: () => this.contacts.set([]) });
  }
  clearContacts() { this.contacts.set([]); }
}

/**
 * Coin bas-droit : bulles des contacts + bouton « nouveau message »,
 * et fenêtres de chat ouvertes juste à leur gauche.
 */
@Component({
  selector: 'app-chat-dock',
  imports: [ChatPopupComponent, AvatarComponent, IconComponent, I18N],
  template: `
  <div class="dock" [class.with-heads]="showHeads">
    @for (c of dock.openChats(); track c.convId) {
      <app-chat-popup [chat]="c" (closed)="dock.close(c.convId)"></app-chat-popup>
    }
  </div>

  @if (showHeads) {
    <div class="heads">
      @for (c of dock.contacts().slice(0, 6); track c.userId) {
        <button class="head" (click)="dock.openWith(c.userId, c.fullName, c.avatarUrl)" [attr.data-name]="c.fullName + (presence.label(c.userId) ? ' · ' + presence.label(c.userId) : '')" [attr.aria-label]="'Discuter avec {name}' | t: { name: c.fullName }">
          <app-avatar [name]="c.fullName" [src]="c.avatarUrl" [size]="48" [online]="presence.isOnline(c.userId)" [recent]="presence.recent(c.userId)" />
        </button>
      }
      <button class="head compose" (click)="newMessage()" [attr.data-name]="'Nouveau message' | t" [attr.aria-label]="'Nouveau message' | t">
        <app-icon name="edit" [size]="22" />
      </button>
    </div>
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .dock {
      position: fixed; inset-inline-end: 16px; bottom: 0; z-index: 900;
      display: flex; align-items: flex-end; gap: 12px; pointer-events: none;
    }
    .dock.with-heads { inset-inline-end: 88px; }

    .heads {
      position: fixed; inset-inline-end: 16px; bottom: 16px; z-index: 901;
      display: flex; flex-direction: column; align-items: center; gap: 10px;
    }
    .head {
      position: relative; width: 48px; height: 48px; border-radius: 50%; border: none; padding: 0;
      cursor: pointer; background: #fff; box-shadow: 0 2px 8px rgba(0,0,0,.2);
      display: flex; align-items: center; justify-content: center;
      transition: transform .12s ease;
    }
    .head:hover { transform: scale(1.06); }
    .head.compose { color: var(--ink); background: #fff; }
    .head.compose:hover { background: var(--hover); }
    /* Nom au survol, à gauche de la bulle (à droite en arabe) */
    .head:hover::before {
      content: attr(data-name); position: absolute; inset-inline-end: calc(100% + 10px); top: 50%; transform: translateY(-50%);
      background: rgba(0,0,0,.8); color: #fff; font-size: 13px; font-weight: 500; white-space: nowrap;
      padding: 6px 10px; border-radius: 8px; pointer-events: none;
    }
    @media (max-width: 520px) {
      .dock { inset-inline: 8px; justify-content: flex-end; }
      .dock.with-heads { inset-inline-end: 72px; inset-inline-start: 8px; }
      .heads { inset-inline-end: 8px; bottom: 8px; }
    }
  `]
})
export class ChatDockComponent {
  dock = inject(ChatDockService);
  presence = inject(PresenceService);
  private auth = inject(AuthService);
  private router = inject(Router);
  private onMessagesPage = signal(false);

  constructor() {
    effect(() => {
      if (this.auth.isLoggedIn()) this.dock.loadContacts();
      else this.dock.clearContacts();
    }, { allowSignalWrites: true });
    effect(() => this.presence.track(this.dock.contacts().map(c => c.userId)));
    this.onMessagesPage.set(this.router.url.startsWith('/messages'));
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(e => {
      this.onMessagesPage.set((e as NavigationEnd).urlAfterRedirects.startsWith('/messages'));
    });
  }

  /** Bulles visibles quand on est connecté, hors page Messages. */
  /** Pas sur l'administration : le bouton y cacherait les actions en bout de ligne. */
  get showHeads() { return this.auth.isLoggedIn() && !this.onMessagesPage() && !this.router.url.startsWith('/admin'); }

  newMessage() { this.router.navigate(['/messages']); }
}
