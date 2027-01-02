import { Component, EventEmitter, HostListener, Input, OnDestroy, Output, inject, ChangeDetectionStrategy } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { ApiService, ReactResult } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Post, ReactionType } from '../../core/models/models';
import { PostMediaComponent } from './post-media.component';
import { PostCommentsComponent } from './post-comments.component';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { RichTextComponent } from '../../shared/rich-text.component';
import { REACTIONS, ReactionIconComponent, reactionMeta } from '../../shared/reactions';
import { DialogService, postLink } from '../../shared/dialogs.component';
import { ToastService } from '../../shared/toast.service';
import { ViewportService } from '../../core/services/viewport.service';
import { BackCloseDirective } from '../../core/navigation/back-close.directive';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t, tn } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';
import { shortNameOf } from '../../shared/names';

export const POST_BACKGROUNDS: Record<string, string> = {
  bg1: 'linear-gradient(135deg,#1877F2,#0a4fb5)',
  bg2: 'linear-gradient(135deg,#C07C2C,#8a5418)',
  bg3: 'linear-gradient(135deg,#136B7A,#0b3f49)',
  bg4: 'linear-gradient(135deg,#e74c3c,#c0392b)',
  bg5: 'linear-gradient(135deg,#2ecc71,#17a35a)',
  bg6: 'linear-gradient(135deg,#6a11cb,#2575fc)',
};

/**
 * Publication complète : réactions, commentaires (fenêtre ou en ligne), partage,
 * enregistrement, masquage, signalement et blocage. Styles de base dans styles.css.
 */
