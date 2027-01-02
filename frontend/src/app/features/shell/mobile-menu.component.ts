import { Component, EventEmitter, Output, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ChatThemeService } from '../../core/services/chat-theme.service';
import { PushService } from '../../core/pwa/push.service';
import { BackCloseDirective } from '../../core/navigation/back-close.directive';
import { AvatarComponent } from '../../shared/avatar.component';
import { ColorIconComponent } from '../../shared/color-icon.component';
import { IconComponent } from '../../shared/icon.component';
import { LangSwitchComponent } from '../../shared/lang-switch.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { LANG_INFO, t } from '../../core/i18n/i18n';

interface Shortcut { icon: string; label: string; link: string; }

/** Menu plein écran du téléphone : profil, raccourcis, réglages. Se ferme seul au changement de page. */
@Component({
  selector: 'app-mobile-menu',
  imports: [RouterLink, BackCloseDirective, AvatarComponent, ColorIconComponent, IconComponent, LangSwitchComponent, I18N],
  template: `
  <div class="mm" (appBackClose)="closed.emit()" role="dialog" [attr.aria-label]="'Menu' | t">
    <header class="mm-head">
      <h2>{{ 'Menu' | t }}</h2>
      <button class="icon-btn" (click)="closed.emit()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
    </header>

    @if (auth.isLoggedIn()) {
      <a class="mm-card mm-me" [routerLink]="auth.isArtisan ? ['/artisans', auth.userId] : ['/demandes']">
        <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="44" />
        <span><strong dir="auto">{{ auth.fullName() }}</strong><small>{{ (auth.isArtisan ? 'Voir mon profil public' : 'Mes demandes') | t }}</small></span>
        <app-icon name="chevronRight" [size]="20" class="rtl-flip" />
      </a>

      <div class="mm-grid">
        @for (s of shortcuts; track s.link) {
          <a class="mm-card mm-tile" [routerLink]="s.link"><app-color-icon [name]="s.icon" [size]="30" /><strong>{{ s.label }}</strong></a>
        }
      </div>
    } @else {
      <a class="mm-card mm-me mm-shop" routerLink="/marketplace"><app-color-icon name="market" [size]="30" /><span><strong>{{ 'Marketplace' | t }}</strong></span></a>
      <div class="mm-card mm-guest">
        <strong>{{ 'Bienvenue sur YedPro' | t }}</strong>
        <a class="btn btn-primary btn-block" routerLink="/login">{{ 'Se connecter' | t }}</a>
        <a class="btn btn-ghost btn-block" routerLink="/register">{{ 'Créer un compte' | t }}</a>
      </div>
    }

    <div class="mm-list">
      @if (auth.isLoggedIn()) {
        <a class="mm-row" routerLink="/enregistrements"><app-icon name="bookmark" [size]="24" /><span>{{ 'Enregistrements' | t }}</span></a>
        <a class="mm-row" routerLink="/parametres/blocages"><app-icon name="block" [size]="24" /><span>{{ 'Personnes bloquées' | t }}</span></a>
      }
      <a class="mm-row" routerLink="/aide"><app-icon name="info" [size]="24" /><span>{{ 'Contacter YedPro' | t }}</span></a>
      <button class="mm-row" (click)="langOpen = !langOpen" [attr.aria-expanded]="langOpen">
        <app-icon name="globe" [size]="24" /><span>{{ 'Langue' | t }}<small>{{ langLabel }}</small></span>
        <app-icon [name]="langOpen ? 'chevronUp' : 'chevronDown'" [size]="20" />
      </button>
      @if (langOpen) { <div class="mm-langs"><app-lang-switch variant="list" /></div> }
      @if (auth.isLoggedIn()) {
        <button class="mm-row" (click)="theme.toggle()" role="switch" [attr.aria-checked]="theme.dark()">
          <app-icon name="moon" [size]="24" /><span>{{ 'Messages en mode sombre' | t }}</span>
          <span class="mm-switch" [class.on]="theme.dark()" aria-hidden="true"></span>
        </button>
        @if (push.supported) {
          <button class="mm-row" (click)="togglePush.emit()" [disabled]="push.busy() || push.permission() === 'denied'">
            <app-icon name="bell" [size]="24" /><span>{{ 'Notifications sur cet appareil' | t }}<small>{{ pushState }}</small></span>
            <span class="mm-switch" [class.on]="push.subscribed()" aria-hidden="true"></span>
          </button>
        }
      }
      @if (!push.installed() && (push.canInstall() || push.needsIosInstall)) {
        <button class="mm-row" (click)="install.emit()">
          <app-icon name="download" [size]="24" /><span>{{ "Installer l'application" | t }}<small>{{ 'Appels et messages même appli fermée' | t }}</small></span>
        </button>
      }
    </div>

    @if (auth.isLoggedIn()) { <button class="btn btn-ghost btn-block mm-out" (click)="logout.emit()">{{ 'Se déconnecter' | t }}</button> }
    <p class="mm-foot">{{ 'YedPro · Artisans de Tunisie © 2026' | t }}</p>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .mm {
      position: fixed; inset: 0; z-index: 950; background: var(--bg); overflow-y: auto; overscroll-behavior: contain;
      padding: env(safe-area-inset-top) 12px calc(24px + env(safe-area-inset-bottom)); animation: mm-in .2s ease-out;
    }
    @keyframes mm-in { from { transform: translateY(24px); opacity: 0; } }
    .mm-head { position: sticky; top: 0; z-index: 1; display: flex; align-items: center; justify-content: space-between; background: var(--bg); padding: 10px 4px; }
    .mm-head h2 { margin: 0; font-size: 26px; font-weight: 700; }
    .mm-card { background: #fff; border-radius: 12px; box-shadow: 0 1px 3px rgba(0,0,0,.12); color: var(--ink); text-decoration: none !important; }
    .mm-me { display: flex; align-items: center; gap: 12px; padding: 12px; }
    .mm-me > span { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .mm-me strong { font-size: 17px; }
    .mm small { display: block; color: var(--muted); font-size: 13px; font-weight: 400; }
    .mm-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 12px 0; }
    .mm-tile { display: flex; flex-direction: column; gap: 8px; padding: 12px; font-size: 15px; }
    .mm-tile strong { font-weight: 600; }
    .mm-guest { display: flex; flex-direction: column; gap: 10px; padding: 16px; margin-bottom: 12px; }
    .mm-guest strong { font-size: 18px; }
    .mm-shop { margin-bottom: 12px; }
    .mm-row {
      display: flex; align-items: center; gap: 14px; width: 100%; min-height: 56px; padding: 8px 4px; border: none; background: none;
      border-top: 1px solid var(--line); color: var(--ink); font-size: 16px; font-weight: 600; text-align: start; text-decoration: none !important;
    }
    .mm-row > span:not(.mm-switch) { flex: 1; min-width: 0; }
    .mm-row app-icon:first-child { color: var(--muted); }
    .mm-row:disabled { opacity: .6; }
    .mm-langs { padding: 0 0 8px; padding-inline-start: 38px; }
    .mm-switch { position: relative; width: 44px; height: 26px; border-radius: 13px; background: #BCC0C4; flex-shrink: 0; transition: background .15s; }
    .mm-switch::after { content: ''; position: absolute; top: 3px; inset-inline-start: 3px; width: 20px; height: 20px; border-radius: 50%; background: #fff; transition: inset-inline-start .15s; }
    .mm-switch.on { background: var(--blue); }
    .mm-switch.on::after { inset-inline-start: 21px; }
    .mm-out { height: 44px; margin-top: 12px; }
    .mm-foot { text-align: center; color: var(--muted); font-size: 12px; margin: 16px 0 0; }
  `]
})
export class MobileMenuComponent {
  @Output() closed = new EventEmitter<void>();
  @Output() togglePush = new EventEmitter<void>();
  @Output() install = new EventEmitter<void>();
  @Output() logout = new EventEmitter<void>();

