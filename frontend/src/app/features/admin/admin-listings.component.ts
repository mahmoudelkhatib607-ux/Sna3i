import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ReferenceService } from '../../core/services/reference.service';
import { AdminListing, AdminListingsPage, AdminListingState } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { ToastService } from '../../shared/toast.service';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { CATEGORIES, categoryName, priceText } from '../marketplace/catalog';
import { AdminBadgesService } from './admin-badges.service';
import { listingState, withdrawReasons } from './admin-action-text';
import { ExportButtonComponent } from './export-button.component';
import { Decision, ReasonDialogComponent } from './reason-dialog.component';

const PAGE = 20;
const STATES: AdminListingState[] = ['All', 'Online', 'Reserved', 'Sold', 'Reported', 'Withdrawn'];

/** Toutes les annonces de la marketplace : chercher, voir, retirer (avec un motif) et remettre en ligne. */
@Component({
  selector: 'app-admin-listings',
  imports: [DatePipe, FormsModule, RouterLink, IconComponent, ExportButtonComponent, ReasonDialogComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head">
    <div><h1 class="m-hide">{{ 'Annonces de la marketplace' | t }}</h1>
      @if (page) { <p>{{ page.all | tn: '{n} annonce' : '{n} annonces' }} · {{ page.reported | tn: '{n} signalée' : '{n} signalées' }}</p> }</div>
    <app-export-button class="a-end" kind="listings" [label]="'Exporter en Excel' | t" />
  </header>
  <div class="card">
    <form class="a-filters" (ngSubmit)="load()">
      <input name="q" [(ngModel)]="q" [placeholder]="'Titre, vendeur…' | t" [attr.aria-label]="'Titre, vendeur…' | t" dir="auto" />
      <select name="category" [(ngModel)]="category" (ngModelChange)="load()" [attr.aria-label]="'Catégorie' | t">
        <option [ngValue]="null">{{ 'Toutes les catégories' | t }}</option>
        @for (c of categories; track c.id) { <option [ngValue]="c.id">{{ c.label }}</option> }
      </select>
      <select name="state" [(ngModel)]="state" (ngModelChange)="load()" [attr.aria-label]="'État' | t">
        <option value="All">{{ 'Tous les états' | t }}</option>
        <option value="Reported">{{ 'Signalées' | t }}</option>
        <option value="Online">{{ 'Publiées' | t }}</option>
        <option value="Reserved">{{ 'Réservées' | t }}</option>
        <option value="Sold">{{ 'Vendues' | t }}</option>
        <option value="Withdrawn">{{ 'Retirées' | t }}</option>
      </select>
      <select name="governorate" [(ngModel)]="governorate" (ngModelChange)="load()" [attr.aria-label]="'Gouvernorat' | t">
        <option value="">{{ 'Toute la Tunisie' | t }}</option>
        @for (g of governorates; track g) { <option [value]="g">{{ g | t }}</option> }
      </select>
      <button class="btn btn-secondary" type="submit"><app-icon name="search" [size]="18" /> {{ 'Rechercher' | t }}</button>
    </form>

    @for (l of items; track l.id) {
      @let s = stateOf(l);
      <article class="al">
        <a class="al-photo" [routerLink]="['/marketplace', l.id]"><img [src]="l.photo" alt="" loading="lazy" /></a>
        <div class="al-main">
          <a [routerLink]="['/marketplace', l.id]" dir="auto"><strong>{{ l.title }}</strong></a>
          <span class="muted small">{{ category_(l.category) }} · {{ l.createdAt | date:'d MMM y' }}</span>
          @if (l.withdrawalReason) { <span class="small">{{ 'Motif :' | t }} <span dir="auto">{{ l.withdrawalReason }}</span></span> }
        </div>
        <strong class="al-price">{{ price(l.price) }}</strong>
        <div class="al-who"><a [routerLink]="['/admin/utilisateurs', l.sellerId]" dir="auto">{{ l.sellerName }}</a><span class="muted small">{{ place(l) }}</span></div>
        <div class="al-state"><span class="a-st {{ s.tone }}">{{ s.text }}</span>@if (l.reports && !l.withdrawnAt) { <span class="small muted">{{ l.reports | tn: '{n} signalement' : '{n} signalements' }}</span> }</div>
        <div class="a-acts">
          <a class="btn btn-ghost btn-sm" [routerLink]="['/marketplace', l.id]">{{ 'Voir' | t }}</a>
          @if (l.withdrawnAt) { <button class="btn btn-secondary btn-sm" [disabled]="busy" (click)="restore(l)">{{ 'Remettre' | t }}</button> }
          @else { <button class="btn btn-sm a-danger" [disabled]="busy" (click)="ask(l)">{{ 'Retirer' | t }}</button> }
        </div>
      </article>
    }
    @if (failed) { <p>{{ 'Impossible de charger les annonces.' | t }} <button class="btn btn-ghost btn-sm" (click)="load()">{{ 'Réessayer' | t }}</button></p> }
    @else if (loading && !items.length) { <p class="muted">{{ 'Chargement…' | t }}</p> }
    @else if (!items.length) { <p class="muted">{{ 'Aucune annonce ne correspond.' | t }}</p> }
    @if (page && items.length < page.total) {
      <div class="a-more"><button class="btn btn-secondary" [disabled]="loading" (click)="load(true)">{{ (loading ? 'Chargement…' : 'Afficher plus d’annonces') | t }}</button></div>
    }
  </div>
  @if (target; as l) {
    <app-reason-dialog [heading]="'Retirer cette annonce ?' | t" [hint]="'« {title} » ne sera plus visible. Le vendeur reçoit le motif.' | t: { title: l.title }"
      [confirmLabel]="'Retirer l’annonce' | t" [suggestions]="reasons" [danger]="true" [busy]="busy" (confirmed)="withdraw(l, $event)" (cancel)="close()" />
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .al { display: grid; grid-template-columns: 60px minmax(0, 2fr) 100px minmax(0, 1.2fr) 130px 170px; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line-soft); }
    .al-photo { width: 60px; height: 60px; border-radius: 6px; overflow: hidden; background: var(--btn-gray); }
    .al-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .al-main, .al-who, .al-state { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; min-width: 0; overflow-wrap: anywhere; }
    .al-main a, .al-who a { color: var(--ink); }
    .al .a-acts { justify-content: flex-end; }
    @media (max-width: 1100px) {
      .al { grid-template-columns: 72px minmax(0, 1fr) auto; align-items: start; gap: 4px 12px; }
      .al-photo { width: 72px; height: 72px; grid-row: 1 / span 3; }
      .al-main { grid-column: 2; }
      .al-price { grid-column: 3; grid-row: 1; }
      .al-who { grid-column: 2; }
      .al-state { grid-column: 3; grid-row: 2; align-items: flex-end; }
      .al .a-acts { grid-column: 2 / 4; justify-content: flex-start; margin-top: 4px; }
    }
  `]
})
export class AdminListingsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private badges = inject(AdminBadgesService);
  private query = inject(ActivatedRoute).snapshot.queryParamMap;
  readonly categories = CATEGORIES;
  readonly category_ = categoryName;
  readonly price = priceText;
  readonly stateOf = listingState;
  readonly reasons = withdrawReasons();

  q = '';
  category: number | null = null;
  state: AdminListingState = STATES.find(s => s === this.query.get('etat')) ?? 'All';
  place = (l: AdminListing) => l.city === l.governorate ? t(l.city) : `${t(l.city)}, ${t(l.governorate)}`;
  governorate = '';
  governorates: string[] = [];
  page: AdminListingsPage | null = null;
  items: AdminListing[] = [];
  loading = false;
  failed = false;
  busy = false;
  target: AdminListing | null = null;
  private request?: Subscription;

  constructor() {
    inject(ReferenceService).cities$.subscribe(c => this.governorates = [...new Set(c.map(x => x.governorate))].sort((a, b) => t(a).localeCompare(t(b))));
  }
  ngOnInit() { this.load(); }

  load(more = false) {
    this.request?.unsubscribe();
    this.loading = true;
    this.failed = false;
    this.request = this.api.adminListings({
      q: this.q.trim(), category: this.category, state: this.state, governorate: this.governorate, skip: more ? this.items.length : 0, take: PAGE
    }).subscribe({
      next: p => { this.page = p; this.items = more ? [...this.items, ...p.items] : p.items; this.loading = false; },
      error: () => { this.loading = false; this.failed = true; }
    });
  }

  ask(l: AdminListing) { this.target = l; }
  close() { this.target = null; }
  withdraw(l: AdminListing, d: Decision) { this.act(this.api.adminWithdrawListing(l.id, d.reason), t('Annonce retirée.')); }
  restore(l: AdminListing) { this.act(this.api.adminRestoreListing(l.id), t('Annonce remise en ligne.')); }

  private act(call: ReturnType<ApiService['adminRestoreListing']>, done: string) {
    this.busy = true;
    call.subscribe({
      next: () => { this.busy = false; this.close(); this.toast.show(done); this.load(); this.badges.refresh(); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
