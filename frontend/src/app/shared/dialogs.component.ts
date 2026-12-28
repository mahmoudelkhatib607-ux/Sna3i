import { Component, HostListener, Injectable, ViewChild, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../core/services/api.service';
import { AuthService } from '../core/services/auth.service';
import { Conversation, Post, ReportTargetType } from '../core/models/models';
import { AvatarComponent } from './avatar.component';
import { IconComponent } from './icon.component';
import { MentionInputComponent } from './mention-input.component';
import { ToastService } from './toast.service';
import { plainMentions } from './rich-text.component';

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

  openReport(t: ReportTarget) { this.report.set(t); }
  openShare(r: ShareRequest) { this.share.set(r); }
  confirmBlock(r: BlockRequest) { this.block.set(r); }
  closeAll() { this.report.set(null); this.share.set(null); this.block.set(null); }

  /** Lien permanent d'une publication. */
  static postUrl(id: string) { return `${location.origin}/publications/${id}`; }
}

const REASONS: Record<ReportTargetType, string[]> = {
  0: ['Spam ou arnaque', 'Contenu inapproprié', 'Fausse information', 'Harcèlement ou propos haineux', 'Ce n’est pas une vraie réalisation', 'Autre'],
  1: ['Faux profil ou usurpation d’identité', 'Arnaque', 'Harcèlement', 'Comportement inapproprié', 'Autre'],
  2: ['Spam', 'Harcèlement ou propos haineux', 'Contenu inapproprié', 'Autre']
};

