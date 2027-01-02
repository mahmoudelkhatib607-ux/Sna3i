import { Component, ElementRef, HostListener, Injector, OnDestroy, OnInit, ViewChild, afterNextRender, inject, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { CallKind, CallService } from '../../core/services/call.service';
import { Conversation, Message, Quote } from '../../core/models/models';
import { InboxService } from '../../core/services/inbox.service';
import { ViewportService } from '../../core/services/viewport.service';
import { ChatThemeService } from '../../core/services/chat-theme.service';
import { TimelineItem, buildTimeline } from './timeline';
import { ConversationListComponent } from './conversation-list.component';
import { MessageBubbleComponent } from './message-bubble.component';
import { PendingMediaComponent } from './pending-media.component';
import { attachmentKind } from './attachments';
import { MediaOutboxService } from '../../core/services/media-outbox.service';
import { MediaViewerComponent } from '../../shared/media-viewer.component';
import { MessageComposerComponent } from './message-composer.component';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { PresenceService } from '../../core/services/presence.service';
import { DialogService } from '../../shared/dialogs.component';
import { RouterLink } from '@angular/router';
import { QuoteCardComponent } from './quote-card.component';
import { QuoteBuilderComponent } from './quote-builder.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Taille d'une page d'historique. */
const PAGE = 50;

@Component({
  selector: 'app-messages',
  imports: [RouterLink, PendingMediaComponent, MediaViewerComponent, ConversationListComponent, MessageBubbleComponent, MessageComposerComponent, IconComponent, AvatarComponent,
    QuoteCardComponent, QuoteBuilderComponent, I18N],
  template: `
  <div class="messenger" [class.phone]="view.mobile()" [class.dark]="view.mobile() && theme.dark()" [class.reading]="activeId">
    <app-conversation-list class="m-list" [activeId]="activeId" (open)="open($event)" />

    <section class="m-thread">
      @if (!activeId) {
        <div class="m-empty">
          <div class="m-empty-icon"><app-icon name="chat" [size]="48" /></div>
          <h3>{{ 'Vos messages' | t }}</h3>
          <p class="muted">{{ 'Sélectionnez une discussion ou contactez un artisan depuis son profil.' | t }}</p>
        </div>
      } @else {
        <header class="m-thread-head">
          @if (view.mobile()) {
            <button class="m-head-btn m-back" (click)="backToList()" [attr.aria-label]="'Retour' | t"><app-icon name="arrowLeft" [size]="26" class="rtl-flip" /></button>
          }
          <app-avatar [name]="activeName" [src]="activeAvatar" [size]="40" [online]="!activeBlocked && presence.isOnline(activeOtherId)" />
          <div class="m-thread-id">
            @if (otherIsArtisan && activeOtherId) { <a [routerLink]="['/artisans', activeOtherId]"><strong>{{ activeName }}</strong></a> } @else { <strong>{{ activeName }}</strong> }
            <span class="small" [style.color]="typing ? 'var(--accent, var(--blue))' : 'var(--muted)'">{{ typing ? ('écrit…' | t) : (activeBlocked ? '' : presence.label(activeOtherId)) }}</span>
          </div>
          <div class="m-head-actions" (click)="$event.stopPropagation()">
            <button class="m-head-btn" (click)="startCall('audio')" [disabled]="calls.active() || activeBlocked" [attr.data-tip]="'Appel vocal' | t" [attr.aria-label]="'Lancer un appel vocal' | t">
              <app-icon name="phone" [size]="22" />
            </button>
            <button class="m-head-btn" (click)="startCall('video')" [disabled]="calls.active() || activeBlocked" [attr.data-tip]="'Appel vidéo' | t" [attr.aria-label]="'Lancer un appel vidéo' | t">
              <app-icon name="video" [size]="24" />
            </button>
            <button class="m-head-btn" (click)="threadMenu = !threadMenu" [attr.data-tip]="'Plus d’options' | t" [attr.aria-label]="'Plus d’options' | t">
              <app-icon [name]="view.mobile() ? 'info' : 'more'" [size]="view.mobile() ? 26 : 22" />
            </button>
            @if (threadMenu) {
              <div class="menu-pop m-thread-menu">
                @if (otherIsArtisan) { <a class="menu-item" [routerLink]="['/artisans', activeOtherId]"><app-icon name="person" [size]="20" /> {{ 'Voir le profil de {name}' | t: { name: activeName } }}</a> }
                <button class="menu-item" (click)="reportUser()"><app-icon name="flag" [size]="20" /> {{ 'Signaler {name}' | t: { name: activeName } }}</button>
                @if (!activeBlocked) {
                  <button class="menu-item" (click)="blockUser()"><app-icon name="block" [size]="20" /> {{ 'Bloquer {name}' | t: { name: activeName } }}</button>
                } @else {
                  <a class="menu-item" routerLink="/parametres/blocages"><app-icon name="block" [size]="20" /> {{ 'Personnes bloquées' | t }}</a>
                }
              </div>
            }
          </div>
        </header>

        <div class="m-scroll" #scroll (scroll)="onScroll()">
         <div class="m-inner" #inner>
          @if (loadingOlder) {
            <div class="m-older"><span class="m-spinner"></span></div>
          } @else if (!hasMore && !loadingThread) {
            <div class="m-start">
              <app-avatar [name]="activeName" [src]="activeAvatar" [size]="64" />
              <strong>{{ activeName }}</strong>
              <span class="muted small">{{ 'Début de votre conversation sur YedPro' | t }}</span>
            </div>
          }
          @for (item of timeline; track item.key) {
            @if (item.kind === 'time') {
              <div class="m-date">{{ item.label }}</div>
            } @else if (item.kind === 'msg') {
              @let mine = item.msg!.senderId === myId;
              <div class="m-line" [class.mine]="mine" [class.last]="item.last">
                @if (!mine) {
                  <span class="m-line-av">@if (item.last) { <app-avatar [name]="activeName" [src]="activeAvatar" [size]="28" /> }</span>
                }
                <app-message-bubble class="m-row" [class.mine]="mine" [class.first]="item.first" [class.last]="item.last" [message]="item.msg!" [myId]="myId"
                                    (openImage)="openMedia($event)" (call)="startCall($event)" />
              </div>
              @if (item.msg!.id === lastReadId) {
                <div class="m-receipt"><app-avatar [name]="activeName" [src]="activeAvatar" [size]="16" [attr.title]="'Vu' | t" /></div>
              } @else if (item.msg!.id === lastSentId) {
                <div class="m-receipt">{{ 'Envoyé' | t }}</div>
              }
            } @else {
              <app-quote-card [quote]="item.quote!" [iAmArtisan]="isArtisan" (edit)="editQuote($event)" (stale)="loadQuotes()" />
            }
          }
          <app-pending-media [conversationId]="activeId!" />
          @if (typing) {
            <div class="m-line last"><span class="m-line-av"><app-avatar [name]="activeName" [src]="activeAvatar" [size]="28" /></span>
              <span class="m-dots" [attr.aria-label]="'écrit…' | t"><i></i><i></i><i></i></span></div>
          }
         </div>
        </div>

        @if (isArtisan && composingQuote && activeId && !activeBlocked) {
          <app-quote-builder [conversationId]="activeId" [editing]="editingQuote" (saved)="quoteSaved($event)" (cancel)="composingQuote = false" />
        }

        @if (activeBlocked) {
          <footer class="m-blocked">
            <strong>{{ 'Vous ne pouvez pas répondre à cette conversation.' | t }}</strong>
            <span class="muted small">{{ 'L’un de vous a bloqué l’autre. Les messages et les appels sont désactivés.' | t }}</span>
            <a routerLink="/parametres/blocages" class="small">{{ 'Gérer les personnes bloquées' | t }}</a>
          </footer>
        } @else {
          <app-message-composer [conversationId]="activeId" [canQuote]="isArtisan && !composingQuote"
                                (sent)="onSent($event)" (picked)="scrollToBottom()" (refused)="inbox.refresh()" (quote)="editQuote(null)" />
        }
      }
    </section>
  </div>

  @if (lightboxUrl) {
    <app-media-viewer [media]="lightboxMedia" [index]="lightboxMedia.indexOf(lightboxUrl)" (closed)="lightboxUrl = null" />
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .messenger {
      display: grid; grid-template-columns: 360px 1fr;
      height: calc(100vh - var(--topbar-h)); background: var(--card); color: var(--ink);
    }
    .m-list { border-inline-end: 1px solid var(--line-soft); background: var(--card); display: flex; flex-direction: column; min-height: 0; }
    .m-thread { display: flex; flex-direction: column; min-height: 0; min-width: 0; background: var(--card); }
    .m-thread-head {
      display: flex; align-items: center; gap: 10px; padding: 8px 16px; min-height: 60px;
      box-shadow: 0 1px 2px rgba(0,0,0,.1); z-index: 1;
    }
    .m-thread-id { display: flex; flex-direction: column; line-height: 1.25; flex: 1; min-width: 0; }
    .m-head-actions { display: flex; align-items: center; gap: 4px; }
    .m-head-btn {
      width: 40px; height: 40px; border-radius: 50%; border: none; background: none; cursor: pointer;
      color: var(--accent, var(--blue)); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0;
    }
    .m-thread-id a { color: inherit; }
    .m-thread-id strong { display: block; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .m-head-btn:hover:not(:disabled) { background: var(--hover); }
    .m-head-btn:disabled { color: #BCC0C4; cursor: default; }
    .m-thread-id strong { font-size: 15px; }
    .m-empty {
      flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px; text-align: center;
    }
    .m-empty h3 { margin: 12px 0 4px; font-size: 20px; }
    .m-empty-icon {
      width: 96px; height: 96px; border-radius: 50%; background: var(--btn-gray); color: var(--muted);
      display: flex; align-items: center; justify-content: center;
    }
    .m-scroll { flex: 1; overflow-y: auto; padding: 16px; background: var(--card); overscroll-behavior: contain; }
    .m-inner { display: flex; flex-direction: column; gap: 2px; }
    .m-older { display: flex; justify-content: center; padding: 8px 0 12px; }
    .m-spinner { width: 22px; height: 22px; border-radius: 50%; border: 3px solid var(--line-soft); border-top-color: var(--blue); animation: m-spin .8s linear infinite; }
    @keyframes m-spin { to { transform: rotate(360deg); } }
    .m-start { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 16px 0 24px; text-align: center; }
    .m-start strong { font-size: 17px; margin-top: 6px; }
    .m-blocked { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 14px 16px; border-top: 1px solid var(--line-soft); text-align: center; }
    .m-head-actions { position: relative; }
    .m-thread-menu { inset-inline-end: 0; top: 44px; min-width: 260px; z-index: 30; }
    .m-thread-menu .menu-item app-icon { color: var(--ink); }
    .m-date { text-align: center; font-size: 12px; font-weight: 500; color: var(--muted); padding: 18px 0 10px; }
    .m-date::first-letter { text-transform: uppercase; }
    .m-line { display: flex; align-items: flex-end; gap: 8px; }
    .m-line.last { margin-bottom: 8px; }
    .m-line-av { width: 28px; flex-shrink: 0; display: flex; }
    .m-row { display: flex; flex: 1; min-width: 0; }
    .m-row.mine { justify-content: flex-end; }
    .m-receipt { display: flex; justify-content: flex-end; font-size: 12px; color: var(--muted); margin: -4px 2px 6px; }
    .m-dots { display: inline-flex; gap: 4px; background: var(--bubble, #E4E6EB); border-radius: 18px; padding: 13px 14px; }
    .m-dots i { width: 7px; height: 7px; border-radius: 50%; background: var(--muted); animation: m-dot 1.2s infinite; }
    .m-dots i:nth-child(2) { animation-delay: .2s; }
    .m-dots i:nth-child(3) { animation-delay: .4s; }
    @keyframes m-dot { 0%, 60%, 100% { opacity: .35; transform: none; } 30% { opacity: 1; transform: translateY(-3px); } }
    /* ---------- Téléphone : plein écran, la liste ou la discussion ---------- */
    .phone { position: fixed; inset-inline: 0; top: var(--vvt, 0); height: var(--vvh, 100dvh); z-index: 90; grid-template-columns: minmax(0, 1fr); grid-template-rows: minmax(0, 1fr); }
    .phone .m-list { border: none; }
    .phone.reading .m-list, .phone:not(.reading) .m-thread { display: none; }
    .phone .m-thread-head { gap: 8px; padding: calc(6px + env(safe-area-inset-top)) 4px 6px; box-shadow: 0 1px 0 var(--line-soft); }
    .phone .m-thread-id strong { font-size: 17px; }
    .phone .m-head-btn { width: 42px; height: 42px; }
    .phone .m-head-actions { gap: 0; }
    .phone .m-scroll { padding: 8px 10px; }
    .phone .m-lb-close { top: calc(16px + env(safe-area-inset-top)); }
  `]
})
export class MessagesComponent implements OnInit, OnDestroy {
  view = inject(ViewportService);
  theme = inject(ChatThemeService);
  inbox = inject(InboxService);
  get conversations(): Conversation[] { return this.inbox.conversations(); }
  messages: Message[] = [];
  quotes: Quote[] = [];
  activeId: string | null = null;
  private get active() { return this.conversations.find(c => c.id === this.activeId); }
  get activeName() { return this.active?.otherUserName ?? ''; }
  get activeAvatar() { return this.active?.otherUserAvatarUrl ?? null; }
  get activeOtherId() { return this.active?.otherUserId ?? ''; }
  typing = false;
  lightboxUrl: string | null = null;
  /** Photos et vidéos de la discussion, pour passer de l'une à l'autre en plein écran. */
  lightboxMedia: string[] = [];
  composingQuote = false;
  /** Devis en cours de modification (null : nouveau devis). */
  editingQuote: Quote | null = null;
  threadMenu = false;
  hasMore = false;
  loadingOlder = false;
  loadingThread = false;
  @ViewChild('scroll') scrollEl?: ElementRef<HTMLElement>;
  /** Contenu de la discussion : observé pour rester collé en bas quand une image ou un aperçu se charge. */
  @ViewChild('inner') set innerEl(ref: ElementRef<HTMLElement> | undefined) {
    this.resizeObs?.disconnect();
    if (!ref) return;
    this.resizeObs = new ResizeObserver(() => {
      const el = this.scrollEl?.nativeElement;
      if (el && this.stick) el.scrollTop = el.scrollHeight;
    });
    this.resizeObs.observe(ref.nativeElement);
  }
  private resizeObs?: ResizeObserver;
  /** Vrai tant que l'utilisateur est en bas de la discussion. */
  private stick = true;
  presence = inject(PresenceService);
  private outbox = inject(MediaOutboxService);
  private dialogs = inject(DialogService);
  private injector = inject(Injector);

