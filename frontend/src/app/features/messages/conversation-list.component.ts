import { Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { Contact, Conversation, UserLite } from '../../core/models/models';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ChatThemeService } from '../../core/services/chat-theme.service';
import { InboxService } from '../../core/services/inbox.service';
import { PresenceService } from '../../core/services/presence.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { ViewportService } from '../../core/services/viewport.service';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { WhenPipe } from '../../core/i18n/when.pipe';
import { t } from '../../core/i18n/i18n';

interface Person { id: string; name: string; avatar?: string | null; sub?: string; }

/**
 * Liste des discussions. Ordinateur : colonne de gauche. Téléphone : écran complet façon Messenger
 * (recherche, personnes en ligne, discussions, contacts, barre du bas).
 */
@Component({
  selector: 'app-conversation-list',
  host: { '(document:click)': 'closeMenu()' },
  imports: [FormsModule, RouterLink, IconComponent, AvatarComponent, WhenPipe, I18N],
  template: `
    @if (view.mobile()) {
      <header class="l-bar">
        <div (click)="$event.stopPropagation()">
          <button class="l-btn" (click)="menuOpen = !menuOpen" [attr.aria-label]="'Menu' | t" [attr.aria-expanded]="menuOpen"><app-icon name="menu" [size]="28" /></button>
          @if (menuOpen) {
            <div class="menu-pop">
              <a class="menu-item" routerLink="/feed"><app-icon name="home" [size]="24" /> {{ 'Retour à l’accueil' | t }}</a>
              <button class="menu-item" (click)="theme.toggle()" role="switch" [attr.aria-checked]="theme.dark()"><app-icon name="moon" [size]="24" /> {{ 'Messages en mode sombre' | t }}
                <span class="l-switch" [class.on]="theme.dark()" aria-hidden="true"></span></button>
              <a class="menu-item" routerLink="/parametres/blocages"><app-icon name="block" [size]="24" /> {{ 'Personnes bloquées' | t }}</a>
            </div>
          }
        </div>
        <h1>{{ (tab() === 'chats' ? 'messages' : 'contacts') | t }}</h1>
        <button class="l-btn" (click)="compose()" [attr.aria-label]="'Nouveau message' | t"><app-icon name="compose" [size]="26" /></button>
        <a class="l-home" routerLink="/feed" [attr.aria-label]="'Accueil YedPro' | t"><img src="icons/logo.png" alt="" />@if (rt.unread()) { <b>{{ rt.unread() > 9 ? '9+' : rt.unread() }}</b> }</a>
      </header>
    }
    <div class="m-list-head">
      @if (!view.mobile()) { <h2>{{ 'Discussions' | t }}</h2> }
      <div class="m-search">
        <app-icon name="search" [size]="view.mobile() ? 22 : 16" />
        <input #search class="pill-input" [ngModel]="filter()" (ngModelChange)="onFilter($event)" type="search" enterkeyhint="search"
               [placeholder]="(view.mobile() ? 'Rechercher' : 'Rechercher dans les messages') | t" dir="auto" />
        @if (filter()) { <button class="l-clear" (click)="onFilter('')" [attr.aria-label]="'Effacer' | t"><app-icon name="close" [size]="18" /></button> }
      </div>
    </div>

    <div class="m-list-scroll">
      @if (view.mobile() && tab() === 'chats' && !filter()) {
        <div class="l-actives">
          <button class="l-active" (click)="story.click()">
            <span class="l-active-av"><app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="68" /><span class="l-plus"><app-icon name="plus" [size]="16" /></span></span>
            <small>{{ 'Créer une story' | t }}</small>
          </button>
          @for (p of actives(); track p.id) {
            <button class="l-active" (click)="talkTo(p)">
              <app-avatar [name]="p.name" [src]="p.avatar" [size]="68" [online]="presence.isOnline(p.id)" [recent]="presence.recent(p.id)" />
              <small>{{ p.name.split(' ')[0] }}</small>
            </button>
          }
        </div>
      }

      @if (tab() === 'chats' || !view.mobile()) {
        @for (c of chats(); track c.id) {
          <button class="m-conv" [class.active]="c.id === activeId" [class.unread]="c.unreadCount > 0" (click)="open.emit(c.id)">
            <app-avatar [name]="c.otherUserName" [src]="c.otherUserAvatarUrl" [size]="view.mobile() ? 60 : 56"
                        [online]="!c.isBlocked && presence.isOnline(c.otherUserId)" [recent]="c.isBlocked ? null : presence.recent(c.otherUserId)" />
            <span class="m-conv-body">
              <span class="m-conv-name">{{ c.otherUserName }}</span>
              <span class="m-preview">
                @if (c.lastMessageMine && c.lastMessage && !callText(c)) { <span class="m-time">{{ 'Vous :' | t }}</span> }
                <span class="m-preview-text" dir="auto">{{ preview(c) }}</span>
                @if (!view.mobile()) { <span class="m-time">· {{ c.lastMessageAt | when }}</span> }
              </span>
            </span>
            <span class="m-conv-end">
              @if (view.mobile()) { <span class="m-time">{{ c.lastMessageAt | when }}</span> }
              @if (c.unreadCount > 0) { <span class="m-badge" [attr.aria-label]="'Non lu' | t"></span> }
              @else if (c.lastMessageMine && c.lastMessageRead) { <app-avatar class="m-seen" [name]="c.otherUserName" [src]="c.otherUserAvatarUrl" [size]="16" [attr.title]="'Vu' | t" /> }
            </span>
          </button>
        }
      } @else {
        @for (p of people(); track p.id) {
          <button class="m-conv" (click)="talkTo(p)">
            <app-avatar [name]="p.name" [src]="p.avatar" [size]="48" [online]="presence.isOnline(p.id)" [recent]="presence.recent(p.id)" />
            <span class="m-conv-body"><span class="m-conv-name">{{ p.name }}</span>
              @if (presence.label(p.id) || p.sub; as s) { <span class="m-preview"><span class="m-preview-text">{{ s }}</span></span> }
            </span>
          </button>
        }
      }

      @if (found().length) {
        <h3 class="l-more">{{ 'Autres artisans' | t }}</h3>
        @for (p of found(); track p.id) {
          <button class="m-conv" (click)="talkTo(p)">
            <app-avatar [name]="p.name" [src]="p.avatar" [size]="48" />
            <span class="m-conv-body"><span class="m-conv-name">{{ p.name }}</span><span class="m-preview">{{ 'Artisan' | t }}</span></span>
          </button>
        }
      }
      @if (inbox.loaded() && nothing()) {
        <div class="m-list-empty">
          <app-icon name="chat" [size]="36" />
          <p>{{ (filter() ? 'Aucune discussion trouvée' : 'Aucune discussion pour le moment') | t }}</p>
          @if (!filter()) { <a class="btn btn-primary" routerLink="/search">{{ 'Trouver un artisan' | t }}</a> }
        </div>
      }
    </div>

    @if (view.mobile()) {
      <nav class="l-nav">
        <button [class.on]="tab() === 'chats'" (click)="show('chats')" [attr.aria-label]="'Discussions' | t">
          <span><app-icon name="chat" [size]="27" />@if (inbox.unread()) { <b>{{ inbox.unread() > 9 ? '9+' : inbox.unread() }}</b> }</span>
        </button>
        <button [class.on]="tab() === 'people'" (click)="show('people')" [attr.aria-label]="'Contacts' | t"><span><app-icon name="people" [size]="29" /></span></button>
        <button (click)="story.click()" [attr.aria-label]="'Créer une story' | t"><span><app-icon name="addSquare" [size]="28" /></span></button>
        <a routerLink="/notifications" [attr.aria-label]="'Notifications' | t"><span><app-icon name="bell" [size]="27" />@if (rt.unread()) { <b class="dot"></b> }</span></a>
      </nav>
    }
    <input #story type="file" accept="image/*" hidden (change)="addStory($event)" />
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .m-list-head { padding: 12px 16px 8px; }
    .m-list-head h2 { margin: 0 0 12px; font-size: 24px; font-weight: 700; }
    .m-search { display: flex; align-items: center; gap: 6px; padding-inline-start: 12px; background: var(--bg); border-radius: 20px; color: var(--placeholder); }
    .m-search input { padding-inline-start: 0; flex: 1; min-width: 0; }
    .m-search input::-webkit-search-cancel-button { display: none; }
    .l-clear { border: none; background: none; color: inherit; padding: 8px 12px; display: flex; cursor: pointer; }
    .m-list-scroll { flex: 1; overflow-y: auto; padding: 0 8px 8px; }
    .m-list-empty { text-align: center; color: var(--muted); padding: 32px 16px; }
    .m-list-empty p { margin: 8px 0 14px; font-weight: 600; }
    .m-conv {
      display: flex; align-items: center; gap: 12px; padding: 8px; cursor: pointer; border-radius: 8px;
      width: 100%; border: none; background: none; text-align: start; color: var(--ink);
    }
    .m-conv:hover { background: var(--hover); }
    .m-conv.active { background: var(--blue-soft); }
    .m-conv-body { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .m-conv-name { font-size: 15px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .m-conv.unread .m-conv-name { font-weight: 700; }
    .m-preview { display: flex; gap: 4px; font-size: 13px; color: var(--muted); margin-top: 2px; }
    .m-preview-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .m-conv.unread .m-preview { color: var(--blue); font-weight: 700; }
    .m-time { flex-shrink: 0; }
    .m-conv-end { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex-shrink: 0; }
    .m-badge { width: 12px; height: 12px; border-radius: 50%; background: var(--blue); }
    .l-more { font-size: 15px; margin: 14px 8px 4px; color: var(--muted); }

    /* ---------- Téléphone ---------- */
    .l-bar { display: flex; align-items: center; gap: 4px; padding: calc(8px + env(safe-area-inset-top)) 12px 4px 6px; }
    :host-context([dir=rtl]) .l-bar { padding-left: 12px; padding-right: 6px; }
    .l-bar h1 { flex: 1; margin: 0; font-size: 28px; font-weight: 800; letter-spacing: -.8px; color: var(--ink); line-height: 1.1; padding-bottom: 3px; }
    .l-btn { width: 44px; height: 44px; border: none; background: none; color: var(--ink); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; cursor: pointer; }
    .l-home { position: relative; width: 34px; height: 34px; border-radius: 50%; background: #fff; display: flex; align-items: center; justify-content: center; margin-inline-start: 4px; }
    .l-home b { position: absolute; top: -7px; inset-inline-end: -8px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: var(--red); color: #fff; font-size: 12px; line-height: 20px; text-align: center; }
    .l-switch { margin-inline-start: auto; position: relative; width: 44px; height: 26px; border-radius: 13px; background: #8A8D91; flex-shrink: 0; }
    .l-switch::after { content: ''; position: absolute; top: 3px; inset-inline-start: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: inset-inline-start .15s; }
    .l-switch.on { background: var(--blue); }
    .l-switch.on::after { inset-inline-start: 21px; }
    .l-home img { width: 28px; height: 28px; }
    .l-actives { display: flex; gap: 6px; overflow-x: auto; padding: 8px 8px 12px; margin: 0 -8px; scrollbar-width: none; }
    .l-actives::-webkit-scrollbar { display: none; }
    .l-active { flex: 0 0 82px; min-width: 0; border: none; background: none; padding: 0; color: var(--ink); display: flex; flex-direction: column; align-items: center; gap: 6px; cursor: pointer; }
    .l-active small { max-width: 100%; font-size: 13px; line-height: 1.2; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .l-active-av { position: relative; display: flex; }
    .l-active:first-child small { color: var(--muted); }
    .l-plus { position: absolute; bottom: -2px; inset-inline-end: -4px; width: 26px; height: 26px; border-radius: 50%; background: var(--btn-gray); color: var(--ink); box-shadow: 0 0 0 3px var(--card); display: flex; align-items: center; justify-content: center; }
    .l-nav { display: flex; padding: 6px 8px calc(6px + env(safe-area-inset-bottom)); }
    .l-nav > * { flex: 1; border: none; background: none; padding: 0; color: var(--muted); display: flex; justify-content: center; cursor: pointer; }
    .l-nav span { position: relative; width: 78px; height: 46px; border-radius: 23px; display: flex; align-items: center; justify-content: center; }
    .l-nav .on span { background: var(--bg); color: var(--blue); }
    .l-nav b { position: absolute; top: 3px; inset-inline-start: calc(50% + 4px); min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: var(--red); color: #fff; font-size: 12px; line-height: 20px; text-align: center; }
    .l-nav b.dot { min-width: 11px; width: 11px; height: 11px; padding: 0; top: 7px; }
    @media (max-width: 768px) {
      .m-list-head { padding: 6px 12px 8px; }
      .m-search { height: 44px; border-radius: 22px; gap: 10px; padding-inline-start: 14px; }
      .m-search input { height: 44px; background: none; color: var(--ink); }
      .m-conv { padding: 9px 8px; border-radius: 12px; }
      .m-conv:hover { background: none; }
      .m-conv:active { background: var(--hover); }
      .m-conv-name { font-size: 17px; }
      .m-preview { font-size: 15px; }
      .m-conv.unread .m-preview { color: var(--ink); }
      .m-time { font-size: 13px; color: var(--muted); }
      .m-conv-end { align-self: flex-start; padding-top: 6px; min-height: 44px; }
    }
  `]
})
export class ConversationListComponent implements OnDestroy {
  @Input() activeId: string | null = null;
  @Output() open = new EventEmitter<string>();
  @ViewChild('search') searchEl?: ElementRef<HTMLInputElement>;

