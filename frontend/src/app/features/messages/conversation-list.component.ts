import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { Conversation } from '../../core/models/models';
import { PresenceService } from '../../core/services/presence.service';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

/** Colonne gauche de la messagerie : recherche et liste des discussions. */
@Component({
  selector: 'app-conversation-list',
  standalone: true,
  imports: [FormsModule, DatePipe, IconComponent, AvatarComponent, I18N],
  template: `
    <div class="m-list-head">
      <h2>{{ 'Discussions' | t }}</h2>
      <div class="m-search">
        <app-icon name="search" [size]="16" />
        <input class="pill-input" [(ngModel)]="convFilter" [placeholder]="'Rechercher dans les messages' | t" dir="auto" />
      </div>
    </div>
    <div class="m-list-scroll">
      @for (c of filteredConversations; track c.id) {
        <div class="m-conv" [class.active]="c.id===activeId" (click)="open.emit(c.id)">
          <app-avatar [name]="c.otherUserName" [src]="c.otherUserAvatarUrl" [size]="56"
                      [online]="!c.isBlocked && presence.isOnline(c.otherUserId)" [recent]="c.isBlocked ? null : presence.recent(c.otherUserId)" />
          <div class="m-conv-body">
            <div class="m-conv-name" [class.unread]="c.unreadCount>0">{{ c.otherUserName }}</div>
            <div class="m-preview" [class.unread]="c.unreadCount>0">
              <span class="m-preview-text" dir="auto">{{ preview(c.lastMessage) }}</span>
              <span class="m-time">· {{ c.lastMessageAt | date:'HH:mm' }}</span>
            </div>
          </div>
          @if (c.unreadCount > 0) { <span class="m-badge"></span> }
        </div>
      }
      @if (!filteredConversations.length) {
        <div class="m-list-empty">
          <app-icon name="chat" [size]="36" />
          <p>{{ (convFilter ? 'Aucune discussion trouvée' : 'Aucune discussion pour le moment') | t }}</p>
        </div>
      }
    </div>
  `,
  styles: [`
    .m-list-head { padding: 12px 16px 8px; }
    .m-list-head h2 { margin: 0 0 12px; font-size: 24px; font-weight: 700; }
    .m-search { display: flex; align-items: center; gap: 6px; padding-inline-start: 12px; background: var(--bg); border-radius: 20px; color: var(--placeholder); }
    .m-search input { padding-inline-start: 0; }
    .m-list-scroll { flex: 1; overflow-y: auto; padding: 0 8px 8px; }
    .m-list-empty { text-align: center; color: var(--muted); padding: 32px 16px; }
    .m-list-empty p { margin: 8px 0 0; font-weight: 600; }
    .m-conv {
      display: flex; align-items: center; gap: 12px; padding: 8px; cursor: pointer; border-radius: 8px;
    }
    .m-conv:hover { background: var(--hover); }
    .m-conv.active { background: var(--blue-soft); }
    .m-conv-body { flex: 1; min-width: 0; }
    .m-conv-name { font-size: 15px; font-weight: 500; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .m-conv-name.unread { font-weight: 700; }
    .m-preview { display: flex; gap: 4px; font-size: 13px; color: var(--muted); margin-top: 2px; }
    .m-preview-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .m-preview.unread { color: var(--blue); font-weight: 700; }
    .m-time { flex-shrink: 0; }
    .m-badge { width: 12px; height: 12px; border-radius: 50%; background: var(--blue); flex-shrink: 0; }
  `]
})
export class ConversationListComponent {
  @Input() conversations: Conversation[] = [];
  @Input() activeId: string | null = null;
  @Output() open = new EventEmitter<string>();

  presence = inject(PresenceService);
  convFilter = '';

  /**
   * Aperçu du dernier message dans la liste. Les aperçus de pièces jointes générés par le serveur
   * (« 🎤 Message vocal »…) sont traduits ; le texte écrit par les utilisateurs ne l'est jamais.
   */
  preview(last: string | null | undefined): string {
    if (!last) return t('Nouvelle conversation');
    switch (last) {
      case '🎤 Message vocal': return t('🎤 Message vocal');
      case '🎬 Vidéo': return t('🎬 Vidéo');
      case '📍 Position': return t('📍 Position');
      case '🔗 Publication partagée': return t('🔗 Publication partagée');
      case '📋 Demande de travaux': return t('📋 Demande de travaux');
      case '📷 Photo': return t('📷 Photo');
      default: return last;
    }
  }

  /** Discussions filtrées par la recherche de la colonne gauche. */
  get filteredConversations(): Conversation[] {
    const f = this.convFilter.trim().toLowerCase();
    return f ? this.conversations.filter(c => c.otherUserName.toLowerCase().includes(f)) : this.conversations;
  }
}