  myId = '';
  private sub?: Subscription;
  private typingTimer?: any;

  private api = inject(ApiService);
  private auth = inject(AuthService);
  private rt = inject(RealtimeService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private location = inject(Location);
  calls = inject(CallService);

  /** Appeler l'interlocuteur de la discussion ouverte. */
  startCall(kind: CallKind) {
    if (!this.activeId) return;
    this.calls.start({ conversationId: this.activeId, name: this.activeName, avatarUrl: this.activeAvatar }, kind);
  }

  /** Je suis l'artisan de la discussion ouverte (crée les devis, fait avancer les travaux). */
  get isArtisan() { return !!this.active?.iAmArtisan; }

  /** Un acheteur ou un vendeur de la marketplace peut être un simple client, sans page publique. */
  get otherIsArtisan() { return !!this.active?.otherIsArtisan; }
  get activeBlocked() { return !!this.active?.isBlocked; }

  private built?: { messages: Message[]; quotes: Quote[]; more: boolean; items: TimelineItem[] };
  /** Recalculé seulement quand les messages ou les devis changent. */
  get timeline(): TimelineItem[] {
    const b = this.built;
    if (b && b.messages === this.messages && b.quotes === this.quotes && b.more === this.hasMore) return b.items;
    const from = this.hasMore && this.messages.length ? Date.parse(this.messages[0].sentAt) : -Infinity;
    const items = buildTimeline(this.messages, this.quotes, from);
    this.built = { messages: this.messages, quotes: this.quotes, more: this.hasMore, items };
    return items;
  }

  /** Mon dernier message lu : petite photo de l'autre dessous. */
  get lastReadId() {
    for (let i = this.messages.length - 1; i >= 0; i--) {
      const m = this.messages[i];
      if (m.senderId === this.myId && m.readAt) return m.id;
    }
    return null;
  }
  /** « Envoyé » sous mon message s'il est le dernier et pas encore lu. */
  get lastSentId() {
    const m = this.messages[this.messages.length - 1];
    return m && m.senderId === this.myId && !m.readAt ? m.id : null;
  }

  ngOnInit() {
    this.myId = this.auth.userId || '';
    this.sub = new Subscription();
    this.sub.add(this.outbox.sent$.subscribe(m => this.onSent(m)));
    this.sub.add(this.outbox.refused$.subscribe(() => this.inbox.refresh()));
    // L'adresse décide de la discussion ouverte : le bouton « retour » du téléphone ramène à la liste.
    this.sub.add(this.route.paramMap.subscribe(p => this.load(p.get('id'))));
    this.inbox.refresh();

    // Message temps réel — dédupliqué : l'expéditeur reçoit aussi sa propre diffusion.
    this.sub.add(this.rt.message$.subscribe(m => {
      this.addMessage(m);
      if (m.conversationId === this.activeId && m.senderId !== this.myId) { this.typing = false; this.markRead(); }
    }));
    this.sub.add(this.rt.messagesRead$.subscribe(({ conversationId, readerId, readAt }) => {
      if (conversationId !== this.activeId || readerId === this.myId) return;
      this.messages = this.messages.map(m => m.senderId === this.myId && !m.readAt ? { ...m, readAt } : m);
    }));

    // Nouveau devis temps réel — dédupliqué.
    this.sub.add(this.rt.quote$.subscribe(q => this.addQuote(q)));

    // Changement de statut d'un devis (accepté, refusé, annulé, travaux).
    this.sub.add(this.rt.quoteUpdated$.subscribe(({ quoteId, status }) => {
      this.quotes = this.quotes.map(q => q.id === quoteId ? { ...q, status } : q);
    }));

    this.sub.add(this.rt.typing$.subscribe(t => {
      if (t.conversationId === this.activeId && t.userId !== this.myId) {
        this.typing = true;
        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => this.typing = false, 2000);
      }
    }));
  }
  ngOnDestroy() {
    this.resizeObs?.disconnect();
    this.sub?.unsubscribe();
    if (this.activeId) this.rt.leaveConversation(this.activeId)?.catch(() => {});
  }

