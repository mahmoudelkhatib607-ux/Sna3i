import { Component, EventEmitter, Input, Output, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { City, Trade } from '../../core/models/models';
import { ANYWHERE, Area, PlacePickerComponent } from '../../shared/place-picker.component';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { ColorIconComponent, tradeIcon } from '../../shared/color-icon.component';
import { PopularHashtagsComponent } from './popular-hashtags.component';
import { I18N } from '../../core/i18n/i18n.pipes';

const TRADE_COLORS = ['#1877F2', '#45BD62', '#F5A623', '#E4405F', '#9360F7', '#2ABBA7', '#FB724B', '#0A7CFF', '#8C6B4F', '#FF66BF'];

/** Colonne gauche du fil : raccourcis vers les pages, filtres par métier et par ville. */
@Component({
  selector: 'app-feed-sidebar',
  imports: [PlacePickerComponent, FormsModule, RouterLink, IconComponent, AvatarComponent, ColorIconComponent, PopularHashtagsComponent, I18N],
  template: `
  <aside class="home-left">
    @if (auth.isLoggedIn()) {
      @if (auth.isArtisan) {
        <a class="side-item" [routerLink]="['/artisans', auth.userId]">
          <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="36" />
          <span class="side-label strong">{{ auth.fullName() }}</span>
        </a>
      } @else {
        <div class="side-item static">
          <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="36" />
          <span class="side-label strong">{{ auth.fullName() }}</span>
        </div>
      }
    }
    <a class="side-item" routerLink="/search">
      <app-color-icon name="artisans" [size]="36" />
      <span class="side-label">{{ 'Trouver un artisan' | t }}</span>
    </a>
    <a class="side-item" routerLink="/marketplace">
      <app-color-icon name="market" [size]="36" />
      <span class="side-label">{{ 'Marketplace' | t }}</span>
    </a>
    @if (auth.isLoggedIn()) {
      <a class="side-item" routerLink="/messages">
        <app-color-icon name="messages" [size]="36" />
        <span class="side-label">{{ 'Messages' | t }}</span>
      </a>
      <a class="side-item" routerLink="/demandes">
        <app-color-icon name="jobs" [size]="36" />
        <span class="side-label">{{ 'Demandes de travaux' | t }}</span>
      </a>
      <a class="side-item" routerLink="/agenda">
        <app-color-icon name="agenda" [size]="36" />
        <span class="side-label">{{ 'Agenda' | t }}</span>
      </a>
      <a class="side-item" routerLink="/notifications">
        <app-color-icon name="notifications" [size]="36" />
        <span class="side-label">{{ 'Notifications' | t }}</span>
      </a>
      @if (auth.isArtisan) {
        <a class="side-item" routerLink="/tableau-de-bord">
          <app-color-icon name="dashboard" [size]="36" />
          <span class="side-label">{{ 'Tableau de bord' | t }}</span>
        </a>
        <a class="side-item" routerLink="/profile">
          <app-color-icon name="pro" [size]="36" />
          <span class="side-label">{{ 'Profil professionnel' | t }}</span>
        </a>
        <a class="side-item" routerLink="/verification">
          <app-color-icon name="verify" [size]="36" />
          <span class="side-label">{{ 'Vérification' | t }}</span>
        </a>
      }
      @if (auth.isStaff) {
        <a class="side-item" routerLink="/admin">
          <app-color-icon name="admin" [size]="36" />
          <span class="side-label">{{ 'Administration' | t }}</span>
        </a>
      }
    } @else {
      <a class="side-item" routerLink="/login">
        <app-color-icon name="login" [size]="36" />
        <span class="side-label">{{ 'Se connecter' | t }}</span>
      </a>
      <a class="side-item" routerLink="/register">
        <app-color-icon name="register" [size]="36" />
        <span class="side-label">{{ 'Créer un compte' | t }}</span>
      </a>
    }

    <div class="side-divider"></div>
    <h3 class="side-title">{{ 'Vos raccourcis métiers' | t }}</h3>
    <button class="side-item compact" [class.active]="tradeId === null" (click)="tradeChange.emit(null)">
      <app-color-icon name="trades" [size]="36" />
      <span class="side-label">{{ 'Tous les métiers' | t }}</span>
    </button>
    @for (t of visibleTrades; track t.id) {
      <button class="side-item compact" [class.active]="tradeId === t.id" (click)="tradeChange.emit(t.id)">
        @if (tradeIconOf(t.name); as ic) {
          <app-color-icon [name]="ic" [size]="36" />
        } @else {
          <span class="side-ic square" [style.background]="tradeColor(t.id)"><app-icon name="wrench" [size]="18" /></span>
        }
        <span class="side-label">{{ t.name | t }}</span>
      </button>
    }
    @if (trades.length > 6) {
      <button class="side-item compact" (click)="showAllTrades = !showAllTrades">
        <span class="side-ic gray"><app-icon [name]="showAllTrades ? 'chevronUp' : 'chevronDown'" [size]="24" /></span>
        <span class="side-label">{{ (showAllTrades ? 'Voir moins' : 'Voir plus') | t }}</span>
      </button>
    }

    <app-popular-hashtags />

    <div class="side-divider"></div>
    <h3 class="side-title">{{ 'Ville' | t }}</h3>
    <div class="side-select">
      <app-icon name="place" [size]="20" />
      <app-place-picker [cities]="cities" [area]="area" (areaChange)="areaChange.emit($event)" />
    </div>
    <div class="side-foot">{{ 'YedPro · Artisans de Tunisie © 2026' | t }}</div>
  </aside>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    /* L'élément hôte s'efface : la colonne reste une cellule de la grille du fil. */
    :host { display: contents; }
    .home-left {
      position: sticky; top: var(--topbar-h); align-self: start;
      height: calc(100vh - var(--topbar-h)); overflow-y: auto; padding: 16px 8px 8px;
      scrollbar-color: transparent transparent;
    }
    .home-left:hover { scrollbar-color: #BCC0C4 transparent; }
    .home-left .side-item { min-height: 56px; font-size: 15px; }
    .home-left .side-item.compact { min-height: 52px; }
    .side-item.static { cursor: default; }
    .side-item.static:hover { background: none; }
    .side-label.strong { font-weight: 600; }
    .side-select {
      display: flex; align-items: center; gap: 8px; padding: 0 8px; color: var(--muted);
    }
    .side-select app-place-picker { flex: 1; }
    @media (max-width: 900px) { .home-left { display: none; } }
  `]
})
export class FeedSidebarComponent {
  @Input() trades: Trade[] = [];
  @Input() cities: City[] = [];
  @Input() tradeId: number | null = null;
  @Input() area: Area = ANYWHERE;
  @Output() tradeChange = new EventEmitter<number | null>();
  @Output() areaChange = new EventEmitter<Area>();

  auth = inject(AuthService);
  showAllTrades = false;
  get visibleTrades(): Trade[] { return this.showAllTrades ? this.trades : this.trades.slice(0, 6); }
  tradeColor(id: number) { return TRADE_COLORS[id % TRADE_COLORS.length]; }
  /** Vignette illustrée du métier (null → carré coloré + clé par défaut). */
  tradeIconOf(name: string) { return tradeIcon(name); }
}
