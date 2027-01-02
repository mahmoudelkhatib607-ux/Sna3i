import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ArtisanCard, VerificationDocument, VerificationQueueItem } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { ToastService } from '../../shared/toast.service';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { IS_RTL, t } from '../../core/i18n/i18n';
import { AdminBadgesService } from './admin-badges.service';

/** Vérification des artisans : pièces à contrôler, badge attribué ou refusé. */
@Component({
  selector: 'app-admin-verifications',
  imports: [DatePipe, FormsModule, RouterLink, IconComponent, AvatarComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head"><div><h1 class="m-hide">{{ 'Vérifications' | t }}</h1></div></header>
  <p class="small muted vq-intro">{{ 'Artisans ayant confirmé leur téléphone ou déposé des pièces. Contrôlez que le nom de la CIN correspond au profil et que la patente est lisible.' | t }}</p>
  @for (v of queue; track v.userId) {
    <div class="card vq">
      <div class="vq-head">
        <app-avatar [name]="v.fullName" [src]="v.avatarUrl" [size]="40" />
        <div class="vq-id">
          <a [routerLink]="['/artisans', v.userId]" target="_blank"><strong>{{ v.fullName }}</strong></a>
          <span class="muted small"> — {{ v.cityName ? (v.cityName | t) : ('ville inconnue' | t) }} · {{ 'inscrit le {date}' | t: { date: (v.createdAt | date:'d MMM y') } }}</span>
          <div class="chip-row vq-trades">@for (tr of v.trades; track tr) { <span class="badge badge-trade">{{ tr | t }}</span> }</div>
        </div>
      </div>
      <div class="vq-checks">
        <span class="vq-check" [class.ok]="v.phoneConfirmed">
          <app-icon [name]="v.phoneConfirmed ? 'checkCircle' : 'dismissCircle'" [size]="16" />
          {{ (v.phoneConfirmed ? 'Téléphone confirmé' : 'Téléphone non confirmé') | t }}@if (v.phoneNumber) { <span class="muted"> · {{ ltr(v.phoneNumber) }}</span> }
        </span>
        @for (k of docTypes; track k.type) {
          @let d = docOf(v, k.type);
          <span class="vq-check" [class.ok]="d?.status === 1" [class.wait]="d?.status === 0" [class.ko]="d?.status === 2">
            <app-icon [name]="!d ? 'dismissCircle' : d.status === 1 ? 'checkCircle' : d.status === 0 ? 'hourglass' : 'dismissCircle'" [size]="16" />
            {{ '{label} : {value}' | t: { label: k.label, value: d ? docStatus[d.status] : ('absente' | t) } }}
            @if (d) { <button class="btn btn-flat btn-sm vq-view" (click)="viewDoc(d)"><app-icon name="eye" [size]="14" /> {{ 'Voir' | t }}</button> }
          </span>
        }
      </div>
      @if (rejectFor === v.userId) {
        <div class="vq-reject">
          <input dir="auto" [(ngModel)]="rejectNote" maxlength="300" [placeholder]="'Motif communiqué à l’artisan (ex. : CIN illisible, nom différent du profil)' | t" />
          <button class="btn btn-ghost btn-sm" (click)="rejectFor = null">{{ 'Annuler' | t }}</button>
          <button class="btn btn-primary btn-sm rp-danger" [disabled]="busy[v.userId]" (click)="reject(v)">{{ 'Refuser' | t }}</button>
        </div>
      } @else {
        <div class="rp-actions">
          <span class="rp-spacer"></span>
          <button class="btn btn-ghost btn-sm" [disabled]="busy[v.userId] || !hasPending(v)" (click)="rejectFor = v.userId; rejectNote = ''">{{ 'Refuser les pièces' | t }}</button>
          <button class="btn btn-primary btn-sm" [disabled]="busy[v.userId]" (click)="verifyQ(v)"><app-icon name="checkCircle" [size]="16" /> {{ 'Valider et attribuer le badge' | t }}</button>
        </div>
      }
    </div>
  }
  @if (loaded && !queue.length) { <p class="muted">{{ 'Aucune demande de vérification en attente.' | t }}</p> }

  <details class="vq-others" (toggle)="othersOpen = $any($event.target).open">
    <summary>{{ 'Autres artisans non vérifiés ({n}) — validation manuelle sans pièces' | t: { n: pending.length } }}</summary>
    <!-- Rendu seulement à l'ouverture, par tranches de 50 : la liste peut compter des milliers d'artisans. -->
    @if (othersOpen) {
    @for (a of pending.slice(0, othersShown); track a.userId) {
      <div class="card" style="display:flex;align-items:center;gap:12px;margin:8px 0">
        <div style="flex:1">
          <strong>{{ a.fullName }}</strong> <span class="muted small">— {{ a.cityName | t }}</span>
          <div class="chip-row" style="margin-top:4px">
            @for (tr of a.trades; track tr) { <span class="badge badge-trade">{{ tr | t }}</span> }
          </div>
        </div>
        <button class="btn btn-secondary btn-sm" [disabled]="busy[a.userId]" (click)="verify(a)">{{ 'Vérifier ✓' | t }}</button>
      </div>
    }
    @if (pending.length > othersShown) {
      <button class="btn btn-secondary btn-sm" (click)="othersShown = othersShown + 50">{{ 'Afficher 50 de plus ({n} restants)' | t: { n: pending.length - othersShown } }}</button>
    }
    @if (!pending.length) { <p class="muted">{{ 'Aucun artisan en attente.' | t }}</p> }
    }
  </details>

  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .rp-actions { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .rp-spacer { flex: 1; }
    .rp-danger { background: #E41E3F; }
    .rp-danger:hover:not(:disabled) { background: #C8102E; }
    .vq-intro { margin: -6px 0 10px; }
    .vq { margin-bottom: 10px; padding: 12px 16px; display: flex; flex-direction: column; gap: 10px; }
    .vq-head { display: flex; gap: 10px; align-items: flex-start; }
    .vq-id { flex: 1; min-width: 0; }
    .vq-trades { margin-top: 4px; }
    .vq-checks { display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
    .vq-check { display: flex; align-items: center; gap: 6px; color: #B3261E; }
    .vq-check.ok { color: #1E7B34; }
    .vq-check.wait { color: #8A5A00; }
    .vq-check.ko { color: #B3261E; }
    .vq-view { margin-inline-start: 4px; padding: 2px 8px; }
    .vq-reject { display: flex; gap: 6px; align-items: center; }
    .vq-reject input { flex: 1; }
    .vq-others { margin-top: 12px; }
    .vq-others summary { cursor: pointer; color: var(--muted); font-size: 14px; padding: 6px 0; }
    @media (max-width: 768px) { .vq-intro, .vq-others, :host > .muted { padding: 0 12px; } .vq-reject { flex-wrap: wrap; } .vq-reject input { flex: 1 1 100%; } }
  `]
})
export class AdminVerificationsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private badges = inject(AdminBadgesService);
  pending: ArtisanCard[] = [];
  queue: VerificationQueueItem[] = [];
  loaded = false;
  othersOpen = false;
  othersShown = 50;
  rejectFor: string | null = null;
  rejectNote = '';
  readonly docTypes = [{ type: 0, label: t('CIN recto') }, { type: 1, label: t('CIN verso') }, { type: 2, label: t('Patente') }];
  readonly docStatus = [t('à contrôler'), t('validée'), t('refusée')];
  busy: Record<string, boolean> = {};

  ngOnInit() { this.refresh(); }
  refresh() {
    this.api.adminVerifications().subscribe({
      next: q => { this.queue = q; this.loaded = true; },
      error: e => this.toast.show(apiError(e, t('Les vérifications n’ont pas pu être chargées.')))
    });
    this.api.adminPending().subscribe({ next: p => this.pending = p, error: () => {} });
  }
  docOf(v: VerificationQueueItem, type: number) { return v.documents.find(d => d.type === type) ?? null; }
  hasPending(v: VerificationQueueItem) { return v.documents.some(d => d.status === 0); }
  /** Pièce privée : récupérée avec le jeton admin puis ouverte depuis une URL blob. */
  viewDoc(d: VerificationDocument) {
    const win = window.open('', '_blank');
    this.api.verificationDocFile(d.id).subscribe({
      next: blob => {
        const url = URL.createObjectURL(blob);
        if (win) win.location.href = url; else window.location.href = url;
        setTimeout(() => URL.revokeObjectURL(url), 60_000);
      },
      error: () => win?.close()
    });
  }
  verifyQ(v: VerificationQueueItem) { this.act(v.userId, this.api.adminVerify(v.userId), t('Badge vérifié attribué.')); }
  verify(a: ArtisanCard) { this.act(a.userId, this.api.adminVerify(a.userId), t('Badge vérifié attribué.')); }
  reject(v: VerificationQueueItem) {
    this.act(v.userId, this.api.adminRejectVerification(v.userId, this.rejectNote.trim()), t('Vérification refusée.'));
    this.rejectFor = null;
  }
  /** Numéro de téléphone : garde son ordre de gauche à droite dans une page en arabe. */
  ltr(s: string) { return IS_RTL ? '\u2066' + s + '\u2069' : s; }

  private act(id: string, call: Observable<unknown>, done: string) {
    this.busy[id] = true;
    call.subscribe({
      next: () => { this.busy[id] = false; this.toast.show(done); this.refresh(); this.badges.refresh(); },
      error: e => { this.busy[id] = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