  private api = inject(ApiService);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  inbox = inject(InboxService);
  presence = inject(PresenceService);
  rt = inject(RealtimeService);
  view = inject(ViewportService);

  theme = inject(ChatThemeService);
  menuOpen = false;
  /** Une méthode sans retour : « menu = false » écrit dans le gabarit renvoie false, et Angular annule alors le clic (choix d'un fichier, lien…). */
  closeMenu(): void { this.menuOpen = false; }
  readonly tab = signal<'chats' | 'people'>('chats');
  readonly filter = signal('');
  private readonly following = signal<Contact[]>([]);
  /** Artisans trouvés sur YedPro (hors discussions existantes). */
  readonly found = signal<Person[]>([]);
  private query$ = new Subject<string>();
  private sub = this.query$.pipe(
    debounceTime(250), distinctUntilChanged(),
    switchMap(q => q.length < 2 ? of<UserLite[]>([]) : this.api.searchUsers(q).pipe(catchError(() => of<UserLite[]>([]))))
  ).subscribe(list => {
    const known = new Set([this.auth.userId, ...this.contacts().map(p => p.id)]);
    this.found.set(list.filter(u => u.isArtisan && !known.has(u.id)).map(u => ({ id: u.id, name: u.fullName, avatar: u.avatarUrl })));
  });

