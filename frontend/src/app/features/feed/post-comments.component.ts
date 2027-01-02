import { ChangeDetectorRef, Component, EventEmitter, Input, OnInit, Output, ViewChild, inject, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Post, PostComment } from '../../core/models/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { MentionInputComponent } from '../../shared/mention-input.component';
import { RichTextComponent } from '../../shared/rich-text.component';
import { DialogService } from '../../shared/dialogs.component';
import { ToastService } from '../../shared/toast.service';
import { ViewportService } from '../../core/services/viewport.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';

/** Un commentaire et ses réponses (un seul niveau). */
interface Thread { root: PostComment; replies: PostComment[]; open: boolean; }

/** Au-delà, les réponses sont repliées derrière « Voir les n réponses ». */
const OPEN_REPLIES = 2;

/** Commentaires d'une publication et leurs réponses + zone de saisie avec @mentions. */
@Component({
  selector: 'app-post-comments',
  imports: [DatePipe, NgTemplateOutlet, RouterLink, AvatarComponent, IconComponent, MentionInputComponent, RichTextComponent, I18N],
  template: `
    <ng-template #one let-c let-size="size">
      <div class="comment">
        <app-avatar [name]="c.userName" [src]="c.userAvatarUrl" [size]="size" />
        <div class="comment-main">
          <div class="comment-bubble">
            <strong>{{ c.userName }}</strong>
            <span class="pc-body" dir="auto"><app-rich-text [text]="c.body" /></span>
          </div>
          <div class="comment-time">
            <span [title]="c.createdAt | date:'EEEE d MMMM y, HH:mm'">{{ c.createdAt | date:'d MMM, HH:mm' }}</span>
            @if (auth.isLoggedIn()) {
              <button class="pc-link" (click)="startReply(c)">{{ 'Répondre' | t }}</button>
              @if (canDelete(c)) { <button class="pc-link" (click)="remove(c)">{{ 'Supprimer' | t }}</button> }
              @if (c.userId !== auth.userId) { <button class="pc-link" (click)="report(c)">{{ 'Signaler' | t }}</button> }
            }
          </div>
        </div>
      </div>
    </ng-template>

    <div class="pc-list">
      @if (loading) {
        <p class="muted small pc-pad">{{ 'Chargement des commentaires…' | t }}</p>
      } @else if (!threads.length) {
        <div class="pc-empty">
          <app-icon name="comment" [size]="36" />
          <strong>{{ 'Aucun commentaire pour l’instant' | t }}</strong>
          <span>{{ 'Soyez le premier à commenter.' | t }}</span>
        </div>
      }
      @for (th of threads; track th.root.id) {
        <ng-container [ngTemplateOutlet]="one" [ngTemplateOutletContext]="{ $implicit: th.root, size: 32 }" />
        @if (th.replies.length || replyTo?.thread === th) {
          <div class="pc-replies">
            @if (th.replies.length && !th.open) {
              <button class="pc-link pc-more" (click)="th.open = true">
                <app-icon name="chevronDown" [size]="16" /> {{ th.replies.length | tn: 'Voir {n} réponse' : 'Voir les {n} réponses' }}
              </button>
            } @else {
              @for (r of th.replies; track r.id) {
                <ng-container [ngTemplateOutlet]="one" [ngTemplateOutletContext]="{ $implicit: r, size: 24 }" />
              }
            }
            @if (replyTo?.thread === th) {
              <div class="pc-compose">
                <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="24" />
                <div class="pc-field">
                  <div class="pc-input">
                    <app-mention-input #replyInput [dropUp]="dropUp" [disabled]="replying"
                                       [placeholder]="'Répondre à {name}…' | t: { name: replyTo!.comment.userName }"
                                       (submitted)="reply($event)" (changed)="replyDraft = $event" />
                    <button class="pc-send" (click)="reply(replyInput.serialize())" [attr.aria-label]="'Publier' | t"
                            [disabled]="!replyDraft.trim() || replying">
                      <app-icon name="send" [size]="18" class="rtl-flip" />
                    </button>
                  </div>
                  <button class="pc-link pc-cancel" (click)="replyTo = null">{{ 'Annuler' | t }}</button>
                  @if (replyError) { <p class="error small pc-pad">{{ replyError }}</p> }
                </div>
              </div>
            }
          </div>
        }
      }
    </div>

    @if (auth.isLoggedIn()) {
      <div class="pc-compose">
        <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="32" />
        <div class="pc-input">
          <app-mention-input #input [dropUp]="dropUp" [disabled]="sending"
                             [placeholder]="(view.mobile() ? 'Écrivez un commentaire…' : 'Écrivez un commentaire… (@ pour mentionner)') | t" (submitted)="send($event)" (changed)="draft = $event" />
          <button class="pc-send" (click)="send(input.serialize())" [attr.aria-label]="'Publier' | t"
                  [disabled]="!draft.trim() || sending">
            <app-icon name="send" [size]="18" class="rtl-flip" />
          </button>
        </div>
      </div>
      @if (error) { <p class="error small pc-pad">{{ error }}</p> }
    } @else {
      <p class="muted small pc-pad"><a routerLink="/login">{{ 'Connectez-vous' | t }}</a> {{ 'pour commenter.' | t }}</p>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .pc-pad { padding: 6px 0; margin: 0; }
    .pc-empty { display: flex; flex-direction: column; align-items: center; gap: 4px; color: var(--muted); padding: 20px 0; }
    .pc-empty strong { color: var(--ink); font-size: 17px; margin-top: 4px; }
    .pc-body { display: block; white-space: pre-wrap; word-break: break-word; }
    .comment-time { display: flex; gap: 10px; align-items: center; flex-wrap: wrap; }
    .pc-link { border: none; background: none; padding: 0; font: inherit; font-size: 12px; font-weight: 700; color: var(--muted); cursor: pointer; }
    .pc-link:hover { text-decoration: underline; }
    /* Réponses : en retrait, sous la bulle du commentaire. */
    .pc-replies { margin-inline-start: 38px; }
    .pc-more { display: inline-flex; align-items: center; gap: 4px; font-size: 14px; padding: 4px 0; }
    .pc-cancel { margin-inline-start: 12px; }
    .pc-compose { display: flex; gap: 8px; align-items: flex-start; padding-top: 8px; }
    .pc-replies .pc-compose { padding: 0 0 8px; }
    .pc-field { flex: 1; min-width: 0; }
    .pc-input { flex: 1; position: relative; min-width: 0; }
    .pc-send {
      position: absolute; inset-inline-end: 4px; bottom: 2px; width: 32px; height: 32px; border-radius: 50%; border: none;
      background: none; color: var(--blue); cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
    }
    .pc-send:hover:not(:disabled) { background: var(--btn-gray-hover, #E4E6EB); }
    .pc-send:disabled { color: #BCC0C4; cursor: default; }
    @media (max-width: 768px) {
      .pc-list { flex: 1; }
      .pc-link { font-size: 13px; padding: 4px 0; }
      :host > .pc-compose { position: sticky; bottom: 0; z-index: 2; background: #fff; margin: 0 -12px; padding: 8px 12px calc(8px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line-soft); }
    }
  `]
})
export class PostCommentsComponent implements OnInit {
  @Input({ required: true }) post!: Post;
  /** Suggestions de mention au-dessus du champ (champ en bas d'une fenêtre). */
  @Input() dropUp = false;
  @Input() autoFocus = false;
  @Output() countChanged = new EventEmitter<number>();
  @ViewChild('input') input?: MentionInputComponent;
  @ViewChild('replyInput') replyInput?: MentionInputComponent;

