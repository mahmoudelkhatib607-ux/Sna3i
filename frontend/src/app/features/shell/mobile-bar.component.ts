import { Component, EventEmitter, HostListener, Input, Output, ViewChild, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { PageMeta } from '../../core/services/page-meta.service';
import { InboxService } from '../../core/services/inbox.service';
import { SearchBarComponent } from '../search/search-bar.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Pages ouvertes depuis la barre du bas : menu à gauche plutôt que flèche de retour. */
const ROOTS = ['/feed', '/demandes', '/search', '/marketplace', '/agenda', '/notifications', '/admin'];

/**
 * Barre du haut du téléphone. Accueil : menu, nom de l'appli, créer, rechercher, messages (se cache quand on descend).
 * Profil : posée sur la couverture. Autres pages : retour et titre.
 */
@Component({
  selector: 'app-mobile-bar',
  imports: [RouterLink, SearchBarComponent, IconComponent, I18N],
  template: `
  <header class="mb" [class.home]="home" [class.over]="page.cover() && !scrolled()" [class.away]="home && away()">
    @if (root || mine) {
      <button class="mb-btn" (click)="menu.emit()" [attr.aria-label]="'Menu' | t"><app-icon name="menu" [size]="28" /></button>
    } @else {
      <button class="mb-btn" (click)="back()" [attr.aria-label]="'Retour' | t"><app-icon name="arrowLeft" [size]="26" class="rtl-flip" /></button>
    }
    @if (home) { <a class="mb-brand" routerLink="/feed" (click)="top()">yedpro</a> }
    @else { <h1 class="mb-title" dir="auto">{{ page.cover() && !scrolled() ? '' : title }}</h1> }

    @if (auth.isLoggedIn()) {
      @if (home) {
        @if (auth.isArtisan) {
          <a class="mb-btn" routerLink="/feed" [queryParams]="{ creer: 1 }" [attr.aria-label]="'Créer une publication' | t"><app-icon name="addSquare" [size]="29" /></a>
        } @else {
          <a class="mb-btn" routerLink="/demandes" [queryParams]="{ nouvelle: 1 }" [attr.aria-label]="'Publier une demande de travaux' | t"><app-icon name="addSquare" [size]="29" /></a>
        }
      }
      @if (mine) {
        <a class="mb-btn" routerLink="/profile" [attr.aria-label]="'Modifier mon profil' | t"><app-icon name="edit" [size]="24" /></a>
      }
      <button class="mb-btn" (click)="search.openMobile()" [attr.aria-label]="'Rechercher' | t"><app-icon name="search" [size]="28" /></button>
      @if (root) {
        <a class="mb-btn" routerLink="/messages" [attr.aria-label]="'Messages' | t">
          <app-icon name="chat" [size]="28" />
          @if (inbox.unread() > 0) { <span class="mb-badge">{{ inbox.unread() > 9 ? '9+' : inbox.unread() }}</span> }
        </a>
      }
    } @else {
      <button class="mb-btn" (click)="search.openMobile()" [attr.aria-label]="'Rechercher' | t"><app-icon name="search" [size]="28" /></button>
      @if (home) { <a class="btn btn-primary mb-login" routerLink="/login">{{ 'Se connecter' | t }}</a> }
    }
  </header>
  <app-search-bar #search class="mb-search" />
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .mb {
      position: fixed; top: 0; inset-inline: 0; z-index: 100; height: calc(var(--topbar-h) + env(safe-area-inset-top));
      padding: env(safe-area-inset-top) 6px 0; display: flex; align-items: center; gap: 2px;
      background: #fff; border-bottom: 1px solid var(--line-soft); transition: transform .2s ease, background .2s ease;
    }
    .mb.home { border-bottom-color: transparent; }
    .mb.away { transform: translateY(-100%); }
    .mb-btn {
      position: relative; width: 46px; height: 46px; border: none; background: none; padding: 0; border-radius: 50%; flex-shrink: 0;
      color: #1C1E21; display: inline-flex; align-items: center; justify-content: center; cursor: pointer; text-decoration: none !important;
      -webkit-tap-highlight-color: transparent;
    }
    .mb-btn:active { background: var(--hover); }
    .mb-brand { flex: 1; color: var(--blue); font-size: 31px; font-weight: 800; letter-spacing: -1.2px; line-height: 1; text-decoration: none !important; padding-bottom: 4px; }
    .mb-title { flex: 1; min-width: 0; margin: 0; font-size: 20px; font-weight: 700; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mb-badge {
      position: absolute; top: 1px; inset-inline-end: -1px; min-width: 20px; height: 20px; padding: 0 5px; border-radius: 10px; background: var(--red);
      color: #fff; font-size: 12px; font-weight: 700; line-height: 20px; text-align: center; box-shadow: 0 0 0 2px #fff;
    }
    .mb-login { height: 34px; margin-inline-end: 6px; }
    /* Profil : icônes blanches posées sur la couverture */
    .mb.over { background: linear-gradient(rgba(0,0,0,.35), transparent); border-bottom-color: transparent; }
    .mb.over .mb-btn { color: #fff; }
    .mb.over .mb-btn:active { background: rgba(255,255,255,.2); }
    .mb-search { position: absolute; }
  `]
})
export class MobileBarComponent {
  @Input({ required: true }) path = '';
  @Input() title = '';
  @Output() menu = new EventEmitter<void>();
  @ViewChild('search') searchBar?: SearchBarComponent;

  auth = inject(AuthService);
  page = inject(PageMeta);
  inbox = inject(InboxService);
  private location = inject(Location);
  private router = inject(Router);
  scrolled = signal(false);
  away = signal(false);
  private lastY = 0;
  /** Pages ouvertes depuis l'arrivée sur le site : sans historique, « retour » mène à l'accueil. */
  private visited = 0;

  constructor() {
    this.router.events.subscribe(e => {
      if (e instanceof NavigationEnd) { this.visited++; this.away.set(false); this.lastY = 0; }
    });
  }

  get home() { return this.path === '/feed'; }
  get root() { return ROOTS.includes(this.path); }
  get mine() { return !!this.auth.userId && this.path === '/artisans/' + this.auth.userId; }

  top() { if (this.home) window.scrollTo({ top: 0, behavior: 'smooth' }); }
  back() {
    // Dans l'administration, on remonte d'un niveau : une fiche vers la liste (avec ses filtres), une rubrique vers le tableau de bord.
    const sheet = this.path.startsWith('/admin/utilisateurs/');
    if (this.path.startsWith('/admin/') && !(sheet && this.visited > 1)) {
      this.router.navigateByUrl(sheet ? (this.auth.isAdmin ? '/admin/utilisateurs' : '/admin/signalements') : '/admin');
      return;
    }
    if (this.visited > 1) this.location.back();
    else this.router.navigateByUrl('/feed');
  }

  @HostListener('window:scroll')
  onScroll() {
    const y = Math.max(0, window.scrollY);
    this.scrolled.set(y > 150);
    if (Math.abs(y - this.lastY) < 8) return;
    this.away.set(y > this.lastY && y > 80);
    this.lastY = y;
  }
}