  open(id: string) {
    // Téléphone : « retour » ramène à la liste. Ordinateur : la liste reste visible, inutile d'empiler les discussions.
    this.router.navigate(['/messages', id], { replaceUrl: !this.view.mobile() || !!this.activeId });
  }

  backToList() {
    // Venu de la liste : on revient dessus ; venu d'un profil ou d'une notification : on ouvre la liste.
    if (this.fromList) this.location.back();
    else this.router.navigate(['/messages'], { replaceUrl: true });
  }
  private fromList = false;

  private load(id: string | null) {
    if (this.activeId && this.activeId !== id) this.rt.leaveConversation(this.activeId)?.catch(() => {});
    this.fromList = !!id && !this.activeId && this.started;
    this.started = true;
    this.activeId = id;
    this.typing = false;
    this.composingQuote = false;
    this.threadMenu = false;
    this.lightboxUrl = null;
    this.messages = [];
    this.quotes = [];
    this.hasMore = false;
    if (!id) return;
    this.rt.joinConversation(id)?.catch(() => {});
    this.loadingThread = true;
    this.api.messages(id, undefined, PAGE).subscribe({
      next: m => {
        if (this.activeId !== id) return;
        this.messages = m;
        this.hasMore = m.length === PAGE;
        this.loadingThread = false;
        this.inbox.markSeen(id);
        this.scrollToBottom();
      },
      error: e => {
        if (this.activeId !== id) return;
        this.loadingThread = false;
        // Discussion supprimée ou lien qui n'est pas à moi : retour à la liste.
        if (e?.status === 403 || e?.status === 404) this.router.navigate(['/messages'], { replaceUrl: true });
      }
    });
    this.loadQuotes();
  }
  private started = false;