  auth = inject(AuthService);
  push = inject(PushService);
  theme = inject(ChatThemeService);
  langOpen = false;
  readonly langLabel = LANG_INFO.label;

  readonly shortcuts: Shortcut[] = [
    { icon: 'artisans', label: t('Trouver un artisan'), link: '/search' },
    { icon: 'market', label: t('Marketplace'), link: '/marketplace' },
    { icon: 'jobs', label: t('Demandes de travaux'), link: '/demandes' },
    { icon: 'messages', label: t('Messages'), link: '/messages' },
    { icon: 'agenda', label: t('Agenda'), link: '/agenda' },
    ...(this.auth.isArtisan ? [
      { icon: 'dashboard', label: t('Tableau de bord'), link: '/tableau-de-bord' },
      { icon: 'pro', label: t('Profil professionnel'), link: '/profile' }
    ] : []),
    { icon: 'verify', label: t('Vérification du compte'), link: '/verification' },
    { icon: 'notifications', label: t('Notifications'), link: '/notifications' },
    ...(this.auth.isStaff ? [{ icon: 'admin', label: t('Administration'), link: '/admin' }] : [])
  ];

  get pushState(): string {
    if (this.push.permission() === 'denied') return t('Bloquées dans le navigateur');
    return this.push.subscribed() ? t('Activées') : t('Désactivées');
  }
}