  auth = inject(AuthService);
  view = inject(ViewportService);
  private api = inject(ApiService);
  private dialogs = inject(DialogService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);

  threads: Thread[] = [];
  loading = true;
  sending = false;
  draft = '';
  error = '';
  /** Réponse en cours d'écriture : le commentaire (ou la réponse) visé et le fil où elle s'affichera. */
  replyTo: { comment: PostComment; thread: Thread } | null = null;
  replying = false;
  replyDraft = '';
  replyError = '';

  ngOnInit() {
    this.api.getComments(this.post.id).subscribe({
      next: list => { list.forEach(c => this.place(c)); this.threads.forEach(th => th.open = th.replies.length <= OPEN_REPLIES); this.loading = false; },
      error: () => this.loading = false
    });
    if (this.autoFocus) setTimeout(() => this.input?.focus(), 50);
  }

  focus() { this.input?.focus(); }

  /** Range un commentaire à sa place (une réponse dont le commentaire a disparu s'affiche seule). */
  private place(c: PostComment): Thread {
    const parent = c.parentId ? this.threads.find(th => th.root.id === c.parentId) : undefined;
    if (parent) { parent.replies.push(c); return parent; }
    const thread: Thread = { root: c, replies: [], open: true };
    this.threads.push(thread);
    return thread;
  }

