import { Component, HostListener, Injectable, ViewChild, effect, inject, signal, untracked, ChangeDetectionStrategy } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/services/api.service';
import { AuthService } from '../core/services/auth.service';
import { Conversation, Post, ReportTargetType } from '../core/models/models';
import { AvatarComponent } from './avatar.component';
import { IconComponent } from './icon.component';
import { MentionInputComponent } from './mention-input.component';
import { ToastService } from './toast.service';
import { plainMentions } from './rich-text.component';
import { BackCloseDirective } from '../core/navigation/back-close.directive';
import { I18N } from '../core/i18n/i18n.pipes';
import { t } from '../core/i18n/i18n';
import { apiError } from '../core/http/api-error';
import { LinkToShare, hasNativeShare, nativeShare, whatsappUrl } from './share-link';

export interface ReportTarget {
  type: ReportTargetType;
  id: string;
  /** Personne concernée (auteur du contenu, ou la personne signalée) : proposée au blocage. */
  user?: { id: string; name: string } | null;
}

export interface ShareRequest {
  post: Post;
  /** Appelé après un partage sur le fil (nouveau nombre de partages). */
  onShared?: (sharesCount: number) => void;
}

export interface BlockRequest { id: string; name: string; onDone?: () => void; }

/** Ouvre les fenêtres modales communes (partage, signalement, blocage). */
@Injectable({ providedIn: 'root' })
export class DialogService {
  readonly report = signal<ReportTarget | null>(null);
  readonly share = signal<ShareRequest | null>(null);
  readonly block = signal<BlockRequest | null>(null);

  readonly link = signal<LinkToShare | null>(null);

  openReport(target: ReportTarget) { this.report.set(target); }
  openShare(r: ShareRequest) { this.share.set(r); }
  confirmBlock(r: BlockRequest) { this.block.set(r); }
  closeAll() { this.report.set(null); this.share.set(null); this.block.set(null); this.link.set(null); }

  /** Partage un lien hors de YedPro : menu du téléphone, sinon fenêtre WhatsApp / copier. */
  async shareLink(link: LinkToShare) {
    if (!hasNativeShare() || !(await nativeShare(link))) this.link.set(link);
  }

  /** Lien permanent d'une publication. */
  static postUrl(id: string) { return `${location.origin}/publications/${id}`; }
}

/** Lien d'une publication (de l'original, pour un partage) et début de son texte. */
export function postLink(p: Post): LinkToShare {
  const source = p.sharedPost ?? p;
  const text = plainMentions(source.description).replace(/\s+/g, ' ').trim();
  return {
    title: source.authorName,
    text: text ? `${source.authorName} : ${text.length > 120 ? text.slice(0, 119) + '…' : text}` : t('Une réalisation de {name} sur YedPro', { name: source.authorName }),
    url: DialogService.postUrl(source.id)
  };
}

// Motifs envoyés tels quels (en français) à l'API et affichés traduits (pipe t), ici comme dans l'administration :
// leurs traductions sont dans i18n/*/auth.ts. Ne pas les reformuler sans mettre à jour ces dictionnaires.
const REASONS: Record<ReportTargetType, string[]> = {
  0: ['Spam ou arnaque', 'Contenu inapproprié', 'Fausse information', 'Harcèlement ou propos haineux', 'Ce n’est pas une vraie réalisation', 'Autre'],
  1: ['Faux profil ou usurpation d’identité', 'Arnaque', 'Harcèlement', 'Comportement inapproprié', 'Autre'],
  2: ['Spam', 'Harcèlement ou propos haineux', 'Contenu inapproprié', 'Autre'],
  3: ['Arnaque', 'Article interdit ou dangereux', 'Photos ou description trompeuses', 'Sans rapport avec le bâtiment ou la maison', 'Autre']
};