@Component({
  selector: 'app-dialogs',
  standalone: true,
  imports: [FormsModule, AvatarComponent, IconComponent, MentionInputComponent],
  template: `
  <!-- Signaler -->
  @if (dlg.report(); as r) {
    <div class="modal-overlay" (click)="dlg.report.set(null)">
      <div class="modal" (click)="$event.stopPropagation()" role="dialog" aria-labelledby="rp-title">
        <header class="modal-head">
          <h3 id="rp-title">{{ reportDone ? 'Merci' : 'Signaler' }}</h3>
          <button class="modal-close" (click)="dlg.report.set(null)" aria-label="Fermer"><app-icon name="close" [size]="20" /></button>
        </header>
        <div class="dl-body">
          @if (!reportDone) {
            <p class="dl-lead">Pourquoi signalez-vous {{ r.type === 1 ? 'ce profil' : r.type === 2 ? 'ce commentaire' : 'cette publication' }} ?</p>
            <p class="muted small">Votre signalement est anonyme. L’équipe Sna3i l’examinera.</p>
            @for (reason of reasons(r.type); track reason) {
              <label class="dl-radio">
                <input type="radio" name="reason" [value]="reason" [(ngModel)]="reportReason" />
                <span>{{ reason }}</span>
              </label>
            }
            <textarea class="dl-details" rows="3" maxlength="1000" [(ngModel)]="reportDetails" placeholder="Précisions (facultatif)"></textarea>
            @if (reportError) { <p class="error">{{ reportError }}</p> }
          } @else {
            <div class="dl-done">
              <span class="dl-done-ic"><app-icon name="check" [size]="28" /></span>
              <p><strong>Votre signalement a bien été envoyé.</strong></p>
              <p class="muted">Nous vous remercions de contribuer à la sécurité de Sna3i.</p>
            </div>
            @if (r.user && r.user.id !== auth.userId) {
              <button class="dl-option" (click)="askBlockFromReport(r)">
                <span class="dl-opt-ic"><app-icon name="block" [size]="20" /></span>
                <span><strong>Bloquer {{ r.user.name }}</strong><small>Vous ne verrez plus ses publications et vous ne pourrez plus vous écrire ni vous appeler.</small></span>
              </button>
            }
          }
        </div>
        <footer class="dl-foot">
          @if (!reportDone) {
            <button class="btn btn-flat" (click)="dlg.report.set(null)">Annuler</button>
            <button class="btn btn-primary" [disabled]="!reportReason || reportBusy" (click)="sendReport(r)">Envoyer</button>
          } @else {
            <button class="btn btn-primary" (click)="dlg.report.set(null)">Terminé</button>
          }
        </footer>
      </div>
    </div>
  }

  <!-- Bloquer -->
  @if (dlg.block(); as b) {
    <div class="modal-overlay" (click)="dlg.block.set(null)">
      <div class="modal" (click)="$event.stopPropagation()" role="dialog" aria-labelledby="bl-title">
        <header class="modal-head">
          <h3 id="bl-title">Bloquer {{ b.name }} ?</h3>
          <button class="modal-close" (click)="dlg.block.set(null)" aria-label="Fermer"><app-icon name="close" [size]="20" /></button>
        </header>
        <div class="dl-body">
          <p class="dl-lead">{{ b.name }} ne pourra plus :</p>
          <ul class="dl-list">
            <li>vous envoyer de messages ni vous appeler ;</li>
            <li>voir vos publications, vos stories ni votre profil ;</li>
            <li>vous mentionner ni commenter vos publications.</li>
          </ul>
          <p class="muted small">Vous ne verrez plus son contenu non plus. Les abonnements entre vous sont supprimés. {{ b.name }} ne sera pas prévenu(e). Vous pourrez débloquer à tout moment depuis « Personnes bloquées ».</p>
        </div>
        <footer class="dl-foot">
          <button class="btn btn-flat" (click)="dlg.block.set(null)">Annuler</button>
          <button class="btn btn-primary" [disabled]="blockBusy" (click)="doBlock(b)">Bloquer</button>
        </footer>
      </div>
    </div>
  }

  <!-- Partager -->
  @if (dlg.share(); as s) {
    <div class="modal-overlay" (click)="dlg.share.set(null)">
      <div class="modal sh" (click)="$event.stopPropagation()" role="dialog" aria-labelledby="sh-title">
        <header class="modal-head">
          <h3 id="sh-title">Partager</h3>
          <button class="modal-close" (click)="dlg.share.set(null)" aria-label="Fermer"><app-icon name="close" [size]="20" /></button>
        </header>
        <div class="dl-body">
          @if (auth.isArtisan) {
            <div class="sh-me">
              <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" />
              <div><strong>{{ auth.fullName() }}</strong><small><app-icon name="globe" [size]="12" /> Fil d’actualité</small></div>
            </div>
            <app-mention-input #shareText [big]="true" placeholder="Dites quelque chose à propos de cette publication…" />
            <div class="sh-preview">
              <strong>{{ (s.post.sharedPost?.authorName) || s.post.authorName }}</strong>
              <span>{{ preview(s.post) }}</span>
            </div>
            <div class="sh-row"><button class="btn btn-primary" [disabled]="shareBusy" (click)="shareNow(s)">Partager maintenant</button></div>
            <hr class="divider" />
          }
          <h4 class="sh-title">Envoyer en message</h4>
          <input class="pill-input sh-search" [(ngModel)]="convFilter" placeholder="Rechercher une conversation" />
          <div class="sh-convs">
            @for (c of filteredConvs(); track c.id) {
              <div class="sh-conv">
                <app-avatar [name]="c.otherUserName" [src]="c.otherUserAvatarUrl" [size]="36" />
                <span class="sh-conv-name">{{ c.otherUserName }}</span>
                <button class="btn btn-sm" [class.btn-secondary]="!sent[c.id]" [class.btn-flat]="sent[c.id]"
                        [disabled]="sent[c.id] || c.isBlocked" (click)="sendTo(c, s.post)">
                  {{ sent[c.id] ? 'Envoyé' : 'Envoyer' }}
                </button>
              </div>
            } @empty {
              <p class="muted small">{{ convs.length ? 'Aucune conversation trouvée.' : 'Aucune conversation pour le moment.' }}</p>
            }
          </div>
          <hr class="divider" />
          <button class="dl-option" (click)="copyLink(s.post)">
            <span class="dl-opt-ic"><app-icon name="link" [size]="20" /></span>
            <span><strong>Copier le lien</strong><small>{{ link(s.post) }}</small></span>
          </button>
        </div>
      </div>
    </div>
  }
  `,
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
    .dl-option { display: flex; align-items: center; gap: 12px; width: 100%; border: none; background: none; text-align: left; padding: 8px; border-radius: 8px; cursor: pointer; font: inherit; color: var(--ink); }
    .dl-option:hover { background: var(--hover); }
    .dl-option strong { display: block; font-size: 15px; }
    .dl-option small { display: block; color: var(--muted); font-size: 13px; word-break: break-all; }
    .dl-opt-ic { width: 36px; height: 36px; border-radius: 50%; background: var(--btn-gray); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .dl-list { margin: 6px 0 10px; padding-left: 20px; font-size: 15px; line-height: 1.6; }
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
  reasons(t: ReportTargetType) { return REASONS[t]; }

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
      error: () => { this.reportBusy = false; this.reportError = 'Impossible d’envoyer le signalement. Réessayez.'; }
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
        this.toast.show(`${b.name} est bloqué(e).`);
        b.onDone?.();
      },
      error: () => { this.blockBusy = false; this.toast.show('Le blocage a échoué. Réessayez.'); }
    });
  }

  filteredConvs() {
    const f = this.convFilter.trim().toLowerCase();
    return f ? this.convs.filter(c => c.otherUserName.toLowerCase().includes(f)) : this.convs;
  }

  preview(p: Post) { return plainMentions(p.sharedPost?.description ?? p.description).slice(0, 160); }
  link(p: Post) { return DialogService.postUrl(p.sharedPost?.id ?? p.id); }

  shareNow(s: ShareRequest) {
    this.shareBusy = true;
    const text = this.shareText?.serialize().trim() || undefined;
    this.api.sharePost(s.post.id, text).subscribe({
      next: res => {
        this.shareBusy = false;
        s.onShared?.(res.sharesCount);
        this.dlg.share.set(null);
        this.toast.show('Publication partagée sur votre fil.');
      },
      error: () => { this.shareBusy = false; this.toast.show('Le partage a échoué.'); }
    });
  }

  sendTo(c: Conversation, p: Post) {
    const id = p.sharedPost?.id ?? p.id;
    this.sent[c.id] = true;
    this.api.sendMessage(c.id, '', id, 'post').subscribe({
      error: () => { this.sent[c.id] = false; this.toast.show('Envoi impossible.'); }
    });
  }

  copyLink(p: Post) {
    const url = this.link(p);
    navigator.clipboard?.writeText(url).then(
      () => this.toast.show('Lien copié dans le presse-papiers.'),
      () => this.toast.show(url)
    );
  }
}