@Component({
  selector: 'app-post-card',
  imports: [RouterLink, DatePipe, BackCloseDirective, PostMediaComponent, PostCommentsComponent, IconComponent, AvatarComponent,
    RichTextComponent, ReactionIconComponent, I18N],
  template: `
  <article class="post">
    <header class="post-header">
      <a [routerLink]="['/artisans', post.authorId]">
        <app-avatar [name]="post.authorName" [src]="post.authorAvatarUrl" [size]="40" />
      </a>
      <div class="post-meta">
        <div class="pk-author-line">
          <a [routerLink]="['/artisans', post.authorId]" class="post-author">
            {{ post.authorName }}
            @if (post.authorVerified) { <span class="verified-badge"><app-icon name="check" [size]="10" /></span> }
          </a>
          @if (post.sharedPost) { <span class="pk-shared-note">{{ 'a partagé une publication.' | t }}</span> }
        </div>
        <div class="post-sub">
          <a class="pk-time" [routerLink]="['/publications', post.id]" [title]="post.createdAt | date:'EEEE d MMMM y, HH:mm'">{{ post.createdAt | date: ("d MMMM 'à' HH:mm" | t) }}</a> ·
          @if (!post.sharedPost) { <span>{{ post.trade | t }}</span> · <span>{{ post.city | t }}</span> · }
          <app-icon name="globe" [size]="12" />
        </div>
      </div>
      <div class="pk-tools" (click)="$event.stopPropagation()">
        <button class="icon-btn icon-btn-plain" [class.on]="menuOpen" (click)="menuOpen = !menuOpen" [attr.aria-label]="'Plus d’options' | t" [attr.aria-expanded]="menuOpen">
          <app-icon name="more" [size]="22" />
        </button>
        @if (hideable && !mine) {
          <button class="icon-btn icon-btn-plain" (click)="hide()" [attr.aria-label]="'Masquer la publication' | t">
            <app-icon name="close" [size]="22" />
          </button>
        }
        @if (menuOpen) {
          <div class="menu-pop pk-menu" role="menu">
            @if (auth.isLoggedIn()) {
              <button class="menu-item" (click)="toggleSave()">
                <app-icon [name]="post.savedByMe ? 'bookmarkOff' : 'bookmarkOutline'" [size]="20" />
                <span>{{ (post.savedByMe ? 'Retirer des enregistrements' : 'Enregistrer la publication') | t }}<small>{{ (post.savedByMe ? 'Retirer de vos éléments enregistrés.' : 'Ajouter à vos éléments enregistrés.') | t }}</small></span>
              </button>
            }
            <button class="menu-item" (click)="copyLink()"><app-icon name="link" [size]="20" /> {{ 'Copier le lien' | t }}</button>
            @if (!mine) {
              <hr class="divider" />
              <a class="menu-item" [routerLink]="['/artisans', post.authorId]"><app-icon name="person" [size]="20" /> {{ 'Voir le profil de {name}' | t: { name: firstName(post.authorName) } }}</a>
              @if (auth.isLoggedIn()) {
                @if (hideable) {
                  <button class="menu-item" (click)="hide()">
                    <app-icon name="eyeOff" [size]="20" />
                    <span>{{ 'Masquer la publication' | t }}<small>{{ 'Voir moins de publications similaires.' | t }}</small></span>
                  </button>
                }
                <button class="menu-item" (click)="report()">
                  <app-icon name="flag" [size]="20" />
                  <span>{{ 'Signaler la publication' | t }}<small>{{ 'Nous ne dirons pas à {name} qui l’a signalée.' | t: { name: firstName(post.authorName) } }}</small></span>
                </button>
                <button class="menu-item" (click)="block()">
                  <app-icon name="block" [size]="20" />
                  <span>{{ 'Bloquer {name}' | t: { name: post.authorName } }}<small>{{ 'Vous ne pourrez plus vous voir ni vous contacter.' | t }}</small></span>
                </button>
              }
            } @else {
              <hr class="divider" />
              <button class="menu-item" (click)="remove()"><app-icon name="trash" [size]="20" /> {{ 'Supprimer la publication' | t }}</button>
            }
          </div>
        }
      </div>
    </header>

    <!-- Contenu -->
    @if (post.background && !post.photos.length && !post.sharedPost) {
      <div class="post-bg" dir="auto" [style.background]="bgCss(post.background)"><app-rich-text [text]="post.description" /></div>
    } @else {
      @if (post.description) {
        <div class="post-body" dir="auto" [class.pk-clip]="clipped"><app-rich-text [text]="post.description" /></div>
        @if (clipped) { <button class="pk-more" (click)="expanded = true">{{ 'Voir plus' | t }}</button> }
      }
      @if (post.sharedPost; as sp) {
        <div class="pk-shared">
          @if (sp.background && !sp.photos.length) {
            <div class="post-bg pk-shared-bg" dir="auto" [style.background]="bgCss(sp.background)"><app-rich-text [text]="sp.description" /></div>
          } @else {
            <app-post-media [media]="sp.photos"></app-post-media>
          }
          <div class="pk-shared-head">
            <a [routerLink]="['/artisans', sp.authorId]"><app-avatar [name]="sp.authorName" [src]="sp.authorAvatarUrl" [size]="32" /></a>
            <div>
              <a [routerLink]="['/artisans', sp.authorId]" class="post-author">
                {{ sp.authorName }}
                @if (sp.authorVerified) { <span class="verified-badge"><app-icon name="check" [size]="10" /></span> }
              </a>
              <div class="post-sub">
                <a class="pk-time" [routerLink]="['/publications', sp.id]">{{ sp.createdAt | date:'d MMMM y' }}</a> · {{ sp.trade | t }} · {{ sp.city | t }}
              </div>
            </div>
          </div>
          @if (sp.description && !(sp.background && !sp.photos.length)) {
            <p class="post-body pk-shared-text" dir="auto"><app-rich-text [text]="sp.description" /></p>
          }
        </div>
      } @else {
        <app-post-media [media]="post.photos"></app-post-media>
      }
    }

    <!-- Compteurs -->
    @if (!view.mobile() && (post.likesCount || post.commentsCount || post.sharesCount)) {
      <div class="post-stats">
        <span class="like-count">
          @if (post.likesCount) {
            <span class="pk-top">
              @for (t of topReactions; track t) { <app-reaction-icon [type]="t" [size]="18" /> }
            </span>
            <span [title]="reactionSummary">{{ post.likesCount }}</span>
          }
        </span>
        <span class="pk-counts">
          @if (post.commentsCount) {
            <span class="clickable" (click)="openComments()">{{ post.commentsCount | tn: '{n} commentaire' : '{n} commentaires' }}</span>
          }
          @if (post.sharesCount) { <span>{{ post.sharesCount | tn: '{n} partage' : '{n} partages' }}</span> }
        </span>
      </div>
    }

    <!-- Actions -->
    <div class="post-actions" [class.no-stats]="!post.likesCount && !post.commentsCount && !post.sharesCount">
      <div class="pk-react" (mouseenter)="pickerSoon()" (mouseleave)="pickerHideSoon()">
        @if (pickerOpen) {
          <div class="pk-picker" role="toolbar" [attr.aria-label]="'Réactions' | t" (mouseenter)="pickerSoon(0)">
            @for (r of reactions; track r.type) {
              <button class="pk-rx" (click)="react(r.type)" [attr.aria-label]="r.label" [attr.data-label]="r.label">
                <app-reaction-icon [type]="r.type" [size]="38" />
              </button>
            }
          </div>
        }
        <button class="action-btn" [style.color]="post.myReaction != null ? myMeta.color : null"
                (click)="quickLike()" (contextmenu)="$event.preventDefault(); pickerOpen = true"
                [attr.aria-label]="view.mobile() ? ('J’aime' | t) : null"
                (touchstart)="touchStart()" (touchend)="touchEnd($event)" [disabled]="busy"
                [attr.aria-pressed]="post.myReaction != null">
          @if (post.myReaction != null && post.myReaction !== 0) {
            <app-reaction-icon [type]="post.myReaction" [size]="20" />
          } @else {
            <app-icon [name]="post.myReaction === 0 ? 'like' : 'likeOutline'" [size]="20" />
          }
          @if (view.mobile()) { <span class="pk-n">{{ post.likesCount || '' }}</span> } @else { {{ post.myReaction != null ? myMeta.label : ('J’aime' | t) }} }
        </button>
      </div>
      @if (view.mobile()) {
        <button class="action-btn" (click)="openComments()" [attr.aria-label]="'Commenter' | t"><app-icon name="comment" [size]="22" /><span class="pk-n">{{ post.commentsCount || '' }}</span></button>
        <button class="action-btn" (click)="share()" [attr.aria-label]="'Partager' | t"><app-icon name="share" [size]="22" /><span class="pk-n">{{ post.sharesCount || '' }}</span></button>
      } @else {
        <button class="action-btn" (click)="openComments(true)"><app-icon name="comment" [size]="20" /> {{ 'Commenter' | t }}</button>
        <button class="action-btn" (click)="share()"><app-icon name="share" [size]="20" /> {{ 'Partager' | t }}</button>
      }
      @if (showQuote && !mine) {
        <a [routerLink]="['/artisans', post.authorId]" class="action-btn"><app-icon name="quote" [size]="20" /> {{ 'Devis' | t }}</a>
      }
      @if (view.mobile() && post.likesCount) {
        <span class="pk-top pk-end" [title]="reactionSummary">@for (t of topReactions; track t) { <app-reaction-icon [type]="t" [size]="20" /> }</span>
      }
    </div>

    @if (inlineComments) {
      <div class="comments-box">
        <app-post-comments [post]="post" [autoFocus]="focusComposer" />
      </div>
    }
  </article>

  <!-- Fenêtre des commentaires -->
  @if (modalOpen) {
    <div class="modal-overlay" (click)="closeModal()" (appBackClose)="modalOpen = false">
      <div class="modal modal-full pk-modal" (click)="$event.stopPropagation()" role="dialog">
        <header class="modal-head">
          <h3>{{ view.mobile() ? ('Commentaires' | t) : ('Publication de {name}' | t: { name: firstName(post.authorName) }) }}</h3>
          <button class="modal-close" (click)="modalOpen = false" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
        </header>
        <div class="pk-modal-scroll">
          <div class="pk-modal-post">
            @if (post.background && !post.photos.length && !post.sharedPost) {
              <div class="post-bg pk-modal-bg" dir="auto" [style.background]="bgCss(post.background)"><app-rich-text [text]="post.description" /></div>
            } @else {
              @if (post.description) { <p class="post-body pk-modal-text" dir="auto"><app-rich-text [text]="post.description" /></p> }
              <app-post-media [media]="post.sharedPost?.photos ?? post.photos"></app-post-media>
            }
          </div>
          <app-post-comments [post]="post" [dropUp]="true" [autoFocus]="focusComposer" />
        </div>
      </div>
    </div>
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .post-header { position: relative; }
    .pk-author-line { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px; }
    .pk-shared-note { color: var(--ink); font-size: 15px; }
    .pk-time { color: inherit; }
    .pk-time:hover { text-decoration: underline; }
    .pk-tools { position: relative; display: flex; align-self: flex-start; margin: -4px 0 0; margin-inline-end: -8px; }
    .pk-tools .icon-btn-plain.on { background: var(--btn-gray); }
    .pk-menu { inset-inline-end: 36px; top: 40px; min-width: 320px; z-index: 40; }
    .pk-menu .menu-item { align-items: flex-start; text-align: start; }
    .pk-menu .menu-item app-icon { color: var(--ink); margin-top: 2px; }
    .pk-menu .menu-item small { display: block; color: var(--muted); font-size: 12px; font-weight: 400; }
    .pk-shared { border: 1px solid var(--line); border-radius: 8px; margin: 0 16px 8px; overflow: hidden; }
    .pk-shared app-post-media { display: block; }
    .pk-shared-head { display: flex; gap: 8px; align-items: center; padding: 10px 12px 0; }
    .pk-shared-text { padding: 6px 12px 12px; }
    .pk-shared-bg { min-height: 200px; }
    .pk-top { display: inline-flex; }
    .pk-top app-reaction-icon + app-reaction-icon { margin-inline-start: -4px; }
    .pk-top app-reaction-icon { border-radius: 50%; box-shadow: 0 0 0 2px #fff; }
    .pk-counts { display: inline-flex; gap: 12px; }
    .pk-react { position: relative; flex: 1; display: flex; }
    .pk-react .action-btn { flex: 1; }
    .pk-picker {
      position: absolute; bottom: calc(100% + 6px); inset-inline-start: 0; z-index: 50; display: flex; gap: 4px;
      background: #fff; border-radius: 40px; padding: 4px 6px; box-shadow: 0 6px 20px rgba(0,0,0,.18), 0 1px 3px rgba(0,0,0,.1);
      animation: modal-pop .12s ease;
    }
    .pk-rx { position: relative; border: none; background: none; padding: 2px; cursor: pointer; border-radius: 50%; transition: transform .12s ease; }
    .pk-rx:hover, .pk-rx:focus-visible { transform: scale(1.25) translateY(-4px); }
    .pk-rx:hover::after {
      content: attr(data-label); position: absolute; bottom: calc(100% + 6px); left: 50%; transform: translateX(-50%);
      background: rgba(0,0,0,.75); color: #fff; font-size: 11px; font-weight: 600; padding: 3px 8px; border-radius: 10px; white-space: nowrap;
    }
    .pk-modal { max-width: 700px; max-height: 90vh; }
    .pk-modal-scroll { overflow-y: auto; padding: 12px 16px; flex: 1; }
    .pk-modal-post { border-bottom: 1px solid var(--line); margin-bottom: 8px; padding-bottom: 8px; }
    .pk-modal-post app-post-media { display: block; margin: 0 -16px; }
    .pk-modal-text { padding: 0 0 8px; }
    .pk-modal-bg { margin: 0 -16px; min-height: 220px; font-size: 26px; }
    .pk-more { display: none; }
    @media (max-width: 768px) {
      .pk-tools { margin: -4px 0 0; }
      .pk-react { flex: none; }
      .pk-react .action-btn { flex: none; }
      .pk-n { font-size: 15px; min-width: 6px; text-align: start; }
      .pk-end { margin-inline-start: auto; align-items: center; padding-inline-end: 6px; }
      .pk-shared { margin: 0 12px 6px; }
      .pk-clip { display: -webkit-box; -webkit-line-clamp: 5; -webkit-box-orient: vertical; overflow: hidden; padding-bottom: 0; }
      .pk-more { display: block; border: none; background: none; padding: 2px 12px 10px; font-size: 16px; font-weight: 600; color: var(--muted); }
      .pk-modal-post { display: none; }
      .pk-modal-scroll { display: flex; flex-direction: column; padding: 8px 12px 0; }
      .pk-modal-scroll app-post-comments { flex: 1; display: flex; flex-direction: column; }
    }
  `]
})
export class PostCardComponent implements OnDestroy {
  @Input({ required: true }) post!: Post;
  /** Fil d'actualité : bouton « × » et « Masquer la publication ». */
  @Input() hideable = false;
  /** Bouton « Devis » dans la barre d'actions. */
  @Input() showQuote = false;
  /** Commentaires affichés sous la publication (page de la publication) plutôt qu'en fenêtre. */
  @Input() inlineComments = false;
  /** Masquée par l'utilisateur (le parent la retire de la liste). */
  @Output() hidden = new EventEmitter<Post>();
  /** Supprimée, ou auteur bloqué : à retirer de la liste. */
  @Output() removed = new EventEmitter<Post>();

