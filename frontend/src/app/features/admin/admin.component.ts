import { Component, OnInit } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AdminReport, ArtisanCard, VerificationDocument, VerificationQueueItem } from '../../core/models/models';
import { AdminUsersComponent } from './admin-users.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { IS_RTL, t } from '../../core/i18n/i18n';

@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [AdminUsersComponent, DatePipe, FormsModule, RouterLink, IconComponent, AvatarComponent, I18N],
  template: `
  <div class="container">
    <h2>{{ 'Back-office' | t }}</h2>

    @if (stats) {
      <div class="stats">
        <div class="stat"><div class="n">{{ stats.users }}</div><div class="l">{{ 'Utilisateurs' | t }}</div></div>
        <div class="stat"><div class="n">{{ stats.artisans }}</div><div class="l">{{ 'Artisans' | t }}</div></div>
        <div class="stat"><div class="n">{{ stats.verified }}</div><div class="l">{{ 'Vérifiés' | t }}</div></div>
        <div class="stat"><div class="n">{{ stats.posts }}</div><div class="l">{{ 'Publications' | t }}</div></div>
        <div class="stat"><div class="n">{{ stats.quotes }}</div><div class="l">{{ 'Devis' | t }}</div></div>
        <div class="stat"><div class="n">{{ stats.acceptedQuotes }}</div><div class="l">{{ 'Devis acceptés' | t }}</div></div>
        <div class="stat"><div class="n">{{ stats.reviews }}</div><div class="l">{{ 'Avis' | t }}</div></div>
        <div class="stat" [class.alert]="stats.openReports"><div class="n">{{ stats.openReports ?? 0 }}</div><div class="l">{{ 'Signalements ouverts' | t }}</div></div>
        <div class="stat" [class.alert]="stats.pendingVerifications"><div class="n">{{ stats.pendingVerifications ?? 0 }}</div><div class="l">{{ 'Vérifications à traiter' | t }}</div></div>
        <div class="stat"><div class="n">{{ stats.openJobRequests ?? 0 }}</div><div class="l">{{ 'Demandes de travaux ouvertes' | t }}</div></div>
        <div class="stat"><div class="n">{{ stats.upcomingAppointments ?? 0 }}</div><div class="l">{{ 'Rendez-vous à venir' | t }}</div></div>
      </div>
    }

    <h3>{{ 'Signalements' | t }}</h3>
    @for (r of reports; track r.id) {
      <div class="card rp">
        <div class="rp-head">
          <span class="rp-type">{{ typeLabel(r.targetType) }}</span>
          <!-- Motif choisi dans une liste fixe (boîte de signalement) : traduit s'il figure au dictionnaire -->
          <strong>{{ r.reason | t }}</strong>
          @if (r.sameTargetCount > 1) { <span class="rp-count">{{ r.sameTargetCount | tn: '{n} signalement' : '{n} signalements' }}</span> }
          <span class="muted small rp-date">{{ r.createdAt | date:'d MMM, HH:mm' }}</span>
        </div>
        <div class="small" [innerHTML]="'Visé : <strong>{target}</strong> · signalé par {reporter}' | thtml: { target: r.targetUserName || '—', reporter: r.reporterName }"></div>
        @if (r.excerpt) { <blockquote class="rp-excerpt" dir="auto">{{ r.excerpt }}</blockquote> }
        @if (r.details) { <div class="small muted">{{ 'Précisions :' | t }} <span dir="auto">{{ r.details }}</span></div> }
        <div class="rp-actions">
          @if (r.targetType === 0) { <a class="btn btn-flat btn-sm" [routerLink]="['/publications', r.targetId]" target="_blank">{{ 'Voir la publication' | t }}</a> }
          @if (r.targetType === 3) { <a class="btn btn-flat btn-sm" [routerLink]="['/marketplace', r.targetId]" target="_blank">{{ 'Voir l’annonce' | t }}</a> }
          @if (r.targetType === 1 && r.targetUserId) { <a class="btn btn-flat btn-sm" [routerLink]="['/artisans', r.targetUserId]" target="_blank">{{ 'Voir le profil' | t }}</a> }
          <span class="rp-spacer"></span>
          <button class="btn btn-ghost btn-sm" [disabled]="busy[r.id]" (click)="resolve(r, 'dismiss')">{{ 'Rejeter' | t }}</button>
          @if (r.targetType !== 1) {
            <button class="btn btn-secondary btn-sm" [disabled]="busy[r.id]" (click)="resolve(r, 'delete')">{{ 'Supprimer le contenu' | t }}</button>
          }
          @if (r.targetUserId) {
            <button class="btn btn-primary btn-sm rp-danger" [disabled]="busy[r.id]" (click)="resolve(r, 'suspend')">{{ 'Suspendre le compte' | t }}</button>
          }
        </div>
      </div>
    }
    @if (!reports.length) { <p class="muted">{{ 'Aucun signalement en attente.' | t }}</p> }

    <h3 style="margin-top:28px">{{ 'File de vérification' | t }}</h3>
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
    @if (!queue.length) { <p class="muted">{{ 'Aucune demande de vérification en attente.' | t }}</p> }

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
          <button class="btn btn-secondary btn-sm" (click)="verify(a)">{{ 'Vérifier ✓' | t }}</button>
        </div>
      }
      @if (pending.length > othersShown) {
        <button class="btn btn-secondary btn-sm" (click)="othersShown = othersShown + 50">{{ 'Afficher 50 de plus ({n} restants)' | t: { n: pending.length - othersShown } }}</button>
      }
      @if (!pending.length) { <p class="muted">{{ 'Aucun artisan en attente.' | t }}</p> }
      }
    </details>

    <app-admin-users (changed)="refresh()" />

    <h3 style="margin-top:28px">{{ 'Avis signalés' | t }}</h3>
    @for (r of reported; track r.id) {
      <div class="card" style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
        <div style="flex:1">
          <strong>{{ r.client }}</strong> — {{ r.rating }}/5
          @if (r.comment) { <div class="small muted" dir="auto">{{ r.comment }}</div> }
        </div>
        <button class="btn btn-ghost btn-sm" (click)="hide(r)">{{ 'Masquer' | t }}</button>
      </div>
    }
    @if (!reported.length) { <p class="muted">{{ 'Aucun avis signalé.' | t }}</p> }
  </div>
  `,
  styles: [`
    .stats { display:grid;grid-template-columns:repeat(auto-fit,minmax(120px,1fr));gap:12px;margin-bottom:24px; }
    .stat { background:#fff;border-radius:8px;box-shadow:var(--shadow);padding:16px;text-align:center; }
    .stat .n { font-size:26px;font-weight:700;color:var(--blue); }
    .stat .l { font-size:12px;color:var(--muted); }
    .stat.alert .n { color:#E41E3F; }
    .rp { margin-bottom: 10px; padding: 12px 16px; display: flex; flex-direction: column; gap: 6px; }
    .rp-head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    .rp-type { font-size: 12px; font-weight: 700; text-transform: uppercase; color: var(--muted); background: var(--btn-gray); border-radius: 4px; padding: 2px 6px; }
    .rp-count { font-size: 12px; font-weight: 700; color: #E41E3F; }
    .rp-date { margin-inline-start: auto; }
    .rp-excerpt { margin: 0; padding: 8px 12px; background: var(--bg); border-inline-start: 3px solid var(--line); border-radius: 4px; font-size: 14px; white-space: pre-wrap; }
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
  `]
})
export class AdminComponent implements OnInit {
  stats: any; pending: ArtisanCard[] = []; reported: any[] = []; reports: AdminReport[] = [];
  queue: VerificationQueueItem[] = [];
  othersOpen = false;
  othersShown = 50;
  rejectFor: string | null = null;
  rejectNote = '';
  readonly docTypes = [{ type: 0, label: t('CIN recto') }, { type: 1, label: t('CIN verso') }, { type: 2, label: t('Patente') }];
  readonly docStatus = [t('à contrôler'), t('validée'), t('refusée')];
  busy: Record<string, boolean> = {};
  constructor(private api: ApiService) {}
  ngOnInit() { this.refresh(); }
  refresh() {
    this.api.adminStats().subscribe(s => this.stats = s);
    this.api.adminPending().subscribe(p => this.pending = p);
    this.api.adminReportedReviews().subscribe(r => this.reported = r);
    this.api.adminReports().subscribe(r => this.reports = r);
    this.api.adminVerifications().subscribe(q => this.queue = q);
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
  verifyQ(v: VerificationQueueItem) {
    this.busy[v.userId] = true;
    this.api.adminVerify(v.userId).subscribe({ next: () => { this.busy[v.userId] = false; this.refresh(); }, error: () => this.busy[v.userId] = false });
  }
  reject(v: VerificationQueueItem) {
    this.busy[v.userId] = true;
    this.api.adminRejectVerification(v.userId, this.rejectNote.trim()).subscribe({
      next: () => { this.busy[v.userId] = false; this.rejectFor = null; this.refresh(); },
      error: () => this.busy[v.userId] = false
    });
  }
  typeLabel(k: number) { return [t('Publication'), t('Profil'), t('Commentaire'), t('Annonce')][k] ?? t('Contenu'); }
  /** Numéro de téléphone : garde son ordre de gauche à droite dans une page en arabe. */
  ltr(s: string) { return IS_RTL ? '\u2066' + s + '\u2069' : s; }
  resolve(r: AdminReport, action: 'dismiss' | 'delete' | 'suspend') {
    const msg = action === 'suspend' ? t('Suspendre le compte de {name} ?', { name: r.targetUserName })
      : action === 'delete' ? t('Supprimer définitivement ce contenu ?') : null;
    if (msg && !confirm(msg)) return;
    this.busy[r.id] = true;
    this.api.adminResolveReport(r.id, action).subscribe({
      next: () => this.refresh(),
      error: () => this.busy[r.id] = false
    });
  }
  verify(a: ArtisanCard) { this.api.adminVerify(a.userId).subscribe(() => this.refresh()); }
  hide(r: any) { this.api.adminHideReview(r.id).subscribe(() => this.refresh()); }
}
