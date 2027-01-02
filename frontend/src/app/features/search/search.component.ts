import { Component, ElementRef, NgZone, OnDestroy, OnInit, ViewChild, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Location } from '@angular/common';
import type * as Leaflet from 'leaflet';
import { ApiService, ArtisanSearch } from '../../core/services/api.service';
import { PresenceService } from '../../core/services/presence.service';
import { ReferenceService } from '../../core/services/reference.service';
import { AuthService } from '../../core/services/auth.service';
import { ArtisanCard, City, Trade } from '../../core/models/models';
import { ANYWHERE, Area, PlacePickerComponent } from '../../shared/place-picker.component';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { num, t, tn } from '../../core/i18n/i18n';
import { initialsOf } from '../../shared/names';

const PAGE = 30;
const MAP_MAX = 200;

@Component({
  selector: 'app-search',
  imports: [FormsModule, PlacePickerComponent, RouterLink, IconComponent, AvatarComponent, I18N],
  template: `
  <div class="srch">
    <!-- Colonne de filtres (blanche, pleine hauteur) -->
    <!-- Sur mobile, seuls la recherche, « Près de moi » et le bouton Filtres restent visibles :
         les autres réglages (classe m-fold, groupes et interrupteurs) se replient. -->
    <aside class="srch-side" [class.f-open]="filtersOpen">
      <h1 class="srch-title">{{ 'Résultats de recherche' | t }}</h1>
      <div class="srch-q">
        <app-icon name="search" [size]="18" />
        <input class="pill-input" [(ngModel)]="q" (keyup.enter)="applyQuery()" [placeholder]="'Nom, mot-clé ou métier…' | t" dir="auto" />
      </div>
      <div class="divider"></div>

      <!-- Près de moi -->
      <h2 class="srch-sub m-fold">{{ 'Près de moi' | t }}</h2>
      <div class="near">
        @if (near) {
          <div class="near-on">
            <app-icon name="myLocation" [size]="18" />
            <span [innerHTML]="'Autour de <strong>{place}</strong>' | thtml: { place: nearLabel }"></span>
            <button class="icon-btn-plain" (click)="clearNear()" [attr.aria-label]="'Ne plus trier par distance' | t"><app-icon name="close" [size]="16" /></button>
          </div>
          <div class="f-group">
            <div class="f-label"><app-icon name="place" [size]="18" /> {{ 'Rayon' | t }}</div>
            <select [(ngModel)]="radiusKm" (change)="load()">
              <option [ngValue]="5">{{ '{n} km' | t: { n: 5 } }}</option>
              <option [ngValue]="10">{{ '{n} km' | t: { n: 10 } }}</option>
              <option [ngValue]="25">{{ '{n} km' | t: { n: 25 } }}</option>
              <option [ngValue]="50">{{ '{n} km' | t: { n: 50 } }}</option>
              <option [ngValue]="null">{{ 'Toute la Tunisie' | t }}</option>
            </select>
          </div>
        } @else {
          <button class="btn btn-secondary btn-block" (click)="locate()" [disabled]="locating">
            <app-icon name="myLocation" [size]="18" /> {{ (locating ? 'Localisation…' : 'Utiliser ma position') | t }}
          </button>
          <div class="near-or m-fold">{{ 'ou autour de' | t }}</div>
          <app-place-picker class="m-fold" [cities]="cities" [ngModel]="null" (ngModelChange)="nearCity($event)" [placeholder]="'Choisir une ville…' | t" />
          @if (geoError) { <p class="error small">{{ geoError }}</p> }
        }
      </div>
      <button type="button" class="btn btn-secondary btn-block srch-ftoggle" (click)="filtersOpen = !filtersOpen"
              [attr.aria-expanded]="filtersOpen">
        <app-icon name="filter" [size]="18" />
        {{ (filtersOpen ? 'Masquer les filtres' : 'Filtres') | t }}
        @if (!filtersOpen && activeFilters) { <span class="f-count">{{ activeFilters }}</span> }
        <app-icon [name]="filtersOpen ? 'chevronUp' : 'chevronDown'" [size]="16" />
      </button>
      <div class="divider m-fold"></div>

      <h2 class="srch-sub m-fold">{{ 'Filtres' | t }}</h2>
      <div class="f-group">
        <div class="f-label"><app-icon name="wrench" [size]="18" /> {{ 'Métier' | t }}</div>
        <select [(ngModel)]="tradeId" (change)="load()">
          <option [ngValue]="null">{{ 'Tous les métiers' | t }}</option>
          @for (t of trades; track t.id) { <option [ngValue]="t.id">{{ t.name | t }}</option> }
        </select>
      </div>
      @if (!near) {
        <div class="f-group">
          <div class="f-label"><app-icon name="place" [size]="18" /> {{ 'Ville' | t }}</div>
          <app-place-picker [cities]="cities" [area]="area" (areaChange)="area = $event; load()" />
        </div>
      }
      <label class="f-toggle">
        <span><app-icon name="clock" [size]="18" /> {{ 'Disponible maintenant' | t }}</span>
        <span class="switch" [class.on]="availableNow">
          <input type="checkbox" [(ngModel)]="availableNow" (change)="load()" />
          <span class="knob"></span>
        </span>
      </label>
      <label class="f-toggle">
        <span><app-icon name="flash" [size]="18" /> {{ 'Accepte les urgences' | t }}</span>
        <span class="switch" [class.on]="urgent">
          <input type="checkbox" [(ngModel)]="urgent" (change)="load()" />
          <span class="knob"></span>
        </span>
      </label>
      <label class="f-toggle">
        <span><app-icon name="star" [size]="18" /> {{ 'Mieux notés d’abord' | t }}</span>
        <span class="switch" [class.on]="topRated">
          <input type="checkbox" [(ngModel)]="topRated" (change)="load()" />
          <span class="knob"></span>
        </span>
      </label>
    </aside>

    <!-- Résultats -->
    <section class="srch-main">
      <div class="srch-results" [class.wide]="view === 'map'">
        <div class="res-head">
          <h2 class="res-title">
            @if (q) { {{ 'Artisans pour « {q} »' | t: { q: q } }} }
            @else if (near) { {{ 'Artisans près de {place}' | t: { place: nearLabel } }} }
            @else { {{ 'Artisans' | t }} }
            @if (!loading) { <span class="muted res-count">· {{ results.length | tn: '{n}{plus} résultat' : '{n}{plus} résultats' : { plus: hasMore ? '+' : '' } }}</span> }
          </h2>
          <div class="view-toggle" role="radiogroup" [attr.aria-label]="'Affichage' | t">
            <button role="radio" [class.active]="view === 'list'" [attr.aria-checked]="view === 'list'" (click)="setView('list')"><app-icon name="list" [size]="18" /> {{ 'Liste' | t }}</button>
            <button role="radio" [class.active]="view === 'map'" [attr.aria-checked]="view === 'map'" (click)="setView('map')"><app-icon name="map" [size]="18" /> {{ 'Carte' | t }}</button>
          </div>
        </div>

        @if (view === 'map') {
          <div class="card map-card">
            <div class="map" #mapEl></div>
            <p class="map-note muted small"><app-icon name="info" [size]="14" /> {{ 'Positions approximatives (quartier de la ville) : l’adresse des artisans n’est jamais affichée.' | t }}
              @if (results.length >= mapMax) { {{ 'Seuls les {n} plus proches sont affichés.' | t: { n: mapMax } }} }</p>
          </div>
        }

        @if (view === 'list') {
          @if (loading && !results.length) {
            <div class="card res-card"><p class="muted" style="margin:8px 0">{{ 'Recherche…' | t }}</p></div>
          }

          @if (!loading && !results.length) {
            <div class="card empty-state">
              <div class="empty-ic"><app-icon name="search" [size]="36" /></div>
              <h3>{{ 'Aucun résultat' | t }}</h3>
              <p>{{ (near && radiusKm ? 'Élargissez le rayon ou retirez des filtres.' : 'Vérifiez l’orthographe ou essayez d’autres filtres.') | t }}</p>
            </div>
          }

          @for (a of results; track a.userId) {
            <div class="card res-card">
              <a class="res-av" [routerLink]="['/artisans', a.userId]">
                <app-avatar [name]="a.fullName" [src]="a.avatarUrl" [size]="60" [online]="presence.isOnline(a.userId)" />
              </a>
              <div class="res-body">
                <a class="res-name" [routerLink]="['/artisans', a.userId]">
                  {{ a.fullName }}
                  @if (a.isVerified) { <span class="verified-badge"><app-icon name="check" [size]="10" /></span> }
                </a>
                <div class="res-line">{{ tradeLabel(a) }}@if (a.isFeatured) { · <span class="feat"><app-icon name="trophy" [size]="13" /> {{ 'Mis en avant' | t }}</span> }</div>
                <div class="res-line">
                  @if (a.distanceKm != null) { <span class="dist"><app-icon name="place" [size]="13" /> {{ distance(a.distanceKm) }}</span> · }
                  @else if (a.cityName) { {{ a.cityName | t }} · }
                  <span class="stars">★</span> {{ a.averageRating }} ({{ a.reviewsCount | tn: '{n} avis' : '{n} avis' }}) ·
                  <span [class.avail]="a.availability===0" [class.busy]="a.availability===1">
                    {{ (a.availability === 0 ? 'Disponible' : 'Occupé') | t }}
                  </span>
                  @if (a.acceptsUrgent) { · <span class="urg"><app-icon name="flash" [size]="12" /> {{ 'Urgences' | t }}</span> }
                </div>
              </div>
              <div class="res-actions">
                @if (auth.isLoggedIn() && !isSelf(a)) {
                  @if (followed[a.userId]) {
                    <button class="btn btn-ghost" [disabled]="busy[a.userId]" (click)="toggleFollow(a)">
                      <app-icon name="check" [size]="16" /> {{ 'Abonné' | t }}
                    </button>
                  } @else {
                    <button class="btn btn-secondary" [disabled]="busy[a.userId]" (click)="toggleFollow(a)">
                      <app-icon name="personAdd" [size]="16" /> {{ 'Suivre' | t }}
                    </button>
                  }
                  <button class="icon-btn" (click)="message(a)" [title]="'Envoyer un message' | t" [attr.aria-label]="'Message' | t">
                    <app-icon name="chat" [size]="18" />
                  </button>
                } @else {
                  <a class="btn btn-secondary" [routerLink]="['/artisans', a.userId]">{{ 'Voir le profil' | t }}</a>
                }
              </div>
            </div>
          }
          @if (hasMore) {
            <button class="btn btn-secondary btn-block" (click)="more()" [disabled]="loading">{{ (loading ? 'Chargement…' : 'Afficher plus d’artisans') | t }}</button>
          }
        }
      </div>
    </section>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .srch { display: grid; grid-template-columns: 360px minmax(0, 1fr); min-height: calc(100vh - var(--topbar-h)); }
    .srch-side {
      position: sticky; top: var(--topbar-h); align-self: start; height: calc(100vh - var(--topbar-h));
      overflow-y: auto; background: #fff; box-shadow: 1px 0 2px rgba(0,0,0,.1); padding: 16px 8px;
    }
    .srch-title { font-size: 24px; font-weight: 700; margin: 0 8px 12px; }
    .srch-ftoggle { display: none; }
    .f-count {
      min-width: 20px; height: 20px; padding: 0 6px; border-radius: 10px; background: var(--blue); color: #fff;
      font-size: 12px; line-height: 20px; text-align: center;
    }
    .srch-q { display: flex; align-items: center; gap: 8px; margin: 0 8px 8px; padding-inline-start: 12px; background: var(--bg); border-radius: 20px; color: var(--placeholder); }
    .srch-q input { padding-inline-start: 0; }
    .srch-sub { font-size: 17px; font-weight: 600; margin: 12px 8px 8px; }
    .near { padding: 0 8px 4px; }
    .near-or { text-align: center; font-size: 13px; color: var(--muted); margin: 8px 0 6px; }
    .near-on { display: flex; align-items: center; gap: 8px; background: var(--blue-soft); color: var(--blue-text); border-radius: 8px; padding-block: 6px; padding-inline: 10px 4px; }
    .near-on span { flex: 1; }
    .near .f-group { padding: 8px 0 0; }
    .f-group { padding: 8px 8px 4px; }
    .f-label { display: flex; align-items: center; gap: 6px; font-weight: 600; font-size: 15px; margin-bottom: 6px; color: var(--ink); }
    .f-label app-icon { color: var(--muted); }
    .f-toggle {
      display: flex; align-items: center; justify-content: space-between; padding: 12px 8px; margin: 0;
      font-size: 15px; font-weight: 600; cursor: pointer;
    }
    .f-toggle > span:first-child { display: inline-flex; align-items: center; gap: 6px; }
    .f-toggle app-icon { color: var(--muted); }
    .switch { position: relative; width: 44px; height: 24px; border-radius: 12px; background: #BCC0C4; transition: background .15s; flex-shrink: 0; }
    .switch.on { background: var(--blue); }
    .switch input { position: absolute; inset: 0; opacity: 0; margin: 0; cursor: pointer; width: 100%; }
    .knob { position: absolute; top: 2px; inset-inline-start: 2px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: left .15s, right .15s; box-shadow: 0 1px 2px rgba(0,0,0,.3); pointer-events: none; }
    .switch.on .knob { inset-inline-start: 22px; }

    .srch-main { padding: 20px 16px 40px; min-width: 0; }
    .srch-results { max-width: 680px; margin: 0 auto; }
    .srch-results.wide { max-width: 1100px; }
    .res-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin: 0 0 12px; flex-wrap: wrap; }
    .res-title { font-size: 20px; font-weight: 700; margin: 0; }
    .res-count { font-size: 15px; font-weight: 400; }
    .view-toggle { display: inline-flex; background: var(--btn-gray); border-radius: 8px; padding: 3px; }
    .view-toggle button { display: inline-flex; align-items: center; gap: 4px; border: none; background: none; height: 32px; padding: 0 12px; border-radius: 6px; font-weight: 600; font-size: 14px; cursor: pointer; color: var(--ink); font-family: inherit; }
    .view-toggle button.active { background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.15); color: var(--blue-text); }
    .res-card { display: flex; align-items: center; gap: 12px; padding: 16px; margin-bottom: 12px; }
    .res-av { flex-shrink: 0; text-decoration: none !important; }
    .res-body { flex: 1; min-width: 0; }
    .res-name { font-weight: 600; font-size: 17px; color: var(--ink); display: inline-flex; align-items: center; }
    .res-name:hover { text-decoration: underline; }
    .res-line { font-size: 13px; color: var(--muted); margin-top: 2px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .dist { display: inline-flex; align-items: center; gap: 2px; color: var(--ink); font-weight: 600; }
    .avail { color: #1E7B34; font-weight: 600; }
    .busy { color: #C4122F; font-weight: 600; }
    .feat { color: #6B4700; font-weight: 600; white-space: nowrap; }
    .feat app-icon { vertical-align: -2px; }
    .urg { display: inline-flex; align-items: center; gap: 2px; color: #C4122F; font-weight: 600; }
    .res-actions { display: flex; align-items: center; gap: 8px; flex-shrink: 0; }
    .map-card { padding: 0; overflow: hidden; }
    .map { height: calc(100vh - var(--topbar-h) - 150px); min-height: 420px; }
    .map-note { display: flex; align-items: center; gap: 4px; margin: 0; padding: 8px 12px; }
    /* Droite à gauche : la colonne de filtres passe à droite, son ombre aussi. */
    @media (min-width: 901px) { :host-context([dir=rtl]) .srch-side { box-shadow: -1px 0 2px rgba(0,0,0,.1); } }

    @media (max-width: 900px) {
      .srch { grid-template-columns: 1fr; }
      .srch-side { position: static; height: auto; box-shadow: var(--shadow); padding: 12px 8px; }
      .srch-title { font-size: 20px; margin-bottom: 10px; }
      /* Filtres repliés par défaut : la liste ou la carte est visible sans défiler. */
      .srch-ftoggle { display: flex; width: auto; margin: 8px 8px 0; }
      .srch-side:not(.f-open) .m-fold,
      .srch-side:not(.f-open) .f-group,
      .srch-side:not(.f-open) .f-toggle { display: none; }
    }
    @media (max-width: 560px) {
      .res-card { flex-wrap: wrap; }
      .res-actions { width: 100%; }
      .res-actions .btn { flex: 1; }
    }
    @media (max-width: 768px) {
      .srch { min-height: 0; }
      .srch-title, .srch-side > .divider { display: none; }
      .srch-side { padding: 10px 4px 12px; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .srch-main { padding: 0 0 16px; background: #fff; }
      .srch-results { max-width: none; }
      .res-head { padding: 14px 12px 4px; margin: 0; }
      .res-title { font-size: 19px; }
      .res-card { margin: 0; border-radius: 0; box-shadow: none; padding: 12px; column-gap: 12px; row-gap: 10px; border-bottom: 1px solid var(--line-soft); }
      .res-line { font-size: 14px; }
      .map-card { border-radius: 0; margin: 10px 0 0; }
      .map { height: 62dvh; min-height: 320px; }
      .srch-results > .btn-block { width: calc(100% - 24px); margin: 14px 12px 0; }
    }
  `]
})
export class SearchComponent implements OnInit, OnDestroy {
  presence = inject(PresenceService);
  private zone = inject(NgZone);
  private location = inject(Location);
  readonly mapMax = MAP_MAX;
  results: ArtisanCard[] = []; trades: Trade[] = []; cities: City[] = [];
  q = '';
  tradeId: number | null = null;
  area: Area = ANYWHERE;
  availableNow = false; urgent = false; topRated = false; loading = false;
  hasMore = false;
  view: 'list' | 'map' = 'list';
  /** Mobile : panneau des filtres déplié. */
  filtersOpen = false;