@Component({
  selector: 'app-dialogs',
  imports: [BackCloseDirective, FormsModule, NgTemplateOutlet, AvatarComponent, IconComponent, MentionInputComponent, I18N],
  template: `
  <!-- Signaler -->
  @if (dlg.report(); as r) {
    <div class="modal-overlay" (click)="dlg.report.set(null)" (appBackClose)="dlg.report.set(null)">
      <div class="modal" (click)="$event.stopPropagation()" role="dialog" aria-labelledby="rp-title">
        <header class="modal-head">
          <h3 id="rp-title">{{ (reportDone ? 'Merci' : 'Signaler') | t }}</h3>
          <button class="modal-close" (click)="dlg.report.set(null)" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
        </header>
        <div class="dl-body">
          @if (!reportDone) {
            <p class="dl-lead">{{ reportQuestion(r.type) }}</p>
            <p class="muted small">{{ 'Votre signalement est anonyme. L’équipe YedPro l’examinera.' | t }}</p>
            @for (reason of reasons(r.type); track reason) {
              <label class="dl-radio">
                <input type="radio" name="reason" [value]="reason" [(ngModel)]="reportReason" />
                <span>{{ reason | t }}</span>
              </label>
            }
            <textarea class="dl-details" rows="3" maxlength="1000" [(ngModel)]="reportDetails" [placeholder]="'Précisions (facultatif)' | t" dir="auto"></textarea>
            @if (reportError) { <p class="error">{{ reportError }}</p> }
          } @else {
            <div class="dl-done">
              <span class="dl-done-ic"><app-icon name="check" [size]="28" /></span>
              <p><strong>{{ 'Votre signalement a bien été envoyé.' | t }}</strong></p>
              <p class="muted">{{ 'Nous vous remercions de contribuer à la sécurité de YedPro.' | t }}</p>
            </div>
            @if (r.user && r.user.id !== auth.userId) {
              <button class="dl-option" (click)="askBlockFromReport(r)">
                <span class="dl-opt-ic"><app-icon name="block" [size]="20" /></span>
                <span><strong>{{ 'Bloquer {name}' | t: { name: r.user.name } }}</strong><small>{{ 'Vous ne verrez plus ses publications et vous ne pourrez plus vous écrire ni vous appeler.' | t }}</small></span>
              </button>
            }
          }
        </div>
        <footer class="dl-foot">
          @if (!reportDone) {
            <button class="btn btn-flat" (click)="dlg.report.set(null)">{{ 'Annuler' | t }}</button>
            <button class="btn btn-primary" [disabled]="!reportReason || reportBusy" (click)="sendReport(r)">{{ 'Envoyer' | t }}</button>
          } @else {
            <button class="btn btn-primary" (click)="dlg.report.set(null)">{{ 'Terminé' | t }}</button>
          }
        </footer>
      </div>
    </div>
  }

  <!-- Bloquer -->
  @if (dlg.block(); as b) {
    <div class="modal-overlay" (click)="dlg.block.set(null)" (appBackClose)="dlg.block.set(null)">
      <div class="modal" (click)="$event.stopPropagation()" role="dialog" aria-labelledby="bl-title">
        <header class="modal-head">
          <h3 id="bl-title">{{ 'Bloquer {name} ?' | t: { name: b.name } }}</h3>
          <button class="modal-close" (click)="dlg.block.set(null)" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
        </header>
        <div class="dl-body">
          <p class="dl-lead">{{ '{name} ne pourra plus :' | t: { name: b.name } }}</p>
          <ul class="dl-list">
            <li>{{ 'vous envoyer de messages ni vous appeler ;' | t }}</li>
            <li>{{ 'voir vos publications, vos stories ni votre profil ;' | t }}</li>
            <li>{{ 'vous mentionner ni commenter vos publications.' | t }}</li>
          </ul>
          <p class="muted small">{{ 'Vous ne verrez plus son contenu non plus. Les abonnements entre vous sont supprimés. {name} ne sera pas prévenu(e). Vous pourrez débloquer à tout moment depuis « Personnes bloquées ».' | t: { name: b.name } }}</p>
        </div>
        <footer class="dl-foot">
          <button class="btn btn-flat" (click)="dlg.block.set(null)">{{ 'Annuler' | t }}</button>
          <button class="btn btn-primary" [disabled]="blockBusy" (click)="doBlock(b)">{{ 'Bloquer' | t }}</button>
        </footer>
      </div>
    </div>
  }

  <!-- Partager -->
  @if (dlg.share(); as s) {
    <div class="modal-overlay" (click)="dlg.share.set(null)" (appBackClose)="dlg.share.set(null)">
      <div class="modal sh" (click)="$event.stopPropagation()" role="dialog" aria-labelledby="sh-title">
        <header class="modal-head">
          <h3 id="sh-title">{{ 'Partager' | t }}</h3>
          <button class="modal-close" (click)="dlg.share.set(null)" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
        </header>
        <div class="dl-body">
          @if (auth.isArtisan) {
            <div class="sh-me">
              <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" />
              <div><strong>{{ auth.fullName() }}</strong><small><app-icon name="globe" [size]="12" /> {{ 'Fil d’actualité' | t }}</small></div>
            </div>
            <app-mention-input #shareText [big]="true" [placeholder]="'Dites quelque chose à propos de cette publication…' | t" />
            <div class="sh-preview">
              <strong>{{ (s.post.sharedPost?.authorName) || s.post.authorName }}</strong>
              <span dir="auto">{{ preview(s.post) }}</span>
            </div>
            <div class="sh-row"><button class="btn btn-primary" [disabled]="shareBusy" (click)="shareNow(s)">{{ 'Partager maintenant' | t }}</button></div>
            <hr class="divider" />
          }
          <h4 class="sh-title">{{ 'Envoyer en message' | t }}</h4>
          <input class="pill-input sh-search" [(ngModel)]="convFilter" [placeholder]="'Rechercher une conversation' | t" dir="auto" />
          <div class="sh-convs">
            @for (c of filteredConvs(); track c.id) {
              <div class="sh-conv">
                <app-avatar [name]="c.otherUserName" [src]="c.otherUserAvatarUrl" [size]="36" />
                <span class="sh-conv-name">{{ c.otherUserName }}</span>
                <button class="btn btn-sm" [class.btn-secondary]="!sent[c.id]" [class.btn-flat]="sent[c.id]"
                        [disabled]="sent[c.id] || c.isBlocked" (click)="sendTo(c, s.post)">
                  {{ (sent[c.id] ? 'Envoyé' : 'Envoyer') | t }}
                </button>
              </div>
            } @empty {
              <p class="muted small">{{ (convs.length ? 'Aucune conversation trouvée.' : 'Aucune conversation pour le moment.') | t }}</p>
            }
          </div>
          <hr class="divider" />
          <ng-container [ngTemplateOutlet]="outside" [ngTemplateOutletContext]="{ $implicit: linkOf(s.post) }" />
        </div>
      </div>
    </div>
  }

  <!-- Partager un lien hors de YedPro -->
  @if (dlg.link(); as l) {
    <div class="modal-overlay" (click)="dlg.link.set(null)" (appBackClose)="dlg.link.set(null)">
      <div class="modal" (click)="$event.stopPropagation()" role="dialog" aria-labelledby="ln-title">
        <header class="modal-head">
          <h3 id="ln-title">{{ 'Partager' | t }}</h3>
          <button class="modal-close" (click)="dlg.link.set(null)" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
        </header>
        <div class="dl-body">
          <p class="dl-lead" dir="auto">{{ l.text }}</p>
          <ng-container [ngTemplateOutlet]="outside" [ngTemplateOutletContext]="{ $implicit: l }" />
        </div>
      </div>
    </div>
  }

  <ng-template #outside let-l>
    @if (canShareNatively) {
      <button class="dl-option" (click)="shareNatively(l)">
        <span class="dl-opt-ic"><app-icon name="share" [size]="20" /></span>
        <span><strong>{{ 'Partager avec une autre application' | t }}</strong><small>{{ 'WhatsApp, SMS, e-mail…' | t }}</small></span>
      </button>
    } @else {
      <a class="dl-option" [href]="whatsapp(l)" target="_blank" rel="noopener">
        <span class="dl-opt-ic"><app-icon name="send" [size]="20" /></span>
        <span><strong>{{ 'Envoyer par WhatsApp' | t }}</strong></span>
      </a>
    }
    <button class="dl-option" (click)="copyLink(l)">
      <span class="dl-opt-ic"><app-icon name="link" [size]="20" /></span>
      <!-- Lien : toujours de gauche à droite (classe globale .ltr, active en arabe seulement). -->
      <span><strong>{{ 'Copier le lien' | t }}</strong><small class="ltr">{{ l.url }}</small></span>
    </button>
  </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .dl-body { padding: 12px 16px; overflow-y: auto; }
    .dl-lead { font-size: 17px; font-weight: 600; margin: 4px 0 2px; }
    .dl-radio { display: flex; align-items: center; gap: 10px; padding: 10px 8px; border-radius: 8px; cursor: pointer; font-size: 15px; }
    .dl-radio:hover { background: var(--hover); }
    .dl-details { width: 100%; margin-top: 8px; resize: vertical; font: inherit; }
    .dl-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 12px 16px; border-top: 1px solid var(--line-soft); }
    .dl-done { text-align: center; padding: 8px 0 12px; }
    .dl-done p { margin: 4px 0; }
    .dl-done-ic { width: 56px; height: 56px; border-radius: 50%; background: #E7F3E8; color: #31A24C; display: inline-flex; align-items: center; justify-content: center; margin-bottom: 8px; }
    .dl-option { display: flex; align-items: center; gap: 12px; width: 100%; border: none; background: none; text-align: start; padding: 8px; border-radius: 8px; cursor: pointer; font: inherit; color: var(--ink); text-decoration: none; }
    .dl-option:hover { background: var(--hover); }
    .dl-option strong { display: block; font-size: 15px; }
    .dl-option small { display: block; color: var(--muted); font-size: 13px; word-break: break-all; }
    .dl-opt-ic { width: 36px; height: 36px; border-radius: 50%; background: var(--btn-gray); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .dl-list { margin: 6px 0 10px; padding-inline-start: 20px; font-size: 15px; line-height: 1.6; }
    .sh { max-width: 548px; }
    .sh-me { display: flex; align-items: center; gap: 10px; margin-bottom: 8px; }
    .sh-me strong { display: block; font-size: 15px; }
    .sh-me small { display: inline-flex; align-items: center; gap: 4px; color: var(--muted); font-size: 13px; }
    .sh-preview { border: 1px solid var(--line); border-radius: 8px; padding: 10px 12px; margin: 8px 0; font-size: 14px; display: flex; flex-direction: column; gap: 2px; }
    .sh-preview span { color: var(--muted); overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .sh-row { display: flex; justify-content: flex-end; }
    .sh-title { margin: 4px 0 8px; font-size: 17px; }
    .sh-search { width: 100%; margin-bottom: 6px; }
    .sh-convs { max-height: 220px; overflow-y: auto; }
    .sh-conv { display: flex; align-items: center; gap: 10px; padding: 6px 4px; }
    .sh-conv-name { flex: 1; font-weight: 600; font-size: 15px; }
  `]
})
export class DialogsComponent {
  dlg = inject(DialogService);
  auth = inject(AuthService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  @ViewChild('shareText') shareText?: MentionInputComponent;

  // Signalement
  reportReason = '';
  reportDetails = '';
  reportBusy = false;
  reportDone = false;
  reportError = '';
  reasons(type: ReportTargetType) { return REASONS[type]; }
  reportQuestion(type: ReportTargetType) {
    return type === 1 ? t('Pourquoi signalez-vous ce profil ?')
      : type === 2 ? t('Pourquoi signalez-vous ce commentaire ?')
      : type === 3 ? t('Pourquoi signalez-vous cette annonce ?')
      : t('Pourquoi signalez-vous cette publication ?');
  }

  // Blocage
  blockBusy = false;

  // Partage
  convs: Conversation[] = [];
  convFilter = '';
  sent: Record<string, boolean> = {};
  shareBusy = false;

  constructor() {
    // Réinitialise l'état de chaque fenêtre à son ouverture.
    effect(() => {
      this.dlg.report();
      untracked(() => {
        this.reportReason = ''; this.reportDetails = ''; this.reportDone = false;
        this.reportError = ''; this.reportBusy = false;
      });
    });
    effect(() => {
      const s = this.dlg.share();
      untracked(() => {
        this.sent = {}; this.convFilter = ''; this.shareBusy = false;
        if (s) this.api.conversations().subscribe({ next: c => this.convs = c, error: () => this.convs = [] });
      });
    });
  }

  @HostListener('document:keydown.escape')
  onEsc() { this.dlg.closeAll(); }

  sendReport(r: ReportTarget) {
    this.reportBusy = true;
    this.reportError = '';
    this.api.report(r.type, r.id, this.reportReason, this.reportDetails.trim() || undefined).subscribe({
      next: () => { this.reportBusy = false; this.reportDone = true; },
      error: e => { this.reportBusy = false; this.reportError = apiError(e, t('Impossible d’envoyer le signalement. Réessayez.')); }
    });
  }

  askBlockFromReport(r: ReportTarget) {
    if (!r.user) return;
    this.dlg.report.set(null);
    this.dlg.confirmBlock({ id: r.user.id, name: r.user.name });
  }

  doBlock(b: BlockRequest) {
    this.blockBusy = true;
    this.api.blockUser(b.id).subscribe({
      next: () => {
        this.blockBusy = false;
        this.dlg.block.set(null);
        this.toast.show(t('{name} est bloqué(e).', { name: b.name }));
        b.onDone?.();
      },
      error: e => { this.blockBusy = false; this.toast.show(apiError(e, t('Le blocage a échoué. Réessayez.'))); }
    });
  }

  filteredConvs() {
    const f = this.convFilter.trim().toLowerCase();
    return f ? this.convs.filter(c => c.otherUserName.toLowerCase().includes(f)) : this.convs;
  }

  preview(p: Post) { return plainMentions(p.sharedPost?.description ?? p.description).slice(0, 160); }
  canShareNatively = hasNativeShare();
  whatsapp = whatsappUrl;
  linkOf(p: Post): LinkToShare { return postLink(p); }
  async shareNatively(l: LinkToShare) {
    if (!(await nativeShare(l))) this.toast.show(t('Le partage a échoué.'));
  }

  shareNow(s: ShareRequest) {
    this.shareBusy = true;
    const text = this.shareText?.serialize().trim() || undefined;
    this.api.sharePost(s.post.id, text).subscribe({
      next: res => {
        this.shareBusy = false;
        s.onShared?.(res.sharesCount);
        this.dlg.share.set(null);
        this.toast.show(t('Publication partagée sur votre fil.'));
      },
      error: e => { this.shareBusy = false; this.toast.show(apiError(e, t('Le partage a échoué.'))); }
    });
  }

  sendTo(c: Conversation, p: Post) {
    const id = p.sharedPost?.id ?? p.id;
    this.sent[c.id] = true;
    this.api.sendMessage(c.id, '', id, 'post').subscribe({
      error: e => { this.sent[c.id] = false; this.toast.show(apiError(e, t('Envoi impossible.'))); }
    });
  }

  copyLink({ url }: LinkToShare) {
    navigator.clipboard?.writeText(url).then(
      () => this.toast.show(t('Lien copié dans le presse-papiers.')),
      () => this.toast.show(url)
    );
  }
}