  readonly chats = computed(() => {
    const f = this.filter().trim().toLowerCase();
    const list = this.inbox.conversations();
    return f ? list.filter(c => c.otherUserName.toLowerCase().includes(f)) : list;
  });

  /** Interlocuteurs et artisans suivis. */
  private readonly contacts = computed<Person[]>(() => {
    const map = new Map<string, Person>();
    for (const c of this.inbox.conversations()) if (!c.isBlocked) map.set(c.otherUserId, { id: c.otherUserId, name: c.otherUserName, avatar: c.otherUserAvatarUrl });
    for (const c of this.following()) if (!map.has(c.userId)) map.set(c.userId, { id: c.userId, name: c.fullName, avatar: c.avatarUrl, sub: t(c.cityName ?? '') });
    return [...map.values()];
  });
  /** En ligne d'abord, puis actifs récemment. */
  readonly actives = computed(() => [...this.contacts()].sort((a, b) => this.rank(a.id) - this.rank(b.id)).slice(0, 20));
  readonly people = computed(() => {
    const f = this.filter().trim().toLowerCase();
    return this.contacts().filter(p => p.name.toLowerCase().includes(f))
      .sort((a, b) => this.rank(a.id) - this.rank(b.id) || a.name.localeCompare(b.name));
  });
  readonly nothing = computed(() => !this.found().length && !(this.view.mobile() && this.tab() === 'people' ? this.people() : this.chats()).length);