  near: { lat: number; lng: number; label: string } | null = null;
  radiusKm: number | null = 25;
  locating = false;
  geoError = '';

  followed: Record<string, boolean> = {};
  busy: Record<string, boolean> = {};

  private L?: typeof Leaflet;
  private map?: Leaflet.Map;
  private layer?: Leaflet.LayerGroup;
  private reqSeq = 0;

  @ViewChild('mapEl') set mapEl(ref: ElementRef<HTMLElement> | undefined) {
    if (ref) this.initMap(ref.nativeElement);
    else this.destroyMap();
  }

  constructor(
    private api: ApiService,
    private ref: ReferenceService,
    private route: ActivatedRoute,
    private router: Router,
    public auth: AuthService
  ) {}

  isSelf(a: ArtisanCard) { return this.auth.userId === a.userId; }

  /** Lieu de « Près de moi », traduit (« ma position » ou nom de la ville). */
  get nearLabel(): string {
    if (!this.near) return '';
    return this.near.label === 'ma position' ? t('ma position') : t(this.near.label);
  }

  /** Métiers de l'artisan (traduits) pour l'affichage. */
  tradeLabel(a: ArtisanCard): string {
    return a.trades.map(x => t(x)).join(' · ') || t('Artisan');
  }

  /** Nombre de filtres actifs, affiché sur le bouton Filtres replié (mobile). */
  get activeFilters(): number {
    return [
      this.tradeId != null,
      !this.near && (this.area.cityId ?? this.area.governorate) != null,
      !!this.near && this.radiusKm !== 25,
      this.availableNow, this.urgent, this.topRated
    ].filter(Boolean).length;
  }