  /** Message reçu sous les yeux : lu. Page en arrière-plan : il le sera au retour. */
  @HostListener('document:visibilitychange')
  markRead() {
    const id = this.activeId;
    if (!id || document.hidden || !this.messages.some(m => m.senderId !== this.myId && !m.readAt)) return;
    this.api.markConversationRead(id).subscribe({
      next: () => {
        this.inbox.markSeen(id);
        const now = new Date().toISOString();
        this.messages = this.messages.map(m => m.senderId !== this.myId && !m.readAt ? { ...m, readAt: now } : m);
      },
      error: () => {}
    });
  }

  /** Remonter en haut de la discussion charge les messages plus anciens. */
  onScroll() {
    this.stick = this.nearBottom();
    const el = this.scrollEl?.nativeElement;
    if (!el || !this.hasMore || this.loadingOlder || !this.activeId || el.scrollTop > 120) return;
    const id = this.activeId;
    const first = this.messages[0];
    if (!first) return;
    this.loadingOlder = true;
    this.stick = false;
    const prevHeight = el.scrollHeight;
    const prevTop = el.scrollTop;
    this.api.messages(id, first.id, PAGE).subscribe({
      next: older => {
        if (this.activeId !== id) return;
        this.messages = [...older.filter(o => !this.messages.some(x => x.id === o.id)), ...this.messages];
        this.hasMore = older.length === PAGE;
        this.loadingOlder = false;
        // Garde le message lu à la même place à l'écran (après le rendu des messages ajoutés).
        afterNextRender(() => { el.scrollTop = el.scrollHeight - prevHeight + prevTop; }, { injector: this.injector });
      },
      error: () => this.loadingOlder = false
    });
  }

