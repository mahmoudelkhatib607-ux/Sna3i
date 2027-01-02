import { Component, DestroyRef, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ReferenceService } from '../../core/services/reference.service';
import { ViewportService } from '../../core/services/viewport.service';
import { City, ListingCard } from '../../core/models/models';
import { BackCloseDirective } from '../../core/navigation/back-close.directive';
import { ReachEndDirective } from '../../shared/reach-end.directive';
import { ANYWHERE, Area, PlacePickerComponent, areaName } from '../../shared/place-picker.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { CATEGORIES, CONDITIONS, categoryName } from './catalog';
import { ListingCardComponent } from './listing-card.component';

const PAGE = 16;

/** Marketplace du bâtiment : recherche, rayons, filtres et grille d'annonces. Les filtres sont dans l'adresse de la page. */
@Component({
  selector: 'app-marketplace',
  imports: [NgTemplateOutlet, FormsModule, RouterLink, BackCloseDirective, ReachEndDirective, PlacePickerComponent, IconComponent, ListingCardComponent, I18N],
  template: `
  <div class="mk">
    @if (!view.mobile()) {
      <aside class="mk-side">
        <h1>{{ 'Marketplace' | t }}</h1>
        <ng-container [ngTemplateOutlet]="searchBox" />
        <a class="side-item" routerLink="/marketplace/mes-annonces"><span class="side-ic gray"><app-icon name="tag" [size]="20" /></span><span class="side-label">{{ 'Mes annonces' | t }}</span></a>
        <a class="side-item" routerLink="/marketplace/enregistrees"><span class="side-ic gray"><app-icon name="bookmark" [size]="20" /></span><span class="side-label">{{ 'Annonces enregistrées' | t }}</span></a>
        <a class="btn btn-secondary btn-block" routerLink="/marketplace/vendre"><app-icon name="plus" [size]="18" /> {{ 'Créer une annonce' | t }}</a>
        <div class="mk-line"></div>
        <h2>{{ 'Filtres' | t }}</h2>
        <ng-container [ngTemplateOutlet]="filters" />
        <div class="mk-line"></div>
        <h2>{{ 'Catégories' | t }}</h2>
        <ng-container [ngTemplateOutlet]="categories" />
      </aside>
    }

    <main class="mk-main">
      @if (view.mobile()) {
        <div class="mk-chips">
          <a class="chip" routerLink="/marketplace/vendre"><app-icon name="compose" [size]="18" /> {{ 'Vendre' | t }}</a>
          <button class="chip" [class.active]="category !== null" (click)="open('categories')">{{ category === null ? ('Toutes les catégories' | t) : name(category) }} <app-icon name="chevronDown" [size]="14" /></button>
          <button class="chip" [class.active]="filterCount > 0" (click)="open('filters')"><app-icon name="filter" [size]="18" /> {{ 'Filtres' | t }}@if (filterCount) { <span> ({{ filterCount }})</span> }</button>
          <a class="chip" routerLink="/marketplace/mes-annonces">{{ 'Mes annonces' | t }}</a>
          <a class="chip" routerLink="/marketplace/enregistrees">{{ 'Enregistrées' | t }}</a>
        </div>
        <div class="mk-search-m"><ng-container [ngTemplateOutlet]="searchBox" /></div>
      }
      <div class="mk-head">
        <h2>{{ heading }}</h2>
        @if (view.mobile()) { <button class="mk-place" (click)="open('filters')"><app-icon name="place" [size]="18" /> {{ place }}</button> }
        @else { <span class="mk-place"><app-icon name="place" [size]="18" /> {{ place }}</span> }
      </div>
      <div class="mk-grid" [class.dim]="loading && !more">
        @for (l of items; track l.id) { <app-listing-card [item]="l" /> }
      </div>
      @if (!items.length && loading) {
        <div class="mk-grid" aria-hidden="true">@for (n of ghosts; track n) { <span class="mk-ghost"></span> }</div>
      }
      @if (failed) {
        <div class="empty-state"><p>{{ 'Impossible de charger les annonces.' | t }}</p><button class="btn btn-secondary" (click)="load(1)">{{ 'Réessayer' | t }}</button></div>
      } @else if (!items.length && !loading) {
        <div class="empty-state">
          <div class="empty-ic"><app-icon name="market" [size]="36" /></div>
          <h3>{{ 'Aucune annonce trouvée' | t }}</h3>
          <p>{{ 'Essayez un autre mot, une autre catégorie ou un lieu plus large.' | t }}</p>
          @if (filterCount || category !== null || q) { <button class="btn btn-primary" (click)="reset()">{{ 'Voir toutes les annonces' | t }}</button> }
        </div>
      }
      @if (more && loading) { <div class="mk-end muted small">{{ 'Chargement…' | t }}</div> }
      @if (hasMore && !loading && !failed) { <div (appReachEnd)="next()"></div> }
    </main>
  </div>

  @if (sheet) {
    <div class="modal-overlay mk-over" (click)="closeSheet()" (appBackClose)="closeSheet()">
      <div class="modal mk-sheet" (click)="$event.stopPropagation()" role="dialog" [attr.aria-label]="(sheet === 'filters' ? 'Filtres' : 'Sélectionner une catégorie') | t">
        <header class="modal-head">
          <h3>{{ (sheet === 'filters' ? 'Filtres' : 'Sélectionner une catégorie') | t }}</h3>
          <button class="modal-close" (click)="closeSheet()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
        </header>
        <div class="mk-sheet-body"><ng-container [ngTemplateOutlet]="sheet === 'filters' ? filters : categories" /></div>
        @if (sheet === 'filters') { <footer class="mk-sheet-foot"><button class="btn btn-primary btn-block" (click)="closeSheet()">{{ 'Voir les annonces' | t }}</button></footer> }
      </div>
    </div>
  }

  <ng-template #searchBox>
    <form class="mk-search" role="search" (ngSubmit)="search()">
      <app-icon name="search" [size]="18" />
      <input type="search" name="q" [(ngModel)]="q" maxlength="100" [placeholder]="'Rechercher sur Marketplace' | t" enterkeyhint="search" dir="auto" (search)="search()" />
    </form>
  </ng-template>

  <ng-template #filters>
    <div class="mk-filters">
      <span class="mk-lab">{{ 'Lieu' | t }}</span>
      <app-place-picker [cities]="cities" [area]="area" (areaChange)="setArea($event)" />
      <span class="mk-lab">{{ 'Prix (DT)' | t }}</span>
      <div class="mk-row">
        <input type="number" inputmode="decimal" min="0" [(ngModel)]="min" (change)="apply()" [placeholder]="'Min' | t" [attr.aria-label]="'Prix minimum' | t" />
        <input type="number" inputmode="decimal" min="0" [(ngModel)]="max" (change)="apply()" [placeholder]="'Max' | t" [attr.aria-label]="'Prix maximum' | t" />
      </div>
      <span class="mk-lab">{{ 'État' | t }}</span>
      <select [(ngModel)]="condition" (ngModelChange)="apply()" [attr.aria-label]="'État' | t">
        <option [ngValue]="null">{{ 'Tous les états' | t }}</option>
        @for (c of conditions; track c.id) { <option [ngValue]="c.id">{{ c.label }}</option> }
      </select>
      <span class="mk-lab">{{ 'Trier par' | t }}</span>
      <select [(ngModel)]="sort" (ngModelChange)="apply()" [attr.aria-label]="'Trier par' | t">
        <option [ngValue]="0">{{ 'Les plus récentes' | t }}</option>
        <option [ngValue]="1">{{ 'Prix : du plus bas au plus haut' | t }}</option>
        <option [ngValue]="2">{{ 'Prix : du plus haut au plus bas' | t }}</option>
      </select>
      @if (filterCount) { <button class="btn btn-flat btn-sm" (click)="reset()">{{ 'Effacer les filtres' | t }}</button> }
    </div>
  </ng-template>

  <ng-template #categories>
    <button class="side-item compact" [class.active]="category === null" (click)="pick(null)">
      <span class="side-ic gray"><app-icon name="market" [size]="20" /></span><span class="side-label">{{ 'Toutes les catégories' | t }}</span>
    </button>
    @for (c of cats; track c.id) {
      <button class="side-item compact" [class.active]="category === c.id" (click)="pick(c.id)">
        <span class="side-ic gray"><app-icon [name]="c.icon" [size]="20" /></span><span class="side-label">{{ c.label }}</span>
      </button>
    }
  </ng-template>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .mk { display: flex; align-items: flex-start; }
    .mk-side {
      position: sticky; top: var(--topbar-h); width: 340px; flex-shrink: 0; height: calc(100vh - var(--topbar-h)); overflow-y: auto;
      background: #fff; padding: 16px; box-shadow: 1px 0 2px rgba(0,0,0,.1);
    }
    .mk-side h1 { font-size: 24px; margin: 0 0 12px; }
    .mk-side h2 { font-size: 17px; margin: 0 0 8px; }
    .mk-side .btn-block { margin-top: 8px; }
    .mk-line { height: 1px; background: var(--line); margin: 16px 0; }
    .mk-search { display: flex; align-items: center; gap: 8px; height: 40px; border-radius: 20px; background: var(--bg); padding-inline: 12px; margin-bottom: 8px; color: var(--muted); }
    .mk-search input { flex: 1; min-width: 0; border: none; background: none; padding: 0; height: 100%; box-shadow: none; }
    .mk-filters { display: flex; flex-direction: column; gap: 6px; }
    .mk-lab { font-size: 13px; font-weight: 600; color: var(--muted); margin-top: 6px; }
    .mk-row { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .mk-main { flex: 1; min-width: 0; padding: 20px 24px 40px; }
    .mk-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 12px; }
    .mk-head h2 { font-size: 20px; margin: 0; min-width: 0; }
    .mk-place { display: inline-flex; align-items: center; gap: 4px; color: var(--blue-text); font-size: 15px; font-weight: 500; border: none; background: none; padding: 0; }
    .mk-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(190px, 1fr)); gap: 20px 10px; transition: opacity .15s; }
    .mk-grid.dim { opacity: .5; }
    .mk-ghost { aspect-ratio: .78; border-radius: 8px; background: var(--btn-gray); animation: mk-pulse 1.2s infinite alternate; }
    @keyframes mk-pulse { to { opacity: .5; } }
    .mk-end { text-align: center; padding: 24px; }
    .mk-sheet-body { padding: 8px 12px 16px; overflow-y: auto; }
    .mk-sheet-foot { padding: 10px 12px calc(10px + env(safe-area-inset-bottom)); border-top: 1px solid var(--line-soft); }
    @media (max-width: 768px) {
      .mk { background: #fff; min-height: 100vh; }
      .mk-main { padding: 0 0 24px; }
      .mk-chips { display: flex; gap: 8px; overflow-x: auto; padding: 10px 12px; scrollbar-width: none; }
      .mk-chips::-webkit-scrollbar { display: none; }
      .mk-chips .chip { flex-shrink: 0; text-decoration: none; font-size: 14px; }
      .mk-search-m { padding: 0 12px; }
      .mk-head { padding: 6px 12px; margin-bottom: 4px; }
      .mk-head h2 { font-size: 18px; }
      .mk-place { max-width: 55%; text-align: end; }
      .mk-grid { grid-template-columns: 1fr 1fr; gap: 16px 2px; }
    }
  `]
})
export class MarketplaceComponent implements OnInit {
  private api = inject(ApiService);
  private ref = inject(ReferenceService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private alive = inject(DestroyRef);
  auth = inject(AuthService);
  view = inject(ViewportService);

  readonly cats = CATEGORIES;
  readonly conditions = CONDITIONS;
  readonly name = categoryName;
  readonly ghosts = Array.from({ length: 12 }, (_, i) => i);

  cities: City[] = [];
  area: Area = ANYWHERE;
  q = '';
  category: number | null = null;
  condition: number | null = null;
  min: number | null = null;
  max: number | null = null;
  sort = 0;

  items: ListingCard[] = [];
  loading = false;
  more = false;
  hasMore = false;
  failed = false;
  sheet: 'categories' | 'filters' | null = null;
  private page = 1;
  private request?: Subscription;

  ngOnInit() {
    this.ref.cities$.pipe(takeUntilDestroyed(this.alive)).subscribe(c => this.cities = c);
    this.route.queryParamMap.pipe(takeUntilDestroyed(this.alive)).subscribe(p => {
      const n = (k: string) => { const v = p.get(k); return v !== null && v !== '' && Number.isFinite(+v) ? +v : null; };
      this.q = p.get('q') ?? '';
      this.category = n('categorie');
      this.condition = n('etat');
      this.min = n('min');
      this.max = n('max');
      this.sort = n('tri') ?? 0;
      this.area = { governorate: p.get('gouvernorat'), cityId: n('ville') };
      this.load(1);
    });
  }

  get filterCount() { return [this.area.governorate ?? this.area.cityId, this.min, this.max, this.condition, this.sort || null].filter(v => v !== null).length; }
  get place() { return t(areaName(this.area, this.cities) || 'Toute la Tunisie'); }
  get heading() {
    return this.q ? t('Résultats pour « {q} »', { q: this.q })
      : this.category !== null ? categoryName(this.category) : t('Annonces récentes');
  }

  search() { this.apply(); }
  setArea(a: Area) { this.area = a; this.apply(); }
  pick(id: number | null) { this.category = id; this.closeSheet(); this.apply(); }
  reset() { this.q = ''; this.category = this.condition = this.min = this.max = null; this.sort = 0; this.area = ANYWHERE; this.apply(); }
  open(s: 'categories' | 'filters') { this.sheet = s; }
  closeSheet() { this.sheet = null; }

  /** Les filtres vont dans l'adresse : « retour » depuis une annonce retrouve la même liste. */
  apply() {
    this.router.navigate([], {
      relativeTo: this.route, replaceUrl: true,
      queryParams: {
        q: this.q.trim() || null, categorie: this.category, gouvernorat: this.area.governorate, ville: this.area.cityId,
        min: this.min, max: this.max, etat: this.condition, tri: this.sort || null
      }
    });
  }

  next() { if (!this.loading && this.hasMore) this.load(this.page + 1); }

  load(page: number) {
    this.request?.unsubscribe();
    this.page = page;
    this.more = page > 1;
    this.loading = true;
    this.failed = false;
    this.request = this.api.listings({
      q: this.q, category: this.category, governorate: this.area.governorate, cityId: this.area.cityId, minPrice: this.min, maxPrice: this.max,
      condition: this.condition, sort: this.sort, page, size: PAGE
    }).pipe(takeUntilDestroyed(this.alive)).subscribe({
      next: list => {
        this.items = page === 1 ? list : [...this.items, ...list.filter(l => !this.items.some(x => x.id === l.id))];
        this.hasMore = list.length === PAGE;
        this.loading = false;
      },
      error: () => { this.loading = false; this.failed = true; if (page === 1) this.items = []; }
    });
  }
}