  toggleFollow(a: ArtisanCard) {
    if (!this.auth.isLoggedIn()) { this.router.navigate(['/login']); return; }
    if (this.busy[a.userId]) return;
    const was = !!this.followed[a.userId];
    this.busy[a.userId] = true;
    const req = was ? this.api.unfollow(a.userId) : this.api.follow(a.userId);
    req.subscribe({
      next: () => { this.followed[a.userId] = !was; this.busy[a.userId] = false; },
      error: () => this.busy[a.userId] = false
    });
  }

  message(a: ArtisanCard) {
    if (!this.auth.isLoggedIn()) { this.router.navigate(['/login']); return; }
    this.api.startConversation(a.userId).subscribe(c => this.router.navigate(['/messages', c.id]));
  }

  ngOnInit() {
    this.ref.trades$.subscribe(t => this.trades = t);
    this.ref.cities$.subscribe(c => this.cities = c);
    // Réagit aux paramètres d'URL (?q=... ou ?tradeId=...) posés par la barre du header.
    this.route.queryParamMap.subscribe(p => {
      this.q = p.get('q') ?? '';
      const trade = p.get('tradeId');
      this.tradeId = trade ? +trade : null;
      const city = p.get('cityId');
      this.area = { cityId: city ? +city : null, governorate: p.get('governorate') };
      if (p.get('vue') === 'carte') this.view = 'map';
      this.load();
    });
  }
  ngOnDestroy() { this.destroyMap(); }

