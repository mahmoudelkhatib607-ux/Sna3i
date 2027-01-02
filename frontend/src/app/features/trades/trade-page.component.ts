import { Component, DestroyRef, inject, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { combineLatest, map, of, switchMap, tap } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { PageMeta } from '../../core/services/page-meta.service';
import { ReferenceService } from '../../core/services/reference.service';
import { ArtisanCard, Trade } from '../../core/models/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { slug, tradeAt } from '../../core/i18n/trade-place';

const SHOWN = 30;

/** Page publique d'un métier : /metiers/plombier (toute la Tunisie) ou /metiers/plombier/sfax. */
@Component({
  selector: 'app-trade-page',
  imports: [RouterLink, AvatarComponent, IconComponent, I18N],
  template: `
  <div class="tp">
    @if (trade) {
      <header class="card tp-head">
        <h1>{{ heading }}</h1>
        <p class="muted">{{ 'Comparez les avis et les réalisations, puis demandez un devis.' | t }}</p>
        <a class="btn btn-primary" routerLink="/search" [queryParams]="{ tradeId: trade.id, governorate: governorate }"><app-icon name="search" [size]="16" /> {{ 'Affiner la recherche' | t }}</a>
      </header>

      @for (a of artisans; track a.userId) {
        <a class="card tp-card" [routerLink]="['/artisans', a.userId]">
          <app-avatar [name]="a.fullName" [src]="a.avatarUrl" [size]="56" />
          <span class="tp-body">
            <strong>{{ a.fullName }} @if (a.isVerified) { <span class="verified-badge" [title]="'Artisan vérifié' | t"><app-icon name="check" [size]="10" /></span> }</strong>
            <span class="muted">{{ tradesOf(a) }}</span>
            <span class="muted">
              @if (a.cityName) { {{ a.cityName | t }} · }
              @if (a.reviewsCount) { <span class="stars">★</span> {{ a.averageRating }} ({{ a.reviewsCount | tn: '{n} avis' : '{n} avis' }}) } @else { {{ 'Pas encore d’avis' | t }} }
            </span>
          </span>
        </a>
      } @empty {
        @if (!loading) {
          <div class="card empty-state">
            <div class="empty-ic"><app-icon name="search" [size]="36" /></div>
            <h3>{{ 'Aucun artisan ici pour le moment' | t }}</h3>
            <p>{{ 'Choisissez un autre gouvernorat ci-dessous.' | t }}</p>
          </div>
        }
      }

      <nav class="card tp-links" [attr.aria-label]="'Autres gouvernorats' | t">
        <h2>{{ 'Autres gouvernorats' | t }}</h2>
        @if (governorate) { <a [routerLink]="['/metiers', slug(trade.name)]">{{ 'Toute la Tunisie' | t }}</a> }
        @for (g of governorates; track g) {
          @if (g !== governorate) { <a [routerLink]="['/metiers', slug(trade.name), slug(g)]">{{ g | t }}</a> }
        }
        <h2>{{ 'Autres métiers' | t }}</h2>
        @for (o of trades; track o.id) {
          @if (o.id !== trade.id) { <a [routerLink]="governorate ? ['/metiers', slug(o.name), slug(governorate)] : ['/metiers', slug(o.name)]">{{ o.name | t }}</a> }
        }
      </nav>
    } @else if (!loading) {
      <div class="card empty-state">
        <div class="empty-ic"><app-icon name="search" [size]="36" /></div>
        <h3>{{ 'Cette page n’existe pas' | t }}</h3>
        <a routerLink="/search" class="btn btn-primary">{{ 'Rechercher un artisan' | t }}</a>
      </div>
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .tp { max-width: 680px; margin: 20px auto 40px; padding: 0 12px; }
    .tp-head { padding: 16px; margin-bottom: 12px; }
    .tp-head h1 { margin: 0; font-size: 24px; }
    .tp-head p { margin: 4px 0 12px; }
    .tp-card { display: flex; align-items: center; gap: 12px; padding: 14px 16px; margin-bottom: 8px; color: var(--ink); text-decoration: none !important; }
    .tp-card:hover { background: var(--hover); }
    .tp-body { display: flex; flex-direction: column; min-width: 0; font-size: 13px; gap: 2px; }
    .tp-body strong { font-size: 17px; font-weight: 600; }
    .tp-links { padding: 4px 16px 16px; margin-top: 16px; }
    .tp-links h2 { font-size: 16px; margin: 14px 0 8px; }
    .tp-links a { display: inline-block; padding: 6px 12px; margin-block: 0 6px; margin-inline: 0 6px; border-radius: 16px; background: var(--btn-gray); color: var(--ink); font-size: 14px; }
    @media (max-width: 768px) {
      .tp { margin: 0; padding: 0; }
      .tp-head, .tp-links { margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .tp-card { margin: 0; border-radius: 0; box-shadow: none; padding: 12px; border-bottom: 1px solid var(--line-soft); }
      .tp-links { border-top: 6px solid var(--gap); }
    }
  `]
})
export class TradePageComponent {
  private api = inject(ApiService);
  private meta = inject(PageMeta);
  trades: Trade[] = [];
  governorates: string[] = [];
  trade?: Trade;
  governorate: string | null = null;
  artisans: ArtisanCard[] = [];
  heading = '';
  loading = true;
  slug = slug;

  constructor(route: ActivatedRoute, ref: ReferenceService, destroy: DestroyRef) {
    combineLatest([route.paramMap, ref.trades$, ref.cities$]).pipe(
      tap(([p, trades, cities]) => {
        this.trades = trades;
        this.governorates = [...new Set(cities.map(c => c.governorate))].sort((a, b) => t(a).localeCompare(t(b)));
        const place = p.get('governorate');
        this.governorate = this.governorates.find(g => slug(g) === place) ?? null;
        this.trade = place && !this.governorate ? undefined : trades.find(x => slug(x.name) === p.get('trade'));
        this.artisans = [];
        this.loading = true;
        this.heading = this.trade ? tradeAt(t(this.trade.name), this.governorate) : '';
        this.meta.set({ title: this.heading || t('Page introuvable') });
      }),
      switchMap(() => this.trade
        ? this.api.searchArtisans({ tradeId: this.trade.id, governorate: this.governorate ?? undefined, take: SHOWN })
        : of([] as ArtisanCard[])),
      map(list => { this.artisans = list; this.loading = false; }),
      takeUntilDestroyed(destroy)
    ).subscribe({ error: () => this.loading = false });
  }

  tradesOf(a: ArtisanCard) { return a.trades.map(x => t(x)).join(' · '); }
}
