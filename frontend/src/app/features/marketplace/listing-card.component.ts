import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ListingCard } from '../../core/models/models';
import { I18N } from '../../core/i18n/i18n.pipes';
import { priceText } from './catalog';

/** Annonce dans une grille : photo carrée, prix, titre, ville. */
@Component({
  selector: 'app-listing-card',
  standalone: true,
  imports: [RouterLink, I18N],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
  <a class="lc" [routerLink]="['/marketplace', item.id]">
    <span class="lc-photo">
      <img [src]="item.photo" alt="" loading="lazy" decoding="async" />
      @if (item.status) { <b class="lc-flag" [class.sold]="item.status === 2">{{ (item.status === 2 ? 'Vendu' : 'Réservé') | t }}</b> }
    </span>
    <span class="lc-price"><strong>{{ price(item.price) }}</strong> @if (item.previousPrice) { <s>{{ price(item.previousPrice) }}</s> }</span>
    <span class="lc-title" dir="auto">{{ item.title }}</span>
    <span class="lc-city">{{ item.city | t }}</span>
  </a>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .lc { display: flex; flex-direction: column; color: var(--ink); text-decoration: none !important; }
    .lc-photo { position: relative; display: block; aspect-ratio: 1; border-radius: 8px; overflow: hidden; background: var(--btn-gray); margin-bottom: 8px; }
    .lc-photo img { width: 100%; height: 100%; object-fit: cover; display: block; transition: filter .15s; }
    .lc:hover img { filter: brightness(.95); }
    .lc-flag { position: absolute; top: 8px; inset-inline-start: 8px; padding: 3px 8px; border-radius: 6px; background: #fff; font-size: 13px; box-shadow: var(--shadow); }
    .lc-flag.sold { background: #1C1E21; color: #fff; }
    .lc-price { font-size: 17px; line-height: 1.25; }
    .lc-price s { color: var(--muted); font-size: 15px; margin-inline-start: 4px; }
    .lc-title { font-size: 15px; line-height: 1.3; margin-top: 2px; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .lc-city { font-size: 13px; color: var(--muted); margin-top: 2px; }
    @media (max-width: 768px) {
      .lc-photo { border-radius: 0; margin-bottom: 6px; }
      .lc-price, .lc-title, .lc-city { padding-inline: 8px; }
      .lc-price { font-size: 16px; }
      .lc-title { -webkit-line-clamp: 1; }
    }
  `]
})
export class ListingCardComponent {
  @Input({ required: true }) item!: ListingCard;
  price = priceText;
}