  canDelete(c: PostComment) { return c.userId === this.auth.userId || this.post.authorId === this.auth.userId; }

  send(body: string) {
    body = (body || '').trim();
    if (!body || this.sending) return;
    this.sending = true;
    this.error = '';
    this.api.addComment(this.post.id, body).subscribe({
      next: c => {
        this.place(c);
        this.count(1);
        this.input?.clear();
        this.draft = '';
        this.sending = false;
      },
      error: e => { this.sending = false; this.error = apiError(e, t('Impossible de publier ce commentaire.')); }
    });
  }

  startReply(comment: PostComment) {
    if (this.replying) return;
    const thread = this.threads.find(th => th.root === comment || th.replies.includes(comment));
    if (!thread) return;
    thread.open = true;
    this.replyTo = { comment, thread };
    this.replyDraft = this.replyError = '';
    this.cdr.detectChanges(); // le champ apparaît (il peut aussi servir déjà à une autre réponse de ce fil)
    this.replyInput?.clear();
    // Réponse à une réponse : la personne est nommée, car tout le fil est au même niveau.
    if (comment !== thread.root && comment.userId !== this.auth.userId)
      this.replyInput?.startWith({ id: comment.userId, fullName: comment.userName });
    this.replyInput?.focus();
  }

  reply(body: string) {
    const target = this.replyTo;
    body = (body || '').trim();
    if (!target || !body || this.replying) return;
    this.replying = true;
    this.replyError = '';
    this.api.addComment(this.post.id, body, target.comment.id).subscribe({
      next: c => {
        this.place(c).open = true;
        this.count(1);
        this.replying = false;
        this.replyTo = null;
      },
      error: e => { this.replying = false; this.replyError = apiError(e, t('Impossible de publier cette réponse.')); }
    });
  }

  remove(c: PostComment) {
    const thread = this.threads.find(th => th.root === c);
    const replies = thread?.replies.length ?? 0;
    if (!confirm(t(replies ? 'Supprimer ce commentaire et ses réponses ?' : 'Supprimer ce commentaire ?'))) return;
    this.api.deleteComment(this.post.id, c.id).subscribe(() => {
      if (this.replyTo && (this.replyTo.comment === c || this.replyTo.thread === thread)) this.replyTo = null;
      if (thread) this.threads = this.threads.filter(th => th !== thread);
      else this.threads.forEach(th => th.replies = th.replies.filter(r => r !== c));
      this.count(-1 - replies);
      this.toast.show(t('Commentaire supprimé.'));
    });
  }

  private count(change: number) {
    this.post.commentsCount = Math.max(0, (this.post.commentsCount || 0) + change);
    this.countChanged.emit(this.post.commentsCount);
  }

  report(c: PostComment) {
    this.dialogs.openReport({ type: 2, id: c.id, user: { id: c.userId, name: c.userName } });
  }
}