  private nearBottom() {
    const el = this.scrollEl?.nativeElement;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 160;
  }

  /** Défile tout en bas une fois les messages affichés (le rendu est différé par eventCoalescing). */
  scrollToBottom() {
    this.stick = true;
    afterNextRender(() => { const el = this.scrollEl?.nativeElement; if (el) el.scrollTop = el.scrollHeight; }, { injector: this.injector });
  }

  @HostListener('document:click')
  closeThreadMenu() { this.threadMenu = false; }

  reportUser() {
    this.threadMenu = false;
    if (this.activeOtherId) this.dialogs.openReport({ type: 1, id: this.activeOtherId, user: { id: this.activeOtherId, name: this.activeName } });
  }

  blockUser() {
    this.threadMenu = false;
    if (!this.activeOtherId) return;
    this.dialogs.confirmBlock({
      id: this.activeOtherId, name: this.activeName,
      onDone: () => this.inbox.refresh()
    });
  }

  /** Ajoute un message à la conversation active en évitant les doublons (par id). */
  private addMessage(m: Message) {
    if (m.conversationId === this.activeId && !this.messages.some(x => x.id === m.id)) {
      const stick = m.senderId === this.myId || this.nearBottom();
      this.messages = [...this.messages, m];
      if (stick) this.scrollToBottom();
    }
  }