  /** Relance la recherche en reflétant le texte saisi dans l'URL. */
  applyQuery() {
    this.router.navigate(['/search'], {
      queryParams: { q: this.q.trim() || null, tradeId: this.tradeId ?? null },
      queryParamsHandling: 'merge'
    });
  }

  private filters(): ArtisanSearch {
    return {
      q: this.q.trim() || undefined,
      tradeId: this.tradeId ?? undefined,
      cityId: this.near ? undefined : this.area.cityId ?? undefined,
      governorate: this.near || this.area.cityId ? undefined : this.area.governorate ?? undefined,
      availability: this.availableNow ? 0 : undefined,
      urgent: this.urgent, topRated: this.topRated,
      lat: this.near?.lat, lng: this.near?.lng, radiusKm: this.near ? this.radiusKm ?? undefined : undefined
    };
  }

  load() {
    const seq = ++this.reqSeq;
    this.loading = true;
    const take = this.view === 'map' ? MAP_MAX : PAGE;
    this.api.searchArtisans({ ...this.filters(), skip: 0, take: take + 1 }).subscribe({
      next: r => {
        if (seq !== this.reqSeq) return;
        this.hasMore = this.view === 'list' && r.length > take;
        this.results = r.slice(0, take);
        this.loading = false;
        this.presence.track(this.results.slice(0, 100).map(x => x.userId));
        this.drawMarkers();
      },
      error: () => this.loading = false
    });
  }

