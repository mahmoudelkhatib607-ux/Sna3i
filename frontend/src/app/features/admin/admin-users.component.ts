import { Component, EventEmitter, OnInit, Output, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AdminUser } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

const PAGE = 20;

/** Comptes : recherche, suspension avec motif et réactivation. */
@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [DatePipe, FormsModule, RouterLink, AvatarComponent, IconComponent, I18N],
  template: `
  <h3>{{ 'Comptes' | t }} @if (total !== null) { <span class="muted small">({{ total }})</span> }</h3>
  <form class="au-filters" (ngSubmit)="load()">
    <input name="q" class="au-q" [(ngModel)]="q" [placeholder]="'Nom, e-mail ou téléphone' | t" [attr.aria-label]="'Nom, e-mail ou téléphone' | t" dir="auto" />
    <select name="role" [(ngModel)]="role" (change)="load()" [attr.aria-label]="'Rôle' | t">
      <option value="">{{ 'Tous les rôles' | t }}</option>
      <option value="Artisan">{{ 'Artisans' | t }}</option>
      <option value="Client">{{ 'Clients' | t }}</option>
      <option value="Admin">{{ 'Administrateurs' | t }}</option>
    </select>
    <label class="au-check"><input type="checkbox" name="suspended" [(ngModel)]="suspended" (change)="load()" /> {{ 'Suspendus seulement' | t }}</label>
    <button class="btn btn-secondary btn-sm" type="submit">{{ 'Rechercher' | t }}</button>
  </form>

  @for (u of users; track u.id) {
    <div class="card au" [class.off]="u.isSuspended">
      <div class="au-row">
        <app-avatar [name]="u.fullName" [src]="u.avatarUrl" [size]="40" />
        <div class="au-who">
          <strong>
            @if (isArtisan(u)) { <a [routerLink]="['/artisans', u.id]" target="_blank">{{ u.fullName }}</a> } @else { {{ u.fullName }} }
          </strong>
          @if (u.isSuspended) { <span class="au-badge">{{ 'Suspendu' | t }}</span> }
          <div class="muted small"><bdi>{{ u.email }}</bdi>@if (u.phoneNumber) { · <bdi dir="ltr">{{ u.phoneNumber }}</bdi> }</div>
          <div class="muted small">{{ roles(u) }}@if (u.cityName) { · {{ u.cityName | t }} } · {{ 'inscrit le {date}' | t: { date: (u.createdAt | date:'d MMM y') } }}</div>
        </div>
        @if (u.isSuspended) {
          <button class="btn btn-secondary btn-sm" [disabled]="busy[u.id]" (click)="reactivate(u)"><app-icon name="checkCircle" [size]="16" /> {{ 'Réactiver' | t }}</button>
        } @else if (!isAdmin(u) && target !== u.id) {
          <button class="btn btn-ghost btn-sm" [disabled]="busy[u.id]" (click)="target = u.id; reason = ''">{{ 'Suspendre' | t }}</button>
        }
      </div>
      @if (u.isSuspended && u.suspensionReason) {
        <div class="small au-why">{{ 'Motif :' | t }} <span dir="auto">{{ u.suspensionReason }}</span>
          <span class="muted"> · {{ '{date}, par {name}' | t: { date: (u.suspendedAt | date:'d MMM y, HH:mm'), name: u.suspendedByName } }}</span></div>
      }
      @if (target === u.id) {
        <form class="au-reason" (ngSubmit)="suspend(u)">
          <input name="reason" [(ngModel)]="reason" maxlength="300" dir="auto" [placeholder]="'Motif de la suspension (obligatoire)' | t" [attr.aria-label]="'Motif de la suspension (obligatoire)' | t" />
          <button type="button" class="btn btn-ghost btn-sm" (click)="target = null">{{ 'Annuler' | t }}</button>
          <button type="submit" class="btn btn-primary btn-sm au-danger" [disabled]="busy[u.id] || !reason.trim()">{{ 'Suspendre le compte' | t }}</button>
        </form>
      }
    </div>
  }
  @if (!loading && !users.length) { <p class="muted">{{ 'Aucun compte ne correspond.' | t }}</p> }
  @if (total !== null && users.length < total) {
    <button class="btn btn-secondary btn-sm" [disabled]="loading" (click)="load(true)">{{ (loading ? 'Chargement…' : 'Afficher plus de comptes') | t }}</button>
  }
  `,
  styles: [`
    :host { display: block; margin-top: 28px; }
    .au-filters { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-bottom: 10px; }
    .au-q { flex: 1 1 200px; }
    .au-filters select { flex: 0 1 180px; width: auto; }
    .au-check { display: inline-flex; align-items: center; gap: 6px; margin: 0; font-weight: 400; }
    .au-check input { width: auto; }
    .au { margin-bottom: 8px; padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; }
    .au.off { border-inline-start: 4px solid #E41E3F; }
    .au-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .au-who { flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; }
    .au-badge { font-size: 12px; font-weight: 700; color: #fff; background: #C8102E; border-radius: 4px; padding: 1px 6px; margin-inline-start: 6px; }
    .au-why { background: var(--bg); border-radius: 6px; padding: 6px 10px; }
    .au-reason { display: flex; flex-wrap: wrap; gap: 6px; }
    .au-reason input { flex: 1 1 220px; }
    .au-danger { background: #E41E3F; }
    .au-danger:hover:not(:disabled) { background: #C8102E; }
  `]
})
export class AdminUsersComponent implements OnInit {
  /** Une suspension a changé : les autres listes du back-office peuvent être à relire. */
  @Output() changed = new EventEmitter<void>();
  private api = inject(ApiService);
  private toast = inject(ToastService);

  q = ''; role = ''; suspended = false;
  users: AdminUser[] = [];
  total: number | null = null;
  loading = false;
  target: string | null = null;
  reason = '';
  busy: Record<string, boolean> = {};
  private request?: Subscription;

  ngOnInit() { this.load(); }

  load(more = false) {
    this.request?.unsubscribe();
    this.loading = true;
    this.target = null;
    const skip = more ? this.users.length : 0;
    this.request = this.api.adminUsers({ q: this.q.trim(), role: this.role, suspended: this.suspended, skip, take: PAGE }).subscribe({
      next: p => { this.total = p.total; this.users = more ? [...this.users, ...p.items] : p.items; this.loading = false; },
      error: e => { this.loading = false; this.toast.show(apiError(e, t('Les comptes n’ont pas pu être chargés.'))); }
    });
  }

  isAdmin(u: AdminUser) { return u.roles.includes('Admin'); }
  isArtisan(u: AdminUser) { return u.roles.includes('Artisan'); }
  roles(u: AdminUser) {
    const names: Record<string, string> = { Admin: t('Administrateur'), Artisan: t('Artisan'), Client: t('Client') };
    return u.roles.map(r => names[r] ?? r).join(' · ');
  }

  suspend(u: AdminUser) {
    const reason = this.reason.trim();
    if (!reason) return;
    this.act(u, this.api.adminSuspendUser(u.id, reason), t('Compte suspendu.'));
  }
  reactivate(u: AdminUser) { this.act(u, this.api.adminReactivateUser(u.id), t('Compte réactivé.')); }

  private act(u: AdminUser, call: ReturnType<ApiService['adminReactivateUser']>, done: string) {
    this.busy[u.id] = true;
    call.subscribe({
      next: () => { this.busy[u.id] = false; this.toast.show(done); this.load(); this.changed.emit(); },
      error: e => { this.busy[u.id] = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