  /** Message envoyé depuis la zone de saisie. */
  onSent(m: Message) {
    this.addMessage(m);
    this.inbox.refreshSoon();
  }

  openMedia(url: string) {
    this.lightboxMedia = this.messages.filter(m => m.attachmentUrl && ['image', 'video'].includes(attachmentKind(m))).map(m => m.attachmentUrl!);
    this.lightboxUrl = url;
  }

  loadQuotes() {
    const id = this.activeId;
    if (id) this.api.quotes(id).subscribe(q => { if (this.activeId === id) this.quotes = q; });
  }

  /** Ouvre le formulaire de devis : modification, ou nouveau devis. */
  editQuote(q: Quote | null) {
    this.editingQuote = q;
    this.composingQuote = true;
  }

  quoteSaved(q: Quote) {
    this.addQuote(q);
    this.composingQuote = false;
    this.scrollToBottom();
  }

  /** Ajoute un devis à la conversation active, ou remplace la version précédente (jamais par une plus ancienne). */
  private addQuote(q: Quote) {
    if (q.conversationId !== this.activeId) return;
    const known = this.quotes.find(x => x.id === q.id);
    if (!known) this.quotes = [...this.quotes, q];
    else if (q.version > known.version) this.quotes = this.quotes.map(x => x.id === q.id ? q : x);
  }
}
