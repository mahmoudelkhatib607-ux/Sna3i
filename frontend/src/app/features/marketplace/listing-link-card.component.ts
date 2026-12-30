import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, catchError, of, shareReplay } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { Listing } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { priceText } from './catalog';

const cache = new Map<string, Observable<Listing | null>>();

/** Annonce dont on parle dans une discussion (carte envoyée quand un acheteur écrit au vendeur). */
@Component({
  selector: 'app-listing-link-card',
  standalone: true,
  imports: [RouterLink, IconComponent, I18N],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
  @if (loaded) {
    @if (listing; as l) {
      <a class="lk" [routerLink]="['/marketplace', l.id]">
        @if (!compact) { <img [src]="l.photos[0]" alt="" loading="lazy" /> }
        <span class="lk-body">
          <span class="lk-kicker"><app-icon name="market" [size]="14" /> {{ 'Marketplace' | t }}</span>
          <strong dir="auto">{{ l.title }}</strong>
          <span class="lk-meta">{{ price(l.price) }} · {{ l.city | t }}@if (l.status) { · {{ (l.status === 2 ? 'Vendu' : 'Réservé') | t }} }</span>
        </span>
      </a>
    } @else {
      <div class="lk lk-gone"><app-icon name="market" [size]="16" /> {{ 'Annonce indisponible' | t }}</div>
    }
  } @else {
    <div class="lk lk-gone">{{ 'Chargement…' | t }}</div>
  }
  `,
  styles: [`
    :host { display: block; width: 260px; max-width: 100%; }
    .lk { display: flex; flex-direction: column; background: #fff; border: 1px solid var(--line-soft); border-radius: 12px; overflow: hidden; color: #050505; text-decoration: none !important; }
    .lk img { width: 100%; height: 150px; object-fit: cover; display: block; }
    .lk-body { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; }
    .lk-kicker { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; font-weight: 600; color: #0064D1; }
    .lk strong { font-size: 14px; line-height: 1.25; overflow-wrap: anywhere; }
    .lk-meta { font-size: 13px; color: #65676B; }
    .lk-gone { flex-direction: row; align-items: center; gap: 6px; padding: 10px; font-size: 13px; color: #65676B; }
  `]
})
export class ListingLinkCardComponent implements OnChanges {
  @Input({ required: true }) listingId!: string;
  @Input() compact = false;
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  price = priceText;
  listing: Listing | null = null;
  loaded = false;

  ngOnChanges() {
    if (!cache.has(this.listingId))
      cache.set(this.listingId, this.api.listing(this.listingId).pipe(catchError(() => of(null)), shareReplay(1)));
    cache.get(this.listingId)!.subscribe(l => { this.listing = l; this.loaded = true; this.cdr.markForCheck(); });
  }
}