  more() {
    const seq = this.reqSeq;
    this.loading = true;
    this.api.searchArtisans({ ...this.filters(), skip: this.results.length, take: PAGE + 1 }).subscribe({
      next: r => {
        if (seq !== this.reqSeq) return;
        this.hasMore = r.length > PAGE;
        const fresh = r.slice(0, PAGE).filter(a => !this.results.some(x => x.userId === a.userId));
        this.results = [...this.results, ...fresh];
        this.loading = false;
        this.presence.track(fresh.map(x => x.userId));
      },
      error: () => this.loading = false
    });
  }

  setView(v: 'list' | 'map') {
    if (this.view === v) return;
    this.view = v;
    // Reflète la vue dans l'URL (lien partageable, retour arrière) sans relancer la lecture des paramètres.
    const url = this.router.createUrlTree([], { relativeTo: this.route, queryParams: { vue: v === 'map' ? 'carte' : null }, queryParamsHandling: 'merge' });
    this.location.replaceState(this.router.serializeUrl(url));
    this.load();
  }

  // ---------- Position ----------
  locate() {
    if (!('geolocation' in navigator)) { this.geoError = t('Votre navigateur ne permet pas la localisation. Choisissez une ville.'); return; }
    this.locating = true;
    this.geoError = '';
    navigator.geolocation.getCurrentPosition(
      pos => this.zone.run(() => {
        this.locating = false;
        this.near = { lat: pos.coords.latitude, lng: pos.coords.longitude, label: 'ma position' };
        this.load();
      }),
      err => this.zone.run(() => {
        this.locating = false;
        this.geoError = err.code === err.PERMISSION_DENIED
          ? t('Localisation refusée. Choisissez une ville ci-dessous.')
          : t('Position introuvable. Choisissez une ville ci-dessous.');
      }),
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 }
    );
  }

  nearCity(id: number | null) {
    const c = this.cities.find(x => x.id === id);
    if (!c) return;
    this.near = { lat: c.latitude, lng: c.longitude, label: c.name };
    this.load();
  }

  clearNear() { this.near = null; this.load(); }

  distance(km: number) {
    return km < 1 ? t('moins de 1 km') : t('à {km} km', { km: num(km, { maximumFractionDigits: 1 }) });
  }

  // ---------- Carte (Leaflet chargé à la demande) ----------
  private async initMap(el: HTMLElement) {
    if (!this.L) {
      const mod: any = await import('leaflet');
      this.L = (mod.default ?? mod) as typeof Leaflet;
    }
    const L = this.L;
    if (this.map) return;
    this.zone.runOutsideAngular(() => {
      this.map = L.map(el, { zoomControl: true, attributionControl: true }).setView([36.8, 10.18], 10);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 18,
        attribution: '&copy; ' + t('Contributeurs') + ' <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'
      }).addTo(this.map);
      this.layer = L.layerGroup().addTo(this.map);
    });
    this.drawMarkers();
  }

  private destroyMap() {
    this.map?.remove();
    this.map = undefined;
    this.layer = undefined;
  }

  private drawMarkers() {
    const L = this.L, map = this.map, layer = this.layer;
    if (!L || !map || !layer) return;
    this.zone.runOutsideAngular(() => {
      layer.clearLayers();
      const pts: Leaflet.LatLngExpression[] = [];
      if (this.near) {
        const me = L.circleMarker([this.near.lat, this.near.lng], { radius: 9, color: '#fff', weight: 3, fillColor: '#1877F2', fillOpacity: 1 });
        // Libellé inséré en texte (jamais en HTML).
        const tip = document.createElement('span');
        tip.textContent = this.near.label === 'ma position' ? t('Vous êtes ici') : t(this.near.label);
        me.bindTooltip(tip);
        layer.addLayer(me);
        pts.push([this.near.lat, this.near.lng]);
        if (this.radiusKm) layer.addLayer(L.circle([this.near.lat, this.near.lng], { radius: this.radiusKm * 1000, color: '#1877F2', weight: 1, fillOpacity: 0.04 }));
      }
      for (const a of this.results) {
        if (a.lat == null || a.lng == null) continue;
        const m = L.circleMarker([a.lat, a.lng], {
          radius: 8, color: '#fff', weight: 2, fillOpacity: 1,
          fillColor: a.availability === 0 ? '#31A24C' : '#8A8D91'
        });
        m.bindPopup(() => this.popup(a), { closeButton: false, minWidth: 200 });
        layer.addLayer(m);
        pts.push([a.lat, a.lng]);
      }
      if (pts.length > 1 && !(this.near && this.radiusKm)) map.fitBounds(L.latLngBounds(pts), { padding: [30, 30], maxZoom: 13 });
      else if (this.near) map.setView([this.near.lat, this.near.lng], this.radiusKm && this.radiusKm <= 10 ? 12 : this.radiusKm && this.radiusKm <= 25 ? 11 : 9);
      else if (pts.length === 1) map.setView(pts[0], 12);
    });
  }

  /** Contenu de la bulle construit en DOM (noms insérés en texte, jamais en HTML). */
  private popup(a: ArtisanCard): HTMLElement {
    const box = document.createElement('div');
    box.className = 'map-pop';
    const name = document.createElement('strong');
    name.textContent = a.fullName + (a.isVerified ? ' ✓' : '');
    const trades = document.createElement('div');
    trades.textContent = this.tradeLabel(a);
    const meta = document.createElement('div');
    const reviews = tn(a.reviewsCount, '{n} avis', '{n} avis');
    const avail = a.availability === 0 ? t('Disponible') : t('Occupé');
    meta.textContent = `★ ${a.averageRating} (${reviews}) · ${avail}`
      + (a.distanceKm != null ? ` · ${this.distance(a.distanceKm)}` : '') + (a.acceptsUrgent ? ' · ' + t('Urgences') : '');
    const link = document.createElement('a');
    link.href = '/artisans/' + a.userId;
    link.textContent = t('Voir le profil');
    link.addEventListener('click', e => { e.preventDefault(); this.zone.run(() => this.router.navigate(['/artisans', a.userId])); });
    for (const n of [name, trades, meta, link]) box.appendChild(n);
    box.style.cssText = 'display:flex;flex-direction:column;gap:3px;font:13px system-ui,sans-serif;color:#65676B';
    name.style.cssText = 'font-size:15px;color:#050505';
    link.style.cssText = 'margin-top:4px;font-weight:600';
    return box;
  }

  stars(n: number) { const f = Math.round(n); return '★'.repeat(f) + '☆'.repeat(5 - f); }
  initials(name: string) { return initialsOf(name); }
}