  private api = inject(ApiService);
  auth = inject(AuthService);
  view = inject(ViewportService);
  /** Téléphone : texte long replié derrière « Voir plus ». */
  expanded = false;
  get clipped() {
    const d = this.post.description ?? '';
    return this.view.mobile() && !this.expanded && !this.inlineComments && (d.length > 240 || d.split('\n').length > 5);
  }
  private dialogs = inject(DialogService);
  private toast = inject(ToastService);
  private router = inject(Router);

  readonly reactions = REACTIONS;
  menuOpen = false;
  modalOpen = false;
  focusComposer = false;
  pickerOpen = false;
  busy = false;
  private pickerTimer?: ReturnType<typeof setTimeout>;
  private touchTimer?: ReturnType<typeof setTimeout>;
  private longPressed = false;

  get mine() { return this.auth.userId === this.post.authorId; }
  get myMeta() { return reactionMeta(this.post.myReaction); }
  get topReactions(): ReactionType[] {
    const t = this.post.topReactions?.length ? this.post.topReactions : (this.post.likesCount ? [0 as ReactionType] : []);
    return t.slice(0, 3);
  }
  get reactionSummary() {
    return this.post.myReaction != null
      ? (this.post.likesCount > 1 ? tn(this.post.likesCount - 1, 'Vous et {n} autre personne', 'Vous et {n} autres personnes') : t('Vous'))
      : tn(this.post.likesCount, '{n} réaction', '{n} réactions');
  }

