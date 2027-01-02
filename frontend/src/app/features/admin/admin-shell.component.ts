import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../core/services/auth.service';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { AdminBadgesService } from './admin-badges.service';

interface Page { path: string; label: string; short: string; icon: string; admin?: boolean; }
/** Onglets sur téléphone : au-delà, les suivants passent dans « Plus ». */
const TABS = 5;

/** Cadre de l'administration : menu à gauche (sur téléphone : onglets toujours visibles en haut, et « Plus ») et page choisie. */
@Component({
  selector: 'app-admin',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent, I18N],
  template: `
  <div class="ad">
    <nav class="ad-nav" [style.--tabs]="hasMore ? 6 : pages.length" [attr.aria-label]="'Administration' | t">
      <h2 class="m-hide">{{ 'Administration' | t }}</h2>
      @for (p of pages; track p.path; let i = $index) {
        <a [routerLink]="p.path" routerLinkActive="on" [class.later]="hasMore && i >= tabs" [class.shown]="open" [routerLinkActiveOptions]="{ exact: p.path === '/admin' }" ariaCurrentWhenActive="page">
          <span class="ad-ic"><app-icon [name]="p.icon" [size]="20" /></span>
          <span class="ad-long">{{ p.label }}</span><span class="ad-short">{{ p.short }}</span>
          @if (count(p.path); as n) { <em>{{ n }}</em> }
        </a>
      }
      @if (hasMore) {
        <button class="ad-more" [class.on]="open || inMore" [attr.aria-expanded]="open" (click)="toggle()">
          <span class="ad-ic"><app-icon [name]="open ? 'close' : 'menu'" [size]="20" /></span><span class="ad-short">{{ 'Plus' | t }}</span>
          @if (waiting; as n) { <em>{{ n }}</em> }
        </button>
      }
    </nav>
    @if (open) { <div class="ad-veil" (click)="toggle()"></div> }
    <section class="ad-page"><router-outlet /></section>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .ad { display: flex; align-items: flex-start; }
    .ad-nav { position: sticky; top: var(--topbar-h); width: 270px; flex: none; height: calc(100vh - var(--topbar-h)); overflow: auto; background: #fff; padding: 14px 8px; border-inline-end: 1px solid var(--line-soft); }
    .ad-nav h2 { font-size: 22px; margin: 2px 10px 12px; }
    .ad-nav a { display: flex; align-items: center; gap: 12px; padding: 7px 10px; border-radius: 8px; font-weight: 600; color: var(--ink); text-decoration: none; }
    .ad-nav a:hover { background: var(--hover); }
    .ad-nav a.on { background: var(--blue-soft); color: var(--blue-text); }
    .ad-ic { width: 36px; height: 36px; flex: none; border-radius: 50%; background: var(--btn-gray); display: grid; place-items: center; }
    .on .ad-ic { background: var(--blue); color: #fff; }
    .ad-nav em { margin-inline-start: auto; font-style: normal; font-size: 12px; background: var(--red); color: #fff; border-radius: 12px; padding: 1px 8px; }
    .ad-page { flex: 1; min-width: 0; padding: 20px; max-width: 1330px; }
    @media (max-width: 1100px) and (min-width: 769px) { .ad-nav { width: 220px; } .ad-page { padding: 14px; } }
    .ad-short, .ad-more, .ad-veil { display: none; }
    @media (max-width: 768px) {
      .ad { display: block; }
      .ad-nav { top: calc(var(--topbar-h) + env(safe-area-inset-top)); z-index: 60; width: auto; height: auto; display: grid; grid-template-columns: repeat(var(--tabs), minmax(0, 1fr)); overflow: visible; padding: 0; border: none; border-bottom: 1px solid var(--line-soft); }
      .ad-nav a, .ad-more { position: relative; display: flex; align-items: center; flex-direction: column; gap: 2px; padding: 7px 1px 6px; border-radius: 0; font-size: 11px; font-weight: 600; color: var(--muted); border: none; border-bottom: 3px solid transparent; background: none; }
      .ad-nav a.on, .ad-more.on { background: none; border-color: var(--blue); color: var(--blue-text); }
      .ad-ic, .on .ad-ic { width: 26px; height: 24px; background: none; color: inherit; }
      .ad-long { display: none; }
      .ad-short { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ad-nav em { position: absolute; top: 3px; inset-inline-start: 54%; margin: 0; padding: 0 5px; font-size: 11px; line-height: 16px; box-shadow: 0 0 0 2px #fff; }
      .ad-page { padding: 12px 0; }
      /* « Plus » : les autres rubriques, en lignes sous les onglets */
      .ad-more { grid-row: 1; grid-column: 6; }
      .ad-nav a.later { display: none; }
      .ad-nav a.later.shown { display: flex; grid-column: 1 / -1; flex-direction: row; gap: 12px; min-height: 48px; padding: 6px 16px; font-size: 16px; color: var(--ink); border-bottom: 1px solid var(--line-soft); }
      .ad-nav a.later.on { color: var(--blue-text); background: var(--blue-soft); }
      .later .ad-long { display: block; }
      .later .ad-short { display: none; }
      .ad-nav .later em { position: static; margin-inline-start: auto; box-shadow: none; }
      .ad-veil { display: block; position: fixed; inset: 0; z-index: 55; background: rgba(0, 0, 0, .4); }
    }
  `]
})
export class AdminShellComponent {
  private badges = inject(AdminBadgesService);
  private router = inject(Router);
  readonly tabs = TABS;
  open = false;
  readonly pages: Page[] = ([
    { path: '/admin', label: t('Tableau de bord'), short: t('Chiffres'), icon: 'chart' },
    { path: '/admin/annonces', label: t('Annonces'), short: t('Annonces'), icon: 'market' },
    { path: '/admin/utilisateurs', label: t('Utilisateurs'), short: t('Comptes'), icon: 'people', admin: true },
    { path: '/admin/signalements', label: t('Signalements'), short: t('Signalés'), icon: 'flag' },
    { path: '/admin/verifications', label: t('Vérifications'), short: t('Badges'), icon: 'idCard' },
    { path: '/admin/aide', label: t('Demandes d’aide'), short: t('Aide'), icon: 'comment' },
    { path: '/admin/message', label: t('Message à tous'), short: t('Message'), icon: 'campaign', admin: true },
    { path: '/admin/historique', label: t('Historique'), short: t('Historique'), icon: 'clock', admin: true },
    { path: '/admin/catalogue', label: t('Métiers et catégories'), short: t('Métiers'), icon: 'wrench', admin: true },
    { path: '/admin/mots-interdits', label: t('Mots interdits'), short: t('Mots'), icon: 'eyeOff', admin: true },
    { path: '/admin/equipe', label: t('Équipe'), short: t('Équipe'), icon: 'shield', admin: true }
  ] as Page[]).filter(p => !p.admin || inject(AuthService).isAdmin);
  readonly hasMore = this.pages.length > 6;

  constructor() {
    this.badges.refresh();
    this.router.events.pipe(filter(e => e instanceof NavigationEnd), takeUntilDestroyed()).subscribe(() => this.open = false);
  }

  toggle() { this.open = !this.open; }
  get inMore() { return this.pages.slice(TABS).some(p => this.router.url.startsWith(p.path)); }
  /** Ce qui attend dans les rubriques rangées sous « Plus ». */
  get waiting() { return this.open ? 0 : this.pages.slice(TABS).reduce((n, p) => n + this.count(p.path), 0); }

  count(path: string): number {
    const s = this.badges.stats();
    if (!s) return 0;
    return path.endsWith('signalements') ? s.openReports : path.endsWith('verifications') ? s.pendingVerifications : path.endsWith('aide') ? s.waitingSupport : 0;
  }
}
