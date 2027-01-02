import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ReferenceService } from '../../core/services/reference.service';
import { AdminUserRow, City, Trade } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { list, num, t } from '../../core/i18n/i18n';
import { AdminBadgesService } from './admin-badges.service';
import { suspendReasons } from './admin-action-text';
import { ExportButtonComponent } from './export-button.component';
import { Decision, ReasonDialogComponent, suspensionDurations } from './reason-dialog.component';
import { ARTISAN_ONLY, FILTER_KEYS, UserFilter, moreChoices, noFilters, roleChoice, sortChoice, statusChoice } from './admin-users-filters';

const PAGE = 20;

/** Comptes : recherche, filtres (gardés dans l'adresse), suspension avec motif et réactivation. */
@Component({
  selector: 'app-admin-users',
  imports: [DatePipe, FormsModule, RouterLink, AvatarComponent, IconComponent, ExportButtonComponent, ReasonDialogComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head"><div><h1 class="m-hide">{{ 'Utilisateurs' | t }}</h1><p aria-live="polite">@if (total !== null) { {{ total | tn: '{n} compte' : '{n} comptes' : { n: n(total) } }} }&nbsp;</p></div>
    <app-export-button class="a-end" kind="users" [label]="'Exporter en Excel' | t" [filters]="exported" /></header>
  <form class="card fl" (ngSubmit)="apply()">
    <div class="fl-top">
      <input name="q" class="fl-q" [(ngModel)]="f.q" [placeholder]="'Nom, e-mail ou téléphone' | t" [attr.aria-label]="'Nom, e-mail ou téléphone' | t" dir="auto" />
      <button class="btn btn-secondary" type="submit"><app-icon name="search" [size]="16" /> {{ 'Rechercher' | t }}</button>
      <button class="btn btn-ghost fl-phone" type="button" [attr.aria-expanded]="open" (click)="toggle()"><app-icon name="filter" [size]="18" /> {{ 'Filtres' | t }}@if (count) { ({{ count }}) }</button>
    </div>
    <div class="fl-body" [class.open]="open">
      <div class="fl-grid">
        <label><span>{{ role.label }}</span><select name="role" [(ngModel)]="f.role" (ngModelChange)="roleChanged()">
          <option value="">{{ role.any }}</option>@for (o of role.options; track o.value) { <option [value]="o.value">{{ o.label }}</option> }</select></label>
        <label><span>{{ 'Gouvernorat' | t }}</span><select name="governorate" [(ngModel)]="f.governorate" (ngModelChange)="governorateChanged()">
          <option value="">{{ 'Toute la Tunisie' | t }}</option>@for (g of governorates; track g) { <option [value]="g">{{ g | t }}</option> }</select></label>
        @if (f.governorate) {
          <label><span>{{ 'Ville' | t }}</span><select name="cityId" [(ngModel)]="f.cityId" (ngModelChange)="apply()">
            <option value="">{{ 'Toutes les villes' | t }}</option>@for (c of towns; track c.id) { <option [value]="'' + c.id">{{ c.name | t }}</option> }</select></label>
        }
        @if (artisans) {
          <label><span>{{ 'Métier' | t }}</span><select name="tradeId" [(ngModel)]="f.tradeId" (ngModelChange)="apply()">
            <option value="">{{ 'Tous les métiers' | t }}</option>@for (x of trades; track x.id) { <option [value]="'' + x.id">{{ x.name | t }}</option> }</select></label>
        }
        @for (c of [status, sort]; track c.key) {
          <label><span>{{ c.label }}</span><select [name]="c.key" [attr.name]="c.key" [(ngModel)]="f[c.key]" (ngModelChange)="apply()">
            <option value="">{{ c.any }}</option>@for (o of c.options; track o.value) { <option [value]="o.value">{{ o.label }}</option> }</select></label>
        }
        @if (more) {
          @for (c of extras; track c.key) {
            @if (artisans || !artisanOnly(c.key)) {
              <label><span>{{ c.label }}</span><select [name]="c.key" [attr.name]="c.key" [(ngModel)]="f[c.key]" (ngModelChange)="apply()">
                <option value="">{{ c.any }}</option>@for (o of c.options; track o.value) { <option [value]="o.value">{{ o.label }}</option> }</select></label>
            }
          }
        }
      </div>
      <button class="btn btn-flat btn-sm fl-more" type="button" [attr.aria-expanded]="more" (click)="toggleMore()"><app-icon name="filter" [size]="16" /> {{ (more ? 'Moins de filtres' : 'Plus de filtres') | t }}</button>
    </div>
    @if (chips.length) {
      <div class="chip-row">
        @for (c of chips; track c.key) { <button type="button" class="chip active" (click)="clear(c.key)" [attr.aria-label]="'Retirer le filtre {name}' | t: { name: c.label }">{{ c.label }} <app-icon name="close" [size]="14" /></button> }
        <button type="button" class="btn btn-flat btn-sm" (click)="clearAll()">{{ 'Tout effacer' | t }}</button>
      </div>
    }
  </form>

  @for (u of users; track u.id) {
    <div class="card au" [class.off]="u.isSuspended">
      <div class="au-row">
        <app-avatar [name]="u.fullName" [src]="u.avatarUrl" [size]="40" />
        <div class="au-who">
          <strong>
            <a [routerLink]="['/admin/utilisateurs', u.id]">{{ u.fullName }}</a>
          </strong>
          @if (u.isVerified) { <span class="a-st">{{ 'Vérifié' | t }}</span> }
          @if (u.featuredUntil) { <span class="a-st warm">{{ 'Mis en avant' | t }}</span> }
          @if (u.isSuspended) { <span class="au-badge">{{ u.suspendedUntil ? ('Suspendu jusqu’au {date}' | t: { date: (u.suspendedUntil | date:'d MMM, HH:mm') }) : ('Suspendu' | t) }}</span> }
          <div class="muted small"><bdi>{{ u.email }}</bdi>@if (u.phoneNumber) { · <bdi dir="ltr">{{ u.phoneNumber }}</bdi> }</div>
          <div class="muted small">{{ roles(u) }}@if (u.cityName) { · {{ place(u) }} } · {{ 'inscrit le {date}' | t: { date: (u.createdAt | date:'d MMM y') } }}</div>
          <div class="small au-facts">
            @if (u.postsCount || u.listingsCount) {
              @if (u.postsCount) { <span>{{ u.postsCount | tn: '{n} publication' : '{n} publications' }}</span> }
              @if (u.listingsCount) { <span>{{ u.listingsCount | tn: '{n} annonce' : '{n} annonces' }}</span> }
            } @else { <span class="muted">{{ 'Rien publié' | t }}</span> }
            @if (u.reviewsCount) { <span><app-icon name="star" [size]="14" class="au-star" /> {{ rating(u) }} <span class="muted">({{ n(u.reviewsCount) }})</span></span> }
            @if (u.warningsCount) { <span class="a-st warm">{{ u.warningsCount | tn: '{n} avertissement' : '{n} avertissements' }}</span> }
            @if (u.openReportsCount) { <span class="a-st red">{{ u.openReportsCount | tn: '{n} signalement à traiter' : '{n} signalements à traiter' }}</span> }
          </div>
        </div>
        <div class="a-acts">
        <a class="btn btn-secondary btn-sm" [routerLink]="['/admin/utilisateurs', u.id]">{{ 'Fiche' | t }}</a>
        @if (u.isSuspended) {
          <button class="btn btn-secondary btn-sm" [disabled]="busy[u.id]" (click)="reactivate(u)"><app-icon name="checkCircle" [size]="16" /> {{ 'Réactiver' | t }}</button>
        } @else if (!isStaff(u)) {
          <button class="btn btn-ghost btn-sm" [disabled]="busy[u.id]" (click)="aim(u)">{{ 'Suspendre' | t }}</button>
        }
        </div>
      </div>
      @if (u.isSuspended && u.suspensionReason) {
        <div class="small au-why">{{ 'Motif :' | t }} <span dir="auto">{{ u.suspensionReason }}</span>
          <span class="muted"> · {{ '{date}, par {name}' | t: { date: (u.suspendedAt | date:'d MMM y, HH:mm'), name: u.suspendedByName } }}</span></div>
      }
    </div>
  }
  @if (target; as u) {
    <app-reason-dialog [heading]="'Suspendre {name}' | t: { name: u.fullName }" [hint]="'La personne ne pourra plus se connecter. Son profil et ses publications sont cachés.' | t" [confirmLabel]="'Suspendre le compte' | t"
      [suggestions]="reasons" [durations]="durations" [days]="7" [danger]="true" [busy]="!!busy[u.id]" (confirmed)="suspend(u, $event)" (cancel)="aim(null)" />
  }
  @if (!loading && !users.length) { <p class="muted">{{ 'Aucun compte ne correspond.' | t }}</p> @if (chips.length) { <button class="btn btn-secondary btn-sm" (click)="clearAll()">{{ 'Tout effacer' | t }}</button> } }
  @if (total !== null && users.length < total) {
    <button class="btn btn-secondary btn-sm" [disabled]="loading" (click)="load(true)">{{ (loading ? 'Chargement…' : 'Afficher plus de comptes') | t }}</button>
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .fl { padding: 12px 14px; margin-bottom: 10px; display: flex; flex-direction: column; gap: 10px; }
    .fl-top { display: flex; gap: 8px; align-items: stretch; }
    .fl .chip-row { align-items: center; }
    .fl-q { flex: 1; min-width: 0; }
    .fl-phone { display: none; }
    .fl-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px 10px; }
    .fl-grid label { margin: 0; min-width: 0; font-weight: 400; }
    .fl-grid label span { display: block; font-size: 13px; color: var(--muted); margin-bottom: 3px; }
    .fl-grid select { width: 100%; }
    .fl-more { margin-top: 6px; }
    .fl .chip { display: inline-flex; align-items: center; gap: 6px; }
    .au-facts { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; margin-top: 3px; }
    .au-star { color: #F7B928; vertical-align: -2px; }
    .au { margin-bottom: 8px; padding: 10px 14px; display: flex; flex-direction: column; gap: 8px; }
    .au.off { border-inline-start: 4px solid #E41E3F; }
    .au-row { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; }
    .au-who { flex: 1 1 200px; min-width: 0; overflow-wrap: anywhere; }
    .au-badge { font-size: 12px; font-weight: 700; color: #fff; background: #C8102E; border-radius: 4px; padding: 1px 6px; margin-inline-start: 6px; }
    .au-why { background: var(--bg); border-radius: 6px; padding: 6px 10px; }
    @media (max-width: 768px) {
      .fl-phone { display: inline-flex; }
      .au-row .a-acts { width: 100%; }
      .au-row .a-acts .btn { flex: 1; }
      .fl-top { flex-wrap: wrap; }
      .fl-q { flex: 1 1 100%; }
      .fl-top .btn { flex: 1; }
      .fl-body { display: none; }
      .fl-body.open { display: block; }
      .fl-grid { grid-template-columns: 1fr 1fr; }
    }
  `]
})
export class AdminUsersComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private badges = inject(AdminBadgesService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  readonly role = roleChoice();
  readonly status = statusChoice();
  readonly sort = sortChoice();
  readonly extras = moreChoices();
  f = noFilters();
  chips: { key: UserFilter; label: string }[] = [];
  /** Filtres ouverts sur téléphone. */
  open = false;
  /** « Plus de filtres » dépliés. */
  more = false;
  governorates: string[] = [];
  trades: Trade[] = [];
  private cities: City[] = [];

  users: AdminUserRow[] = [];
  total: number | null = null;
  loading = false;
  /** Compte à suspendre : la boîte de motif est ouverte. */
  target: AdminUserRow | null = null;
  readonly reasons = suspendReasons();
  readonly durations = suspensionDurations();
  /** Filtres de la liste affichée (l'export les reprend). */
  exported: Record<string, string> = {};
  busy: Record<string, boolean> = {};
  private request?: Subscription;

  constructor() {
    const ref = inject(ReferenceService);
    const byName = (a: { name: string }, b: { name: string }) => t(a.name).localeCompare(t(b.name));
    ref.cities$.pipe(takeUntilDestroyed()).subscribe(c => {
      this.cities = [...c].sort(byName);
      this.governorates = [...new Set(c.map(x => x.governorate))].sort((a, b) => t(a).localeCompare(t(b)));
      this.describe();
    });
    ref.trades$.pipe(takeUntilDestroyed()).subscribe(x => { this.trades = [...x].sort(byName); this.describe(); });
    // Les filtres sont dans l'adresse : on les retrouve en revenant d'une fiche.
    this.route.queryParamMap.pipe(takeUntilDestroyed()).subscribe(p => {
      for (const k of FILTER_KEYS) this.f[k] = p.get(k) ?? '';
      if (this.extras.some(c => this.f[c.key])) this.more = true;
      this.describe();
      this.load();
    });
  }

  get count() { return this.chips.length; }
  get towns() { return this.cities.filter(c => c.governorate === this.f.governorate); }
  /** Les filtres propres aux artisans sont cachés quand on regarde les clients ou les administrateurs. */
  get artisans() { return !this.f.role || this.f.role === 'Artisan'; }
  artisanOnly(key: UserFilter) { return ARTISAN_ONLY.includes(key); }
  toggle() { this.open = !this.open; }
  toggleMore() { this.more = !this.more; }

  roleChanged() {
    if (!this.artisans) for (const k of ARTISAN_ONLY) this.f[k] = '';
    this.apply();
  }
  governorateChanged() { this.f.cityId = ''; this.apply(); }
  clear(key: UserFilter) {
    this.f[key] = '';
    if (key === 'governorate') this.f.cityId = '';
    this.apply();
  }
  clearAll() { this.f = noFilters(); this.apply(); }

  apply() {
    this.f.q = this.f.q.trim();
    this.router.navigate([], { relativeTo: this.route, queryParams: this.chosen(), replaceUrl: true });
  }

  load(more = false) {
    this.request?.unsubscribe();
    this.loading = true;
    this.target = null;
    this.exported = this.chosen();
    this.request = this.api.adminUsers(this.chosen(), more ? this.users.length : 0, PAGE).subscribe({
      next: p => { this.total = p.total; this.users = more ? [...this.users, ...p.items] : p.items; this.loading = false; },
      error: e => { this.loading = false; this.toast.show(apiError(e, t('Les comptes n’ont pas pu être chargés.'))); }
    });
  }

  private chosen(): Record<string, string> {
    return Object.fromEntries(FILTER_KEYS.filter(k => this.f[k]).map(k => [k, this.f[k]]));
  }

  /** Une pastille par filtre choisi (le tri n'en est pas un). */
  private describe() {
    const name = (key: UserFilter): string => {
      const v = this.f[key];
      if (key === 'q') return `« ${v} »`;
      if (key === 'governorate') return t(v);
      if (key === 'cityId') return t(this.cities.find(c => `${c.id}` === v)?.name ?? 'Ville');
      if (key === 'tradeId') return t(this.trades.find(x => `${x.id}` === v)?.name ?? 'Métier');
      return [this.role, this.status, ...this.extras].find(c => c.key === key)?.options.find(o => o.value === v)?.label ?? v;
    };
    this.chips = FILTER_KEYS.filter(k => k !== 'sort' && this.f[k]).map(key => ({ key, label: name(key) }));
  }

  n(v: number) { return num(v); }
  rating(u: AdminUserRow) { return num(u.rating, { maximumFractionDigits: 1 }); }
  place(u: AdminUserRow) { return list([...new Set([u.cityName, u.governorate])].filter(Boolean).map(x => t(x))); }
  isStaff(u: AdminUserRow) { return u.roles.includes('Admin') || u.roles.includes('Moderator'); }
  roles(u: AdminUserRow) {
    const names: Record<string, string> = { Admin: t('Administrateur'), Moderator: t('Modérateur'), Artisan: t('Artisan'), Client: t('Client') };
    // Un artisan est aussi client : son métier suffit.
    if (u.trades.length) return list(u.trades.map(x => t(x)));
    return u.roles.map(r => names[r] ?? r).join(' · ');
  }

  aim(u: AdminUserRow | null) { this.target = u; }
  suspend(u: AdminUserRow, d: Decision) { this.act(u, this.api.adminSuspendUser(u.id, d.reason, d.days), t('Compte suspendu.')); }
  reactivate(u: AdminUserRow) { this.act(u, this.api.adminReactivateUser(u.id), t('Compte réactivé.')); }

  private act(u: AdminUserRow, call: ReturnType<ApiService['adminReactivateUser']>, done: string) {
    this.busy[u.id] = true;
    call.subscribe({
      next: () => { this.busy[u.id] = false; this.toast.show(done); this.load(); this.badges.refresh(); },
      error: e => { this.busy[u.id] = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