  @HostListener('document:click')
  onDocClick() { this.menuOpen = false; }
  closeModal(): void { this.modalOpen = false; }

  @HostListener('document:keydown.escape')
  onEsc() { this.menuOpen = false; this.modalOpen = false; this.pickerOpen = false; }

  ngOnDestroy() { clearTimeout(this.pickerTimer); clearTimeout(this.touchTimer); }

  bgCss(id?: string | null) { return id ? (POST_BACKGROUNDS[id] ?? null) : null; }
  firstName(n: string) { return shortNameOf(n); }

  // ---------- Réactions ----------
  pickerSoon(delay = 450) {
    if (!this.auth.isLoggedIn()) return;
    clearTimeout(this.pickerTimer);
    if (this.pickerOpen) return;
    this.pickerTimer = setTimeout(() => this.pickerOpen = true, delay);
  }
  pickerHideSoon() {
    clearTimeout(this.pickerTimer);
    this.pickerTimer = setTimeout(() => this.pickerOpen = false, 300);
  }
  touchStart() {
    this.longPressed = false;
    this.touchTimer = setTimeout(() => { this.longPressed = true; this.pickerOpen = true; }, 450);
  }
  touchEnd(e: Event) {
    clearTimeout(this.touchTimer);
    if (this.longPressed) e.preventDefault();
  }