  constructor() {
    this.api.following().subscribe({
      next: l => { this.following.set(l); this.presence.track(l.map(c => c.userId)); },
      error: () => {}
    });
  }
  ngOnDestroy() { this.sub.unsubscribe(); }

  private rank(id: string) { return this.presence.isOnline(id) ? 0 : this.presence.recent(id) ? 1 : 2; }

  onFilter(v: string) {
    this.filter.set(v);
    if (v.trim().length < 2) this.found.set([]);
    this.query$.next(v.trim());
  }
  show(tab: 'chats' | 'people') { this.tab.set(tab); this.onFilter(''); }
  compose() { this.show('people'); this.searchEl?.nativeElement.focus(); }

  talkTo(p: Person) {
    const known = this.inbox.conversations().find(c => c.otherUserId === p.id);
    if (known) { this.open.emit(known.id); return; }
    this.api.startConversation(p.id).subscribe(c => { this.inbox.refresh(); this.open.emit(c.id); });
  }

  addStory(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) this.api.uploadStory(file).subscribe({ next: () => this.toast.show(t('Votre story est en ligne.')), error: () => {} });
  }

  /**
   * Aperçu du dernier message dans la liste. Les aperçus de pièces jointes générés par le serveur
   * (« 🎤 Message vocal »…) sont traduits ; le texte écrit par les utilisateurs ne l'est jamais.
   */
  preview(c: Conversation): string {
    return this.callText(c) ?? this.lastText(c.lastMessage);
  }

  callText(c: Conversation): string | null {
    // Appel : « Appel vocal · 0:07 », « Appel vidéo manqué » (texte du serveur, voir CallLog).
    const call = /^Appel (vocal|vidéo)( manqué)?( · [\d:]+)?$/.exec(c.lastMessage ?? '');
    if (!call) return null;
    const video = call[1] === 'vidéo';
    if (call[2] && !c.lastMessageMine) return video ? t('Appel vidéo manqué') : t('Appel vocal manqué');
    return (video ? t('Appel vidéo') : t('Appel vocal')) + (call[3] ?? '');
  }

  private lastText(last: string | null | undefined): string {
    if (!last) return t('Nouvelle conversation');
    switch (last) {
      case '🎤 Message vocal': return t('🎤 Message vocal');
      case '🎬 Vidéo': return t('🎬 Vidéo');
      case '📍 Position': return t('📍 Position');
      case '🔗 Publication partagée': return t('🔗 Publication partagée');
      case '📋 Demande de travaux': return t('📋 Demande de travaux');
      case '🏷️ Annonce': return t('🏷️ Annonce');
      case '📷 Photo': return t('📷 Photo');
      default: return last;
    }
  }
}
