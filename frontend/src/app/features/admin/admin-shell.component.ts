import { Component, ElementRef, ViewChild, inject } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { AdminBadgesService } from './admin-badges.service';

/** Cadre de l'administration : menu à gauche (en haut, à faire défiler, sur téléphone) et page choisie. */
@Component({
  selector: 'app-admin',
  standalone: true,
  imports: [RouterLink, RouterLinkActive, RouterOutlet, IconComponent, I18N],
  template: `
  <div class="ad">
    <nav #nav class="ad-nav" [attr.aria-label]="'Administration' | t">
      <h2 class="m-hide">{{ 'Administration' | t }}</h2>
      @for (p of pages; track p.path) {
        <a [routerLink]="p.path" routerLinkActive="on" [routerLinkActiveOptions]="{ exact: p.path === '/admin' }" ariaCurrentWhenActive="page">
          <span class="ad-ic"><app-icon [name]="p.icon" [size]="20" /></span>
          <span>{{ p.label }}</span>
          @if (count(p.path); as n) { <em>{{ n }}</em> }
        </a>
      }
    </nav>
    <section class="ad-page"><router-outlet (activate)="opened()" /></section>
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
    @media (max-width: 768px) {
      .ad { display: block; }
      .ad-nav { position: static; width: auto; height: auto; display: flex; gap: 6px; padding: 8px 12px; border: none; border-bottom: 1px solid var(--line-soft); scrollbar-width: none; }
      .ad-nav a { flex: none; padding: 8px 12px; gap: 6px; background: var(--btn-gray); border-radius: 18px; font-size: 14px; white-space: nowrap; }
      .ad-ic { display: none; }
      .ad-page { padding: 12px 0; }
    }
  `]
})
export class AdminShellComponent {
  @ViewChild('nav') private nav?: ElementRef<HTMLElement>;
  private badges = inject(AdminBadgesService);
  constructor() { this.badges.refresh(); }
  readonly pages = [
    { path: '/admin', label: t('Tableau de bord'), icon: 'chart' },
    { path: '/admin/annonces', label: t('Annonces'), icon: 'market' },
    { path: '/admin/utilisateurs', label: t('Utilisateurs'), icon: 'people' },
    { path: '/admin/historique', label: t('Historique'), icon: 'clock' },
    { path: '/admin/signalements', label: t('Signalements'), icon: 'flag' },
    { path: '/admin/verifications', label: t('Vérifications'), icon: 'idCard' }
  ];

  /** Sur téléphone, l'onglet de la page ouverte reste visible dans la barre à faire défiler. */
  opened() {
    setTimeout(() => {
      const nav = this.nav?.nativeElement, on = nav?.querySelector<HTMLElement>('a.on');
      if (!nav || !on || nav.scrollWidth <= nav.clientWidth) return;
      const n = nav.getBoundingClientRect(), a = on.getBoundingClientRect();
      nav.scrollBy({ left: a.left + a.width / 2 - n.left - n.width / 2 });
    }, 100);
  }
  count(path: string): number {
    const s = this.badges.stats();
    if (!s) return 0;
    return path.endsWith('signalements') ? s.openReports : path.endsWith('verifications') ? s.pendingVerifications : 0;
  }
}
