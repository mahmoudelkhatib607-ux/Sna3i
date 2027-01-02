import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ListingCard, ListingStatus } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { ToastService } from '../../shared/toast.service';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { priceText, publishedText } from './catalog';
import { ListingCardComponent } from './listing-card.component';

/** « Mes annonces » (gérer ce que je vends) et « Annonces enregistrées ». */
@Component({
  selector: 'app-my-listings',
  imports: [RouterLink, IconComponent, ListingCardComponent, I18N],
  template: `
  <div class="ml">
    <a class="ml-back m-hide" routerLink="/marketplace"><app-icon name="chevronLeft" [size]="16" class="rtl-flip" /> {{ 'Marketplace' | t }}</a>
    <header class="ml-head">
      <h1 class="m-hide">{{ (saved ? 'Annonces enregistrées' : 'Mes annonces') | t }}</h1>
      <a class="btn btn-primary" routerLink="/marketplace/vendre"><app-icon name="plus" [size]="18" /> {{ 'Créer une annonce' | t }}</a>
    </header>
    @if (loading) { <p class="muted ml-pad">{{ 'Chargement…' | t }}</p> }
    @else if (failed) { <div class="card empty-state"><p>{{ 'Impossible de charger les annonces.' | t }}</p><button class="btn btn-secondary" (click)="load()">{{ 'Réessayer' | t }}</button></div> }
    @else if (!items.length) {
      <div class="card empty-state">
        <div class="empty-ic"><app-icon [name]="saved ? 'bookmark' : 'tag'" [size]="36" /></div>
        <h3>{{ (saved ? 'Aucune annonce enregistrée' : 'Vous ne vendez rien pour le moment') | t }}</h3>
        <p>{{ (saved ? 'Enregistrez une annonce pour la retrouver ici.' : 'Outils, restes de chantier, meubles faits à l’atelier : publiez une annonce en une minute.') | t }}</p>
        @if (saved) { <a class="btn btn-secondary" routerLink="/marketplace">{{ 'Voir les annonces' | t }}</a> }
      </div>
    } @else if (saved) {
      <div class="ml-grid">@for (l of items; track l.id) { <app-listing-card [item]="l" /> }</div>
    } @else {
      @for (l of items; track l.id) {
        <article class="card ml-row">
          <a class="ml-photo" [routerLink]="['/marketplace', l.id]"><img [src]="l.photo" alt="" loading="lazy" /></a>
          <div class="ml-info">
            <a [routerLink]="['/marketplace', l.id]" dir="auto"><strong>{{ l.title }}</strong></a>
            <span>{{ price(l.price) }} @if (l.previousPrice) { <s class="muted">{{ price(l.previousPrice) }}</s> }</span>
            @if (l.isWithdrawn) { <small class="ml-off"><strong>{{ 'Retirée par YedPro' | t }}</strong> — <span dir="auto">{{ l.withdrawalReason }}</span></small> }
            @else { <small class="muted">{{ (l.status === 2 ? 'Vendu' : l.status === 1 ? 'Réservé' : 'Disponible') | t }} · {{ published(l.createdAt) }}</small> }
            <div class="ml-actions">
              @if (l.isWithdrawn) {} @else if (l.status !== 2) {
                <button class="btn btn-secondary btn-sm" [disabled]="busy === l.id" (click)="mark(l, 2)"><app-icon name="check" [size]="16" /> {{ 'Marquer comme vendu' | t }}</button>
                <button class="btn btn-ghost btn-sm" [disabled]="busy === l.id" (click)="mark(l, l.status === 1 ? 0 : 1)">{{ (l.status === 1 ? 'Rendre disponible' : 'Marquer comme réservé') | t }}</button>
              } @else {
                <button class="btn btn-secondary btn-sm" [disabled]="busy === l.id" (click)="mark(l, 0)">{{ 'Remettre en vente' | t }}</button>
              }
              <a class="btn btn-ghost btn-sm" [routerLink]="['/marketplace', l.id, 'modifier']"><app-icon name="edit" [size]="16" /> {{ 'Modifier' | t }}</a>
              <button class="btn btn-ghost btn-sm" [disabled]="busy === l.id" (click)="remove(l)" [attr.aria-label]="'Supprimer l’annonce' | t"><app-icon name="trash" [size]="16" /></button>
            </div>
          </div>
        </article>
      }
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .ml { max-width: 860px; margin: 20px auto; padding: 0 12px; }
    .ml-back { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; margin-bottom: 8px; }
    .ml-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-bottom: 16px; }
    .ml-head h1 { font-size: 24px; margin: 0; }
    .ml-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 20px 10px; }
    .ml-row { display: flex; gap: 14px; margin-bottom: 12px; padding: 12px; }
    .ml-photo { flex-shrink: 0; width: 116px; height: 116px; border-radius: 8px; overflow: hidden; background: var(--btn-gray); }
    .ml-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .ml-info { min-width: 0; flex: 1; display: flex; flex-direction: column; gap: 3px; }
    .ml-info > a { color: var(--ink); font-size: 17px; overflow-wrap: anywhere; }
    .ml-off { color: #B3261E; background: #FDE8EB; border-radius: 6px; padding: 6px 10px; overflow-wrap: anywhere; }
    .ml-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: auto; padding-top: 8px; }
    @media (max-width: 768px) {
      .ml { margin: 0; padding: 0; }
      .ml-head { padding: 12px; margin: 0; }
      .ml-head .btn { width: 100%; }
      .ml-pad { padding: 0 12px; }
      .ml-grid { grid-template-columns: 1fr 1fr; gap: 16px 2px; background: #fff; }
      .ml-row { border-radius: 0; box-shadow: none; margin-bottom: 6px; }
      .ml-photo { width: 92px; height: 92px; }
      .empty-state { border-radius: 0; box-shadow: none; }
    }
  `]
})
export class MyListingsComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly saved = !!inject(ActivatedRoute).snapshot.data['saved'];
  price = priceText;
  published = publishedText;
  items: ListingCard[] = [];
  loading = true;
  failed = false;
  busy = '';

  ngOnInit() { this.load(); }
  load() {
    this.loading = true;
    this.failed = false;
    (this.saved ? this.api.savedListings() : this.api.myListings()).subscribe({
      next: l => { this.items = l; this.loading = false; },
      error: () => { this.loading = false; this.failed = true; }
    });
  }

  mark(l: ListingCard, status: ListingStatus) {
    this.busy = l.id;
    this.api.setListingStatus(l.id, status).subscribe({
      next: () => { l.status = status; this.busy = ''; this.toast.show(t('Annonce mise à jour.')); },
      error: e => { this.busy = ''; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }

  remove(l: ListingCard) {
    if (!confirm(t('Supprimer définitivement cette annonce ?'))) return;
    this.busy = l.id;
    this.api.deleteListing(l.id).subscribe({
      next: () => { this.items = this.items.filter(x => x.id !== l.id); this.busy = ''; this.toast.show(t('Annonce supprimée.')); },
      error: e => { this.busy = ''; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
