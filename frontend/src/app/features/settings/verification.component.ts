import { Component, OnDestroy, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../../core/services/api.service';
import { DocumentType, VerificationDocument, VerificationStatus } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { environment } from '../../../environments/environment';
import { I18N } from '../../core/i18n/i18n.pipes';
import { IS_RTL, num, t } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';

/** Pièces demandées (libellés traduits à l'appel, une fois le dictionnaire chargé). */
const DOC_SLOTS = (): { type: DocumentType; label: string; hint: string }[] => [
  { type: 0, label: t('CIN — recto'), hint: t('Photo nette, les quatre coins visibles') },
  { type: 1, label: t('CIN — verso'), hint: t('Photo nette, les quatre coins visibles') },
  { type: 2, label: t('Patente ou registre'), hint: t('Document officiel de votre activité (PDF ou photo)') }
];

/** Vérifier mon compte : téléphone par SMS, pièces justificatives (artisans), état de l'examen. */
@Component({
  selector: 'app-verification',
  imports: [FormsModule, DatePipe, IconComponent, I18N],
  template: `
  <div class="vf">
    <header class="vf-head">
      <h1 class="m-hide"><span class="vf-ic"><app-icon name="shield" [size]="22" /></span> {{ 'Vérification du compte' | t }}</h1>
      <p class="muted">{{ 'Un compte vérifié inspire confiance : le badge apparaît sur votre profil et vos publications.' | t }}</p>
    </header>

    @if (st; as st) {
      @if (st.isArtisan) {
        <div class="card vf-banner" [class.ok]="st.isVerified">
          <app-icon [name]="st.isVerified ? 'checkCircle' : (pendingDocs ? 'hourglass' : 'info')" [size]="24" />
          <div>
            <strong>{{ st.isVerified ? ('Votre profil est vérifié' | t) : pendingDocs ? ('Dossier en cours d’examen' | t) : ('Profil non vérifié' | t) }}</strong>
            <span>{{ st.isVerified ? ('Le badge de vérification est affiché sur votre profil.' | t)
              : pendingDocs ? ('L’équipe YedPro examine vos pièces, généralement sous 48 h. Vous serez notifié.' | t)
              : ('Confirmez votre téléphone et déposez vos pièces pour demander le badge.' | t) }}</span>
          </div>
        </div>
      }

      <!-- 1. Téléphone -->
      <section class="card vf-step">
        <h2><span class="vf-n" [class.done]="st.phoneConfirmed">@if (st.phoneConfirmed) { <app-icon name="check" [size]="14" /> } @else { 1 }</span> {{ 'Téléphone' | t }}</h2>
        @if (st.phoneConfirmed && !changingPhone) {
          <p class="vf-ok"><app-icon name="phoneCheck" [size]="18" /> {{ '{phone} est confirmé.' | t: { phone: pretty(st.phoneNumber) } }}</p>
          <button class="btn btn-ghost btn-sm" (click)="changingPhone = true; codeSent = false">{{ 'Changer de numéro' | t }}</button>
        } @else {
          <p class="muted small">{{ 'Nous envoyons un code à 6 chiffres par SMS. Numéros tunisiens uniquement.' | t }}</p>
          <!-- Indicatif à gauche du numéro, comme il s'écrit, y compris en arabe -->
          <div class="vf-phone" dir="ltr">
            <span class="vf-prefix">+216</span>
            <input type="tel" inputmode="numeric" [(ngModel)]="phone" placeholder="22 123 456" maxlength="16" [attr.aria-label]="'Numéro de téléphone' | t" [disabled]="codeSent" />
            @if (!codeSent) {
              <button class="btn btn-primary" [disabled]="busy || phone.replace(spaces, '').length < 8" (click)="sendCode()">{{ 'Recevoir un code' | t }}</button>
            } @else {
              <button class="btn btn-flat btn-sm" (click)="codeSent = false; code = ''">{{ 'Modifier' | t }}</button>
            }
          </div>
          @if (codeSent) {
            <div class="vf-code">
              <input inputmode="numeric" autocomplete="one-time-code" [(ngModel)]="code" maxlength="6" [placeholder]="'Code à 6 chiffres' | t" [attr.aria-label]="'Code reçu par SMS' | t" />
              <button class="btn btn-primary" [disabled]="busy || code.length !== 6" (click)="verifyCode()">{{ 'Valider' | t }}</button>
              <button class="btn btn-flat btn-sm" [disabled]="cooldown > 0 || busy" (click)="sendCode()">
                {{ cooldown > 0 ? ('Renvoyer ({n} s)' | t: { n: cooldown }) : ('Renvoyer le code' | t) }}
              </button>
            </div>
            @if (devHint) { <p class="vf-dev"><app-icon name="info" [size]="14" /> {{ 'Mode développement : aucun SMS réel n’est envoyé, le code est écrit dans' | t }} <code>backend/YedPro.Api/App_Data/sms</code> {{ 'et dans les logs de l’API.' | t }}</p> }
          }
          @if (phoneError) { <p class="error" role="alert">{{ phoneError }}</p> }
        }
      </section>

      <!-- 2. Pièces (artisans) -->
      @if (st.isArtisan) {
        <section class="card vf-step">
          <h2><span class="vf-n" [class.done]="docsComplete">@if (docsComplete) { <app-icon name="check" [size]="14" /> } @else { 2 }</span> {{ 'Pièces justificatives' | t }}</h2>
          <p class="vf-private"><app-icon name="lock" [size]="16" /> {{ 'Stockage privé : seule l’équipe de vérification peut consulter ces fichiers. Ils ne sont jamais affichés sur votre profil.' | t }}</p>
          @for (slot of slots; track slot.type) {
            @let doc = docOf(slot.type);
            <div class="vf-doc">
              <span class="vf-doc-ic" [class.ok]="doc?.status === 1" [class.ko]="doc?.status === 2" [class.wait]="doc?.status === 0">
                <app-icon [name]="doc?.status === 1 ? 'checkCircle' : doc?.status === 2 ? 'dismissCircle' : doc ? 'hourglass' : 'idCard'" [size]="22" />
              </span>
              <div class="vf-doc-body">
                <strong>{{ slot.label }}</strong>
                @if (doc) {
                  <span class="small">{{ doc.originalName }} · {{ size(doc.size) }} · {{ doc.uploadedAt | date:'d MMM y' }}</span>
                  <span class="small vf-doc-status" [class.ok]="doc.status === 1" [class.ko]="doc.status === 2">
                    {{ doc.status === 0 ? ('En attente d’examen' | t) : doc.status === 1 ? ('Validée' | t) : ('Refusée' | t) }}{{ doc.reviewNote ? ' — ' + doc.reviewNote : '' }}
                  </span>
                } @else {
                  <span class="small muted">{{ slot.hint }}</span>
                }
              </div>
              <div class="vf-doc-acts">
                @if (doc) { <button class="btn btn-ghost btn-sm" (click)="view(doc)">{{ 'Voir' | t }}</button> }
                @if (doc?.status !== 1) {
                  <label class="btn btn-secondary btn-sm vf-upload" [class.disabled]="uploading[slot.type]">
                    {{ uploading[slot.type] ? ('Envoi…' | t) : doc ? ('Remplacer' | t) : ('Déposer' | t) }}
                    <input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" hidden (change)="upload($event, slot.type)" [disabled]="uploading[slot.type]" />
                  </label>
                }
                @if (doc && doc.status !== 1) {
                  <button class="icon-btn-plain" (click)="remove(doc)" [attr.aria-label]="'Retirer la pièce' | t"><app-icon name="trash" [size]="16" /></button>
                }
              </div>
            </div>
          }
          @if (docError) { <p class="error" role="alert">{{ docError }}</p> }
          <p class="muted small">{{ 'JPG, PNG, WEBP ou PDF · 8 Mo maximum par fichier.' | t }}</p>
        </section>
      }
    } @else {
      <p class="muted">{{ 'Chargement…' | t }}</p>
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .vf { max-width: 680px; margin: 20px auto 40px; padding: 0 12px; }
    .vf-head h1 { display: flex; align-items: center; gap: 10px; font-size: 24px; margin: 0 0 4px; }
    .vf-head p { margin: 0 0 16px; }
    .vf-ic { width: 40px; height: 40px; border-radius: 50%; background: var(--blue); color: #fff; display: inline-flex; align-items: center; justify-content: center; }
    .vf-banner { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; border-inline-start: 4px solid #F7B928; }
    .vf-banner.ok { border-inline-start-color: #31A24C; }
    .vf-banner.ok app-icon { color: #1E7B34; }
    .vf-banner div { display: flex; flex-direction: column; }
    .vf-banner span { color: var(--muted); font-size: 14px; }
    .vf-step { margin-bottom: 16px; padding: 16px; }
    .vf-step h2 { display: flex; align-items: center; gap: 10px; font-size: 18px; margin: 0 0 8px; }
    .vf-n { width: 26px; height: 26px; border-radius: 50%; background: var(--btn-gray); font-size: 14px; display: inline-flex; align-items: center; justify-content: center; }
    .vf-n.done { background: #31A24C; color: #fff; }
    .vf-ok { display: flex; align-items: center; gap: 6px; color: #1E7B34; font-weight: 600; }
    .vf-phone, .vf-code { display: flex; align-items: center; gap: 8px; margin-top: 8px; flex-wrap: wrap; }
    .vf-prefix { height: 40px; display: inline-flex; align-items: center; padding: 0 10px; background: var(--bg); border-radius: 6px; font-weight: 600; }
    .vf-phone input { flex: 1; min-width: 160px; height: 40px; }
    .vf-code input { width: 180px; height: 40px; letter-spacing: 4px; font-size: 18px; text-align: center; }
    .vf-dev { display: flex; align-items: flex-start; gap: 6px; font-size: 12.5px; color: #8A5A00; background: #FFF8E6; border-radius: 6px; padding: 6px 8px; margin: 10px 0 0; }
    .vf-dev code { font-size: 12px; }
    .vf-private { display: flex; align-items: center; gap: 6px; font-size: 13.5px; color: var(--muted); background: var(--bg); border-radius: 8px; padding: 8px 10px; }
    .vf-doc { display: flex; align-items: center; gap: 12px; padding: 12px 0; border-top: 1px solid var(--line-soft); }
    .vf-doc-ic { width: 40px; height: 40px; border-radius: 50%; background: var(--btn-gray); color: var(--muted); display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .vf-doc-ic.ok { background: #E3F4E8; color: #1E7B34; }
    .vf-doc-ic.ko { background: #FDE7EA; color: #C4122F; }
    .vf-doc-ic.wait { background: #FFF4DF; color: #A35F00; }
    .vf-doc-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
    .vf-doc-body .small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .vf-doc-status { color: #A35F00; }
    .vf-doc-status.ok { color: #1E7B34; }
    .vf-doc-status.ko { color: #C4122F; white-space: normal !important; }
    .vf-doc-acts { display: flex; align-items: center; gap: 6px; }
    .vf-upload { margin: 0; }
    .vf-upload.disabled { opacity: .5; pointer-events: none; }
    @media (max-width: 560px) { .vf-doc { flex-wrap: wrap; } .vf-doc-acts { width: 100%; justify-content: flex-end; } }
    @media (max-width: 768px) {
      .vf { margin: 0; padding: 0; }
      .vf-head p { margin: 12px; }
      .vf-banner, .vf-step { margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); padding: 14px 12px; }
    }
  `]
})
export class VerificationComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly slots = DOC_SLOTS();
  /** Indication « mode développement » seulement quand l'API tourne en local. */
  readonly devHint = /\/\/(localhost|127\.0\.0\.1)[:/]/.test(environment.apiUrl);
  readonly spaces = /\D/g;

  st: VerificationStatus | null = null;
  phone = '';
  code = '';
  codeSent = false;
  changingPhone = false;
  cooldown = 0;
  busy = false;
  phoneError = '';
  docError = '';
  uploading: Record<number, boolean> = {};
  private timer?: ReturnType<typeof setInterval>;

  get pendingDocs() { return !!this.st?.documents.some(d => d.status === 0); }
  get docsComplete() { return this.slots.every(s => this.st?.documents.some(d => d.type === s.type && d.status !== 2)); }

  ngOnInit() { this.refresh(); }
  ngOnDestroy() { clearInterval(this.timer); }

  private refresh() { this.api.verificationStatus().subscribe(s => this.st = s); }

  docOf(type: DocumentType) { return this.st?.documents.find(d => d.type === type) ?? null; }
  size(b: number) {
    return b > 1024 * 1024
      ? t('{n} Mo', { n: num(b / 1024 / 1024, { minimumFractionDigits: 1, maximumFractionDigits: 1, useGrouping: false }) })
      : t('{n} Ko', { n: num(Math.ceil(b / 1024), { useGrouping: false }) });
  }
  /** « +216 22 123 456 », isolé de gauche à droite dans une page en arabe. */
  pretty(p?: string | null) {
    const s = p ? p.replace(/^\+216(\d{2})(\d{3})(\d{3})$/, '+216 $1 $2 $3') : '';
    return s && IS_RTL ? '\u2066' + s + '\u2069' : s;
  }

  sendCode() {
    this.busy = true;
    this.phoneError = '';
    this.api.sendPhoneCode(this.phone).subscribe({
      next: () => {
        this.busy = false;
        this.codeSent = true;
        this.cooldown = 60;
        clearInterval(this.timer);
        this.timer = setInterval(() => { if (--this.cooldown <= 0) clearInterval(this.timer); }, 1000);
      },
      error: (e: HttpErrorResponse) => { this.busy = false; this.phoneError = apiError(e, t('Envoi impossible.')); }
    });
  }

  verifyCode() {
    this.busy = true;
    this.phoneError = '';
    this.api.verifyPhone(this.phone, this.code).subscribe({
      next: () => {
        this.busy = false;
        this.codeSent = false;
        this.changingPhone = false;
        this.code = '';
        this.toast.show(t('Numéro confirmé.'));
        this.refresh();
      },
      error: (e: HttpErrorResponse) => { this.busy = false; this.phoneError = apiError(e, t('Code incorrect.')); }
    });
  }

  upload(ev: Event, type: DocumentType) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) { this.docError = t('Fichier trop volumineux (8 Mo maximum).'); return; }
    this.docError = '';
    this.uploading[type] = true;
    this.api.uploadVerificationDoc(file, type).subscribe({
      next: d => {
        this.uploading[type] = false;
        if (this.st) this.st = { ...this.st, documents: [...this.st.documents.filter(x => x.type !== type || x.status === 1), d] };
        this.toast.show(t('Pièce déposée. Elle sera examinée par l’équipe YedPro.'));
      },
      error: (e: HttpErrorResponse) => { this.uploading[type] = false; this.docError = apiError(e, t('Dépôt impossible.')); }
    });
  }

  remove(doc: VerificationDocument) {
    this.api.deleteVerificationDoc(doc.id).subscribe(() => {
      if (this.st) this.st = { ...this.st, documents: this.st.documents.filter(d => d.id !== doc.id) };
    });
  }

  /** Le fichier est privé : récupéré avec le jeton, puis ouvert depuis une URL blob locale. */
  view(doc: VerificationDocument) {
    const win = window.open('', '_blank');
    this.api.verificationDocFile(doc.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        if (win) win.location.href = url; else window.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: e => { win?.close(); this.docError = apiError(e, t('Fichier introuvable.')); }
    });
  }

}
