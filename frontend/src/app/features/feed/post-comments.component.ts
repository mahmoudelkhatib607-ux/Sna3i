import { Component, EventEmitter, Input, OnInit, Output, ViewChild, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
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
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';

/** Liste des commentaires d'une publication + zone de saisie avec @mentions. */
@Component({
  selector: 'app-post-comments',
  standalone: true,
  imports: [DatePipe, RouterLink, AvatarComponent, IconComponent, MentionInputComponent, RichTextComponent, I18N],
  template: `
    <div class="pc-list">
      @if (loading) {
        <p class="muted small pc-pad">{{ 'Chargement des commentaires…' | t }}</p>
      } @else if (!comments.length) {
        <div class="pc-empty">
          <app-icon name="comment" [size]="36" />
          <strong>{{ 'Aucun commentaire pour l’instant' | t }}</strong>
          <span>{{ 'Soyez le premier à commenter.' | t }}</span>
        </div>
      }
      @for (c of comments; track c.id) {
        <div class="comment">
          <app-avatar [name]="c.userName" [src]="c.userAvatarUrl" [size]="32" />
          <div class="comment-main">
            <div class="comment-bubble">
              <strong>{{ c.userName }}</strong>
              <span class="pc-body" dir="auto"><app-rich-text [text]="c.body" /></span>
            </div>
            <div class="comment-time">
              <span [title]="c.createdAt | date:'EEEE d MMMM y, HH:mm'">{{ c.createdAt | date:'d MMM, HH:mm' }}</span>
              @if (auth.isLoggedIn()) {
                @if (canDelete(c)) { <button class="pc-link" (click)="remove(c)">{{ 'Supprimer' | t }}</button> }
                @if (c.userId !== auth.userId) { <button class="pc-link" (click)="report(c)">{{ 'Signaler' | t }}</button> }
              }
            </div>
          </div>
        </div>
      }
    </div>

    @if (auth.isLoggedIn()) {
      <div class="pc-compose">
        <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="32" />
        <div class="pc-input">
          <app-mention-input #input [dropUp]="dropUp" [disabled]="sending"
                             [placeholder]="'Écrivez un commentaire… (@ pour mentionner)' | t" (submitted)="send($event)" (changed)="draft = $event" />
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
  styles: [`
    :host { display: block; }
    .pc-pad { padding: 6px 0; margin: 0; }
    .pc-empty { display: flex; flex-direction: column; align-items: center; gap: 4px; color: var(--muted); padding: 20px 0; }
    .pc-empty strong { color: var(--ink); font-size: 17px; margin-top: 4px; }
    .pc-body { display: block; white-space: pre-wrap; word-break: break-word; }
    .comment-time { display: flex; gap: 10px; align-items: center; }
    .pc-link { border: none; background: none; padding: 0; font: inherit; font-size: 12px; font-weight: 700; color: var(--muted); cursor: pointer; }
    .pc-link:hover { text-decoration: underline; }
    .pc-compose { display: flex; gap: 8px; align-items: flex-start; padding-top: 8px; }
    .pc-input { flex: 1; position: relative; min-width: 0; }
    .pc-send {
      position: absolute; inset-inline-end: 4px; bottom: 2px; width: 32px; height: 32px; border-radius: 50%; border: none;
      background: none; color: var(--blue); cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
    }
    .pc-send:hover:not(:disabled) { background: var(--btn-gray-hover, #E4E6EB); }
    .pc-send:disabled { color: #BCC0C4; cursor: default; }
  `]
})
export class PostCommentsComponent implements OnInit {
  @Input({ required: true }) post!: Post;
  /** Suggestions de mention au-dessus du champ (champ en bas d'une fenêtre). */
  @Input() dropUp = false;
  @Input() autoFocus = false;
  @Output() countChanged = new EventEmitter<number>();
  @ViewChild('input') input?: MentionInputComponent;

  auth = inject(AuthService);
  private api = inject(ApiService);
  private dialogs = inject(DialogService);
  private toast = inject(ToastService);

  comments: PostComment[] = [];
  loading = true;
  sending = false;
  draft = '';
  error = '';

  ngOnInit() {
    this.api.getComments(this.post.id).subscribe({
      next: c => { this.comments = c; this.loading = false; },
      error: () => this.loading = false
    });
    if (this.autoFocus) setTimeout(() => this.input?.focus(), 50);
  }

  focus() { this.input?.focus(); }

  canDelete(c: PostComment) { return c.userId === this.auth.userId || this.post.authorId === this.auth.userId; }

  send(body: string) {
    body = (body || '').trim();
    if (!body || this.sending) return;
    this.sending = true;
    this.error = '';
    this.api.addComment(this.post.id, body).subscribe({
      next: c => {
        this.comments = [...this.comments, c];
        this.post.commentsCount = (this.post.commentsCount || 0) + 1;
        this.countChanged.emit(this.post.commentsCount);
        this.input?.clear();
        this.draft = '';
        this.sending = false;
      },
      error: e => { this.sending = false; this.error = apiError(e, t('Impossible de publier ce commentaire.')); }
    });
  }

  remove(c: PostComment) {
    if (!confirm(t('Supprimer ce commentaire ?'))) return;
    this.api.deleteComment(this.post.id, c.id).subscribe(() => {
      this.comments = this.comments.filter(x => x.id !== c.id);
      this.post.commentsCount = Math.max(0, (this.post.commentsCount || 0) - 1);
      this.countChanged.emit(this.post.commentsCount);
      this.toast.show(t('Commentaire supprimé.'));
    });
  }

  report(c: PostComment) {
    this.dialogs.openReport({ type: 2, id: c.id, user: { id: c.userId, name: c.userName } });
  }
}
