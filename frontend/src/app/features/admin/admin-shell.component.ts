import { Component, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { AdminBadgesService } from './admin-badges.service';

/** Cadre de l'administration : menu à gauche (sur téléphone : six onglets toujours visibles en haut) et page choisie. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent, I18N],
  template: `
  <div class="ad">
    <nav class="ad-nav" [attr.aria-label]="'Administration' | t">
      <h2 class="m-hide">{{ 'Administration' | t }}</h2>
      @for (p of pages; track p.path) {
        <a [routerLink]="p.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: p.path === '/admin' }" ariaCurrentWhenActive="page">
          <span class="ad-ic"><app-icon [name]="p.icon" [size]="20" /></span>
          <span class="ad-long">{{ p.label }}</span><span class="ad-short">{{ p.short }}</span>
          @if (count(p.path); as n) { <em>{{ n }}</em> }
        </a>
      }
    </nav>
    <section class="ad-page"><router-outlet /></section>
  </div>
  `,
  styles: [`
    .ad { display: flex; align-items: flex-start; }
    .ad-nav { position: sticky; top: var(--topbar-h); width: 270px; flex: none; height: calc(100vh - var(--topbar-h)); overflow: auto; background: #fff; padding: 14px 8px; border-inline-end: 1px solid var(--line-soft); }
    .ad-nav h2 { font-size: 22px; margin: 2px 10px 12px; }
    .ad-nav a { display: flex; align-items: center; gap: 12px; padding: 9px 10px; border-radius: 8px; font-weight: 600; color: var(--ink); text-decoration: none; }
    .ad-nav a:hover { background: var(--hover); }
    .ad-nav a.on { background: var(--blue-soft); color: var(--blue-text); }
    .ad-ic { width: 36px; height: 36px; border-radius: 50%; background: var(--btn-gray); display: grid; place-items: center; }
    .on .ad-ic { background: var(--blue); color: #fff; }
    .ad-nav em { margin-inline-start: auto; font-style: normal; font-size: 12px; background: var(--red); color: #fff; border-radius: 12px; padding: 1px 8px; }
    .ad-page { flex: 1; min-width: 0; padding: 20px; max-width: 1330px; }
    @media (max-width: 1100px) and (min-width: 769px) { .ad-nav { width: 220px; } .ad-page { padding: 14px; } }
    .ad-short { display: none; }
    @media (max-width: 768px) {
      .ad { display: block; }
      .ad-nav { top: calc(var(--topbar-h) + env(safe-area-inset-top)); z-index: 60; width: auto; height: auto; display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); overflow: visible; padding: 0; border: none; border-bottom: 1px solid var(--line-soft); }
      .ad-nav a { position: relative; flex-direction: column; gap: 2px; padding: 7px 1px 6px; border-radius: 0; font-size: 11px; color: var(--muted); border-bottom: 3px solid transparent; }
      .ad-nav a.on { background: none; border-color: var(--blue); }
      .ad-ic, .on .ad-ic { width: 26px; height: 24px; background: none; color: inherit; }
      .ad-long { display: none; }
      .ad-short { display: block; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .ad-nav em { position: absolute; top: 3px; inset-inline-start: 54%; margin: 0; padding: 0 5px; font-size: 11px; line-height: 16px; box-shadow: 0 0 0 2px #fff; }
      .ad-page { padding: 12px 0; }
    }
  `]
})
export class AdminShellComponent {
  private badges = inject(AdminBadgesService);
  constructor() { this.badges.refresh(); }
  readonly pages = [
    { path: '/admin', label: t('Tableau de bord'), short: t('Chiffres'), icon: 'chart' },
    { path: '/admin/annonces', label: t('Annonces'), short: t('Annonces'), icon: 'market' },
    { path: '/admin/utilisateurs', label: t('Utilisateurs'), short: t('Comptes'), icon: 'people' },
    { path: '/admin/historique', label: t('Historique'), short: t('Historique'), icon: 'clock' },
    { path: '/admin/signalements', label: t('Signalements'), short: t('Signalés'), icon: 'flag' },
    { path: '/admin/verifications', label: t('Vérifications'), short: t('Badges'), icon: 'idCard' }
  ];

  count(path: string): number {
    const s = this.badges.stats();
    if (!s) return 0;
    return path.endsWith('signalements') ? s.openReports : path.endsWith('verifications') ? s.pendingVerifications : 0;
  }
}
