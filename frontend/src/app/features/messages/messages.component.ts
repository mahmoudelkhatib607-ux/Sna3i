import { Component, ElementRef, HostListener, Injector, OnDestroy, OnInit, ViewChild, afterNextRender, inject } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { CallKind, CallService } from '../../core/services/call.service';
import { Conversation, Message, Quote } from '../../core/models/models';
import { ConversationListComponent } from './conversation-list.component';
import { MessageBubbleComponent } from './message-bubble.component';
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
  standalone: true,
  imports: [RouterLink, ConversationListComponent, MessageBubbleComponent, MessageComposerComponent, IconComponent, AvatarComponent,
    QuoteCardComponent, QuoteBuilderComponent, I18N],
  template: `
  <div class="messenger">
    <app-conversation-list class="m-list" [conversations]="conversations" [activeId]="activeId" (open)="open($event)" />

    <section class="m-thread">
      @if (!activeId) {
        <div class="m-empty">
          <div class="m-empty-icon"><app-icon name="chat" [size]="48" /></div>
          <h3>{{ 'Vos messages' | t }}</h3>
          <p class="muted">{{ 'Sélectionnez une discussion ou contactez un artisan depuis son profil.' | t }}</p>
        </div>
      } @else {
        <header class="m-thread-head">
          <app-avatar [name]="activeName" [src]="activeAvatar" [size]="40" [online]="!activeBlocked && presence.isOnline(activeOtherId)" />
          <div class="m-thread-id">
            <strong>{{ activeName }}</strong>
            <span class="small" [style.color]="typing ? 'var(--blue)' : 'var(--muted)'">{{ typing ? ('écrit…' | t) : (activeBlocked ? '' : presence.label(activeOtherId)) }}</span>
          </div>
          <div class="m-head-actions" (click)="$event.stopPropagation()">
            <button class="m-head-btn" (click)="startCall('audio')" [disabled]="calls.active() || activeBlocked" [attr.data-tip]="'Appel vocal' | t" [attr.aria-label]="'Lancer un appel vocal' | t">
              <app-icon name="phone" [size]="22" />
            </button>
            <button class="m-head-btn" (click)="startCall('video')" [disabled]="calls.active() || activeBlocked" [attr.data-tip]="'Appel vidéo' | t" [attr.aria-label]="'Lancer un appel vidéo' | t">
              <app-icon name="video" [size]="24" />
            </button>
            <button class="m-head-btn" (click)="threadMenu = !threadMenu" [attr.data-tip]="'Plus d’options' | t" [attr.aria-label]="'Plus d’options' | t">
              <app-icon name="more" [size]="22" />
            </button>
            @if (threadMenu) {
              <div class="menu-pop m-thread-menu">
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
            @if (item.kind === 'msg') {
              <app-message-bubble class="m-row" [class.mine]="item.msg!.senderId === myId" [message]="item.msg!" [myId]="myId"
                                  (openImage)="lightboxUrl = $event" (call)="startCall($event)" />
            } @else {
              <app-quote-card [quote]="item.quote!" [iAmArtisan]="isArtisan" (edit)="editQuote($event)" (stale)="loadQuotes()" />
            }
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
                                (sent)="onSent($event)" (refused)="refreshConversations()" (quote)="editQuote(null)" />
        }
      }
    </section>
  </div>

  @if (lightboxUrl) {
    <div class="m-lightbox" (click)="lightboxUrl=null">
      <button class="m-lb-close" (click)="lightboxUrl=null" [attr.aria-label]="'Fermer' | t">×</button>
      <img [src]="lightboxUrl" alt="" (click)="$event.stopPropagation()" />
    </div>
  }
  `,
  styles: [`
    .messenger {
      display: grid; grid-template-columns: 360px 1fr;
      height: calc(100vh - var(--topbar-h)); background: #fff;
    }
    .m-list { border-inline-end: 1px solid var(--line-soft); background: #fff; display: flex; flex-direction: column; min-height: 0; }
    .m-thread { display: flex; flex-direction: column; min-height: 0; background: #fff; }
    .m-thread-head {
      display: flex; align-items: center; gap: 10px; padding: 8px 16px; min-height: 60px;
      box-shadow: 0 1px 2px rgba(0,0,0,.1); z-index: 1;
    }
    .m-thread-id { display: flex; flex-direction: column; line-height: 1.25; flex: 1; min-width: 0; }
    .m-head-actions { display: flex; align-items: center; gap: 4px; }
    .m-head-btn {
      width: 40px; height: 40px; border-radius: 50%; border: none; background: none; cursor: pointer;
      color: var(--blue); display: inline-flex; align-items: center; justify-content: center;
    }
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
    .m-scroll { flex: 1; overflow-y: auto; padding: 16px; background: #fff; }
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
    .m-row { display: flex; }
    .m-row.mine { justify-content: flex-end; }
    .m-lightbox {
      position: fixed; inset: 0; z-index: 1200; background: rgba(0,0,0,.9);
      display: flex; align-items: center; justify-content: center; padding: 24px;
    }
    .m-lightbox img { max-width: 92vw; max-height: 92vh; object-fit: contain; border-radius: 8px; }
    .m-lb-close {
      position: absolute; top: 16px; inset-inline-end: 20px; background: rgba(255,255,255,.15); border: none;
      color: #fff; width: 44px; height: 44px; border-radius: 50%; font-size: 26px; cursor: pointer;
    }
    @media (max-width: 768px) {
      .messenger { grid-template-columns: minmax(0, 1fr); }
      .m-list { display: none; }
      .m-list:has(+ .m-thread .m-empty), .messenger:not(:has(.m-thread-head)) .m-list { display: flex; }
    }
  `]
})
export class MessagesComponent implements OnInit, OnDestroy {
  conversations: Conversation[] = [];
  messages: Message[] = [];
  quotes: Quote[] = [];
  activeId: string | null = null;
  activeName = '';
  activeAvatar: string | null = null;
  typing = false;
  lightboxUrl: string | null = null;
  composingQuote = false;
  /** Devis en cours de modification (null : nouveau devis). */
  editingQuote: Quote | null = null;
  threadMenu = false;
  activeOtherId = '';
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
  calls = inject(CallService);