  /** Clic sur « J'aime » : ajoute un J'aime, ou retire la réaction actuelle. */
  quickLike() {
    if (this.longPressed) { this.longPressed = false; return; }
    if (!this.requireLogin()) return;
    this.react(this.post.myReaction != null ? this.post.myReaction : 0);
  }

  react(type: ReactionType) {
    if (!this.requireLogin() || this.busy) return;
    this.pickerOpen = false;
    const before = { mine: this.post.myReaction, count: this.post.likesCount, top: this.post.topReactions, liked: this.post.likedByMe };
    const removing = this.post.myReaction === type;
    // Mise à jour optimiste
    if (removing) { this.post.myReaction = null; this.post.likesCount = Math.max(0, this.post.likesCount - 1); }
    else { if (this.post.myReaction == null) this.post.likesCount++; this.post.myReaction = type; }
    this.post.likedByMe = this.post.myReaction != null;
    if (!removing && !this.post.topReactions?.includes(type)) this.post.topReactions = [...(this.post.topReactions || []), type].slice(0, 3);
    this.busy = true;
    this.api.react(this.post.id, type).subscribe({
      next: (r: ReactResult) => {
        this.busy = false;
        this.post.likesCount = r.likesCount;
        this.post.myReaction = r.myReaction;
        this.post.likedByMe = r.liked;
        this.post.topReactions = r.topReactions;
      },
      error: () => {
        this.busy = false;
        this.post.myReaction = before.mine; this.post.likesCount = before.count;
        this.post.topReactions = before.top; this.post.likedByMe = before.liked;
      }
    });
  }

