import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AdminReport } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { AuthService } from '../../core/services/auth.service';
import { suspendReasons } from './admin-action-text';
import { Decision, ReasonDialogComponent, suspensionDurations } from './reason-dialog.component';
import { AdminBadgesService } from './admin-badges.service';

interface ReportedReview { id: string; artisanId: string; client: string; rating: number; comment?: string | null; }

/** Signalements ouverts (publications, commentaires, annonces, demandes, stories, comptes) et avis signalés. */
@Component({
  selector: 'app-admin-reports',
  imports: [DatePipe, RouterLink, ReasonDialogComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head"><h1 class="m-hide">{{ 'Signalements' | t }}</h1></header>
  @for (r of reports; track r.id) {
    <div class="card rp">
      <div class="rp-head">
        <span class="rp-type">{{ typeLabel(r.targetType) }}</span>
        <!-- Motif choisi dans une liste fixe (boîte de signalement) : traduit s'il figure au dictionnaire -->
        <strong>{{ r.reason | t }}</strong>
        @if (r.sameTargetCount > 1) { <span class="rp-count">{{ r.sameTargetCount | tn: '{n} signalement' : '{n} signalements' }}</span> }
        <span class="muted small rp-date">{{ r.createdAt | date:'d MMM, HH:mm' }}</span>
      </div>
      <div class="small" [innerHTML]="'Visé : <strong>{target}</strong> · signalé par {reporter}' | thtml: { target: r.targetUserName || '—', reporter: r.reporterName || robot }"></div>
      @if (r.excerpt) { <blockquote class="rp-excerpt" dir="auto">{{ r.excerpt }}</blockquote> }
      @if (r.details) { <div class="small muted">{{ (r.reporterId ? 'Précisions :' : 'Mot repéré :') | t }} <span dir="auto">{{ r.details }}</span></div> }
      <div class="rp-actions">
        @if (r.targetType === 0) { <a class="btn btn-flat btn-sm" [routerLink]="['/publications', r.targetId]" target="_blank">{{ 'Voir la publication' | t }}</a> }
        @if (r.targetType === 3) { <a class="btn btn-flat btn-sm" [routerLink]="['/marketplace', r.targetId]" target="_blank">{{ 'Voir l’annonce' | t }}</a> }
        @if (r.targetType === 1 && r.targetUserId) { <a class="btn btn-flat btn-sm" [routerLink]="['/artisans', r.targetUserId]" target="_blank">{{ 'Voir le profil' | t }}</a> }
        @if (r.targetUserId) { <a class="btn btn-flat btn-sm" [routerLink]="['/admin/utilisateurs', r.targetUserId]">{{ 'Fiche' | t }}</a> }
        <span class="rp-spacer"></span>
        <button class="btn btn-ghost btn-sm" [disabled]="busy[r.id]" (click)="resolve(r, 'dismiss')">{{ 'Rejeter' | t }}</button>
        @if (r.targetType !== 1) {
          <button class="btn btn-secondary btn-sm" [disabled]="busy[r.id]" (click)="resolve(r, 'delete')">{{ 'Supprimer le contenu' | t }}</button>
        }
        @if (r.targetUserId && auth.isAdmin) {
          <button class="btn btn-primary btn-sm rp-danger" [disabled]="busy[r.id]" (click)="aim(r)">{{ 'Suspendre le compte' | t }}</button>
        }
      </div>
    </div>
  }
  @if (loaded && !reports.length) { <p class="muted">{{ 'Aucun signalement en attente.' | t }}</p> }

  @if (target; as r) {
    <app-reason-dialog [heading]="'Suspendre {name}' | t: { name: r.targetUserName }" [hint]="'La personne ne pourra plus se connecter. Son profil et ses publications sont cachés.' | t" [confirmLabel]="'Suspendre le compte' | t"
      [suggestions]="reasons" [durations]="durations" [days]="7" [danger]="true" [busy]="!!busy[r.id]" (confirmed)="suspend(r, $event)" (cancel)="aim(null)" />
  }

  <h2>{{ 'Avis signalés' | t }}</h2>
  @for (r of reported; track r.id) {
    <div class="card" style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
      <div style="flex:1">
        <strong>{{ r.client }}</strong> — {{ r.rating }}/5
        @if (r.comment) { <div class="small muted" dir="auto">{{ r.comment }}</div> }
      </div>
      <a class="btn btn-flat btn-sm" [routerLink]="['/admin/utilisateurs', r.artisanId]">{{ 'Fiche' | t }}</a>
      <button class="btn btn-ghost btn-sm" [disabled]="busy[r.id]" (click)="hide(r)">{{ 'Masquer' | t }}</button>
    </div>
  }
  @if (!reported.length) { <p class="muted">{{ 'Aucun avis signalé.' | t }}</p> }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    h2 { font-size: 20px; margin: 28px 0 10px; }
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
    @media (max-width: 768px) { h2, :host > .muted { padding: 0 12px; } }
  `]
})
export class AdminReportsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private badges = inject(AdminBadgesService);
  reports: AdminReport[] = [];
  reported: ReportedReview[] = [];
  loaded = false;
  readonly auth = inject(AuthService);
  readonly robot = t('YedPro (automatique)');
  readonly reasons = suspendReasons();
  readonly durations = suspensionDurations();
  /** Signalement dont on suspend l'auteur du contenu : la boîte de motif est ouverte. */
  target: AdminReport | null = null;
  busy: Record<string, boolean> = {};

  ngOnInit() { this.refresh(); }
  refresh() {
    this.api.adminReports().subscribe({
      next: r => { this.reports = r; this.loaded = true; },
      error: e => this.toast.show(apiError(e, t('Les signalements n’ont pas pu être chargés.')))
    });
    this.api.adminReportedReviews().subscribe({ next: r => this.reported = r, error: () => {} });
  }
  typeLabel(k: number) { return [t('Publication'), t('Profil'), t('Commentaire'), t('Annonce'), t('Demande de travaux'), t('Story')][k] ?? t('Contenu'); }

  resolve(r: AdminReport, action: 'dismiss' | 'delete') {
    if (action === 'delete' && !confirm(t('Supprimer définitivement ce contenu ?'))) return;
    this.act(r.id, this.api.adminResolveReport(r.id, action), action === 'delete' ? t('Contenu supprimé.') : t('Signalement rejeté.'));
  }
  aim(r: AdminReport | null) { this.target = r; }
  suspend(r: AdminReport, d: Decision) { this.act(r.id, this.api.adminResolveReport(r.id, 'suspend', d.reason, d.days), t('Compte suspendu.')); }
  hide(r: ReportedReview) { this.act(r.id, this.api.adminHideReview(r.id), t('Avis masqué.')); }

  private act(id: string, call: Observable<unknown>, done: string) {
    this.busy[id] = true;
    call.subscribe({
      next: () => { this.busy[id] = false; this.target = null; this.toast.show(done); this.refresh(); this.badges.refresh(); },
      error: e => { this.busy[id] = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