  /** Appeler l'interlocuteur de la discussion ouverte. */
  startCall(kind: CallKind) {
    if (!this.activeId) return;
    this.calls.start({ conversationId: this.activeId, name: this.activeName, avatarUrl: this.activeAvatar }, kind);
  }

  /** Je suis l'artisan de la discussion ouverte (crée les devis, fait avancer les travaux). */
  get isArtisan() {
    const c = this.conversations.find(x => x.id === this.activeId);
    return c ? !!c.iAmArtisan : false;
  }

  get activeBlocked() { return !!this.conversations.find(c => c.id === this.activeId)?.isBlocked; }

  get timeline(): { kind: 'msg' | 'quote'; key: string; msg?: Message; quote?: Quote }[] {
    const items: { kind: 'msg' | 'quote'; key: string; msg?: Message; quote?: Quote; at: number }[] = [];
    for (const m of this.messages) items.push({ kind: 'msg', key: 'm'+m.id, msg: m, at: new Date(m.sentAt).getTime() });
    // Devis plus anciens que l'historique chargé : affichés quand on remonte jusqu'à eux.
    const oldest = this.hasMore && this.messages.length ? new Date(this.messages[0].sentAt).getTime() : -Infinity;
    for (const q of this.quotes) {
      // Un devis modifié se place à la date de sa dernière version.
      const at = new Date(q.revisedAt ?? q.createdAt).getTime();
      if (at >= oldest) items.push({ kind: 'quote', key: 'q'+q.id, quote: q, at });
    }
    return items.sort((a, b) => a.at - b.at);
  }

  ngOnInit() {
    this.myId = this.auth.userId || '';
    this.api.conversations().subscribe(c => {
      this.setConversations(c);
      const id = this.route.snapshot.paramMap.get('id');
      if (id) this.open(id);
    });
    this.sub = new Subscription();

    // Message temps réel — dédupliqué : l'expéditeur reçoit aussi sa propre diffusion.
    this.sub.add(this.rt.message$.subscribe(m => {
      this.addMessage(m);
      this.refreshConversations();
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
    if (this.activeId && this.activeId !== id) {
      this.rt.leaveConversation(this.activeId)?.catch(() => {});
    }
    this.activeId = id;
    this.rt.joinConversation(id)?.catch(() => {});
    this.composingQuote = false;
    const conv = this.conversations.find(c => c.id === id);
    this.activeName = conv?.otherUserName || '';
    this.activeAvatar = conv?.otherUserAvatarUrl || null;
    this.activeOtherId = conv?.otherUserId || '';
    this.threadMenu = false;
    this.messages = [];
    this.hasMore = false;
    this.loadingThread = true;
    this.api.messages(id, undefined, PAGE).subscribe({
      next: m => {
        if (this.activeId !== id) return;
        this.messages = m;
        this.hasMore = m.length === PAGE;
        this.loadingThread = false;
        this.scrollToBottom();
      },
      error: () => this.loadingThread = false
    });
    this.quotes = [];
    this.loadQuotes();
    this.router.navigate(['/messages', id], { replaceUrl: true });
  }

  refreshConversations() { this.api.conversations().subscribe(c => this.setConversations(c)); }

  private setConversations(c: Conversation[]) {
    this.conversations = c;
    this.presence.track(c.map(x => x.otherUserId));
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
  private scrollToBottom() {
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
      onDone: () => this.refreshConversations()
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
    this.refreshConversations();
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