  // ---------- Commentaires ----------
  openComments(focus = false) {
    this.focusComposer = focus;
    if (this.inlineComments) return;
    this.modalOpen = true;
  }

  // ---------- Menu ----------
  toggleSave() {
    this.menuOpen = false;
    const was = this.post.savedByMe;
    this.post.savedByMe = !was;
    (was ? this.api.unsavePost(this.post.id) : this.api.savePost(this.post.id)).subscribe({
      next: () => this.toast.show(was ? t('Publication retirée de vos enregistrements.') : t('Publication enregistrée.'),
        was ? undefined : { label: t('Voir'), run: () => this.router.navigate(['/enregistrements']) }),
      error: e => { this.post.savedByMe = was; this.toast.show(apiError(e, t('Action impossible pour le moment.'))); }
    });
  }

  copyLink() {
    this.menuOpen = false;
    const url = DialogService.postUrl(this.post.id);
    navigator.clipboard?.writeText(url).then(() => this.toast.show(t('Lien copié dans le presse-papiers.')), () => this.toast.show(url));
  }

  hide() {
    if (!this.requireLogin()) return;
    this.menuOpen = false;
    this.api.hidePost(this.post.id).subscribe({
      next: () => this.hidden.emit(this.post),
      error: e => this.toast.show(apiError(e, t('Impossible de masquer cette publication.')))
    });
  }

  report() {
    this.menuOpen = false;
    this.dialogs.openReport({ type: 0, id: this.post.id, user: { id: this.post.authorId, name: this.post.authorName } });
  }

  block() {
    this.menuOpen = false;
    this.dialogs.confirmBlock({ id: this.post.authorId, name: this.post.authorName, onDone: () => this.removed.emit(this.post) });
  }

  remove() {
    this.menuOpen = false;
    if (!confirm(t('Supprimer définitivement cette publication ?'))) return;
    this.api.deletePost(this.post.id).subscribe({
      next: () => { this.toast.show(t('Publication supprimée.')); this.removed.emit(this.post); },
      error: e => this.toast.show(apiError(e, t('Suppression impossible.')))
    });
  }

  share() {
    const target = this.post;
    // Sans compte : pas de fil ni de messages, mais le lien se partage.
    if (!this.auth.isLoggedIn()) { this.dialogs.shareLink(postLink(target)); return; }
    this.dialogs.openShare({
      post: target,
      onShared: n => {
        if (target.sharedPost) return; // compteur porté par l'original
        target.sharesCount = n;
      }
    });
  }

  private requireLogin(): boolean {
    if (this.auth.isLoggedIn()) return true;
    this.router.navigate(['/login']);
    return false;
  }
}
