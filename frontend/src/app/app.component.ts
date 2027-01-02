import { Component, OnInit, computed, effect, HostListener, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink, RouterLinkActive, RouterOutlet, Router, NavigationEnd, NavigationSkipped } from '@angular/router';
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { filter } from 'rxjs';
import { AuthService } from './core/services/auth.service';
import { RealtimeService } from './core/services/realtime.service';
import { ApiService } from './core/services/api.service';
import { PresenceService } from './core/services/presence.service';
import { AppNotification } from './core/models/models';
import { SearchBarComponent } from './features/search/search-bar.component';
import { ChatDockComponent } from './features/messages/chat-dock.component';
import { CallOverlayComponent } from './features/messages/call-overlay.component';
import { MobileBarComponent } from './features/shell/mobile-bar.component';
import { MobileNavComponent } from './features/shell/mobile-nav.component';
import { MobileMenuComponent } from './features/shell/mobile-menu.component';
import { ViewportService } from './core/services/viewport.service';
import { ChatThemeService } from './core/services/chat-theme.service';
import { PageMeta } from './core/services/page-meta.service';
import { ScrollKeeper } from './core/navigation/scroll-keeper.service';
import { IconComponent } from './shared/icon.component';
import { AvatarComponent } from './shared/avatar.component';
import { ColorIconComponent } from './shared/color-icon.component';
import { ToastsComponent } from './shared/toast.service';
import { DialogsComponent } from './shared/dialogs.component';
import { LangSwitchComponent } from './shared/lang-switch.component';
import { ToastService } from './shared/toast.service';
import { I18N } from './core/i18n/i18n.pipes';
import { LANG_INFO, t } from './core/i18n/i18n';
import { LanguageService } from './core/i18n/language.service';
import { PushService } from './core/pwa/push.service';
import { UpdateService } from './core/pwa/update.service';

type Menu = 'apps' | 'notif' | 'account' | null;

@Component({
  selector: 'app-root',
  imports: [MobileBarComponent, MobileNavComponent, MobileMenuComponent, RouterOutlet, RouterLink, RouterLinkActive, DatePipe, NgTemplateOutlet, SearchBarComponent, ChatDockComponent, CallOverlayComponent, IconComponent, AvatarComponent, ColorIconComponent, ToastsComponent, DialogsComponent, LangSwitchComponent, ...I18N],
  template: `
  @if (chrome() && view.mobile()) {
    <!-- Téléphone : la messagerie occupe tout l'écran, sans les barres du site -->
    @if (!inMessages()) {
      <app-mobile-bar [path]="path()" [title]="path().startsWith('/publications/') ? ('Publication' | t) : page.current()" (menu)="mobileMenu.set(true)" />
      <app-mobile-nav [path]="path()" (menu)="mobileMenu.set(true)" />
    }
    @if (mobileMenu()) {
      <app-mobile-menu (closed)="mobileMenu.set(false)" (togglePush)="togglePush()" (install)="install()" (logout)="logout()" />
    }
  } @else if (chrome()) {
  <header class="topbar">
    <!-- Gauche : logo + recherche -->
    <div class="top-left">
      <a routerLink="/feed" class="logo" [attr.aria-label]="'Accueil YedPro' | t"><img src="icons/logo.png" alt="" /></a>
      <app-search-bar></app-search-bar>
    </div>

    <!-- Centre : onglets -->
    <nav class="top-center">
      <a routerLink="/feed" routerLinkActive="active" #t1="routerLinkActive" class="tab" [attr.data-tip]="'Accueil' | t">
        <app-icon [name]="t1.isActive ? 'home' : 'homeOutline'" [size]="28" />
      </a>
      <a routerLink="/search" routerLinkActive="active" #t2="routerLinkActive" class="tab" [attr.data-tip]="'Artisans' | t">
        <app-icon [name]="t2.isActive ? 'people' : 'peopleOutline'" [size]="28" />
      </a>
      <a routerLink="/marketplace" routerLinkActive="active" #t6="routerLinkActive" class="tab" [attr.data-tip]="'Marketplace' | t" [attr.aria-label]="'Marketplace' | t">
        <app-icon [name]="t6.isActive ? 'market' : 'marketOutline'" [size]="27" />
      </a>
      @if (auth.isLoggedIn()) {
        <a routerLink="/messages" routerLinkActive="active" #t3="routerLinkActive" class="tab" [attr.data-tip]="'Messages' | t">
          <app-icon [name]="t3.isActive ? 'chat' : 'chatOutline'" [size]="26" />
        </a>
        @if (auth.isArtisan) {
          <a routerLink="/profile" routerLinkActive="active" #t4="routerLinkActive" class="tab" [attr.data-tip]="'Mon profil pro' | t">
            <app-icon [name]="t4.isActive ? 'work' : 'workOutline'" [size]="26" />
          </a>
        }
        @if (auth.isStaff) {
          <a routerLink="/admin" routerLinkActive="active" #t5="routerLinkActive" class="tab" [attr.data-tip]="'Administration' | t">
            <app-icon [name]="t5.isActive ? 'shield' : 'shieldOutline'" [size]="26" />
          </a>
        }
      }
    </nav>

    <!-- Droite : menu, messages, notifications, compte -->
    <div class="top-right" (click)="$event.stopPropagation()">
      @if (auth.isLoggedIn()) {
        <div class="pop-wrap">
          <button class="icon-btn" [class.active]="menu==='apps'" (click)="toggle('apps')" [attr.data-tip]="'Menu' | t" [attr.aria-label]="'Menu' | t">
            <app-icon name="apps" [size]="20" />
          </button>
          @if (menu === 'apps') {
            <div class="menu-pop apps-pop">
              <h3 class="pop-title">{{ 'Menu' | t }}</h3>
              <a class="menu-item" routerLink="/search" (click)="menu=null">
                <app-color-icon name="artisans" [size]="36" />
                <span><strong>{{ 'Trouver un artisan' | t }}</strong><small>{{ 'Par métier, ville ou nom' | t }}</small></span>
              </a>
              <a class="menu-item" routerLink="/messages" (click)="menu=null">
                <app-color-icon name="messages" [size]="36" />
                <span><strong>{{ 'Messages' | t }}</strong><small>{{ 'Vos discussions et devis' | t }}</small></span>
              </a>
              <a class="menu-item" routerLink="/marketplace" (click)="menu=null">
                <app-color-icon name="market" [size]="36" />
                <span><strong>{{ 'Marketplace' | t }}</strong><small>{{ 'Outils, matériaux et meubles à vendre' | t }}</small></span>
              </a>
              <a class="menu-item" routerLink="/demandes" (click)="menu=null">
                <app-color-icon name="jobs" [size]="36" />
                <span><strong>{{ 'Demandes de travaux' | t }}</strong><small>{{ 'Publiez un besoin, recevez des réponses' | t }}</small></span>
              </a>
              <a class="menu-item" routerLink="/agenda" (click)="menu=null">
                <app-color-icon name="agenda" [size]="36" />
                <span><strong>{{ 'Agenda' | t }}</strong><small>{{ 'Vos rendez-vous et rappels' | t }}</small></span>
              </a>
              @if (auth.isArtisan) {
                <a class="menu-item" routerLink="/tableau-de-bord" (click)="menu=null">
                  <app-color-icon name="dashboard" [size]="36" />
                  <span><strong>{{ 'Tableau de bord' | t }}</strong><small>{{ 'Visites, contacts, devis, réactivité' | t }}</small></span>
                </a>
              }
              <a class="menu-item" routerLink="/verification" (click)="menu=null">
                <app-color-icon name="verify" [size]="36" />
                <span><strong>{{ 'Vérification du compte' | t }}</strong><small>{{ (auth.isArtisan ? 'Téléphone, CIN et patente' : 'Téléphone') | t }}</small></span>
              </a>
              <a class="menu-item" routerLink="/enregistrements" (click)="menu=null">
                <span class="side-ic gray"><app-icon name="bookmark" [size]="20" /></span>
                <span class="side-label">{{ 'Enregistrements' | t }}</span>
                <app-icon name="chevronRight" [size]="22" class="muted rtl-flip" />
              </a>
              <a class="menu-item" routerLink="/parametres/blocages" (click)="menu=null">
                <span class="side-ic gray"><app-icon name="block" [size]="20" /></span>
                <span class="side-label">{{ 'Personnes bloquées' | t }}</span>
                <app-icon name="chevronRight" [size]="22" class="muted rtl-flip" />
              </a>
              <a class="menu-item" routerLink="/notifications" (click)="menu=null">
                <app-color-icon name="notifications" [size]="36" />
                <span><strong>{{ 'Notifications' | t }}</strong><small>{{ 'Toute votre activité' | t }}</small></span>
              </a>
              @if (auth.isArtisan) {
                <a class="menu-item" routerLink="/profile" (click)="menu=null">
                  <app-color-icon name="pro" [size]="36" />
                  <span><strong>{{ 'Profil professionnel' | t }}</strong><small>{{ 'Métiers, bio, disponibilité' | t }}</small></span>
                </a>
              }
              @if (auth.isStaff) {
                <a class="menu-item" routerLink="/admin" (click)="menu=null">
                  <app-color-icon name="admin" [size]="36" />
                  <span><strong>{{ 'Administration' | t }}</strong><small>{{ 'Vérifications et modération' | t }}</small></span>
                </a>
              }
            </div>
          }
        </div>

        <a class="icon-btn" routerLink="/messages" routerLinkActive="active" [attr.data-tip]="'Messages' | t" [attr.aria-label]="'Messages' | t">
          <app-icon name="sms" [size]="20" />
        </a>

        <div class="pop-wrap">
          <button class="icon-btn" [class.active]="menu==='notif'" (click)="toggle('notif')" [attr.data-tip]="'Notifications' | t" [attr.aria-label]="'Notifications' | t">
            <app-icon name="bell" [size]="20" />
            @if (rt.unread() > 0) { <span class="badge-count">{{ rt.unread() > 99 ? '99+' : rt.unread() }}</span> }
          </button>
          @if (menu === 'notif') {
            <div class="menu-pop notif-pop">
              <div class="np-head">
                <h3 class="pop-title">{{ 'Notifications' | t }}</h3>
                <button class="btn btn-flat btn-sm" (click)="markAllNotif()">{{ 'Tout marquer comme lu' | t }}</button>
              </div>
              <div class="np-tabs">
                <button class="chip" [class.active]="notifTab==='all'" (click)="notifTab='all'">{{ 'Toutes' | t }}</button>
                <button class="chip" [class.active]="notifTab==='unread'" (click)="notifTab='unread'">{{ 'Non lues' | t }}</button>
              </div>
              <div class="np-list">
                @for (n of visibleNotifs; track n.id) {
                  <button class="np-item" (click)="openNotif(n)">
                    <span class="np-ic" [style.background]="notifColor(n.type)"><app-icon [name]="notifIcon(n.type)" [size]="22" /></span>
                    <span class="np-body">
                      <span class="np-title" [class.read]="n.isRead" dir="auto">{{ n.title }}</span>
                      @if (n.body) { <span class="np-text" dir="auto">{{ n.body }}</span> }
                      <span class="np-time" [class.read]="n.isRead">{{ n.createdAt | date:'d MMM, HH:mm' }}</span>
                    </span>
                    @if (!n.isRead) { <span class="np-dot"></span> }
                  </button>
                }
                @if (!visibleNotifs.length) {
                  <div class="np-empty">
                    <app-icon name="bell" [size]="40" />
                    <p>{{ (notifTab === 'unread' ? 'Aucune notification non lue' : 'Aucune notification') | t }}</p>
                  </div>
                }
              </div>
              <a routerLink="/notifications" class="btn btn-ghost btn-block" (click)="menu=null">{{ 'Voir toutes les notifications' | t }}</a>
            </div>
          }
        </div>

        <div class="pop-wrap">
          <button class="acct-btn" (click)="toggle('account')" [attr.data-tip]="'Compte' | t" [attr.aria-label]="'Compte' | t">
            <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" />
            <span class="acct-chev"><app-icon name="chevronDown" [size]="12" /></span>
          </button>
          @if (menu === 'account') {
            <div class="menu-pop acct-pop">
              <div class="acct-card">
                @if (auth.isArtisan) {
                  <a class="menu-item" [routerLink]="['/artisans', auth.userId]" (click)="menu=null">
                    <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="36" />
                    <span class="acct-name" dir="auto">{{ auth.fullName() }}</span>
                  </a>
                } @else {
                  <div class="menu-item static">
                    <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="36" />
                    <span class="acct-name" dir="auto">{{ auth.fullName() }}</span>
                  </div>
                }
                <div class="divider" style="margin:4px 8px"></div>
                <div class="acct-role">{{ roleLabel }}</div>
              </div>
              @if (auth.isArtisan) {
                <a class="menu-item" [routerLink]="['/artisans', auth.userId]" (click)="menu=null">
                  <span class="side-ic gray"><app-icon name="person" [size]="20" /></span>
                  <span class="side-label">{{ 'Voir mon profil public' | t }}</span>
                  <app-icon name="chevronRight" [size]="22" class="muted rtl-flip" />
                </a>
                <a class="menu-item" routerLink="/profile" (click)="menu=null">
                  <span class="side-ic gray"><app-icon name="edit" [size]="20" /></span>
                  <span class="side-label">{{ 'Modifier mon profil' | t }}</span>
                  <app-icon name="chevronRight" [size]="22" class="muted rtl-flip" />
                </a>
              }
              @if (auth.isStaff) {
                <a class="menu-item" routerLink="/admin" (click)="menu=null">
                  <span class="side-ic gray"><app-icon name="shield" [size]="20" /></span>
                  <span class="side-label">{{ 'Administration' | t }}</span>
                  <app-icon name="chevronRight" [size]="22" class="muted rtl-flip" />
                </a>
              }
              <a class="menu-item" routerLink="/notifications" (click)="menu=null">
                <span class="side-ic gray"><app-icon name="bell" [size]="20" /></span>
                <span class="side-label">{{ 'Notifications' | t }}</span>
                <app-icon name="chevronRight" [size]="22" class="muted rtl-flip" />
              </a>
              <a class="menu-item" routerLink="/aide" (click)="menu=null">
                <span class="side-ic gray"><app-icon name="info" [size]="20" /></span>
                <span class="side-label">{{ 'Contacter YedPro' | t }}</span>
                <app-icon name="chevronRight" [size]="22" class="muted rtl-flip" />
              </a>
              <button class="menu-item" (click)="langOpen = !langOpen" [attr.aria-expanded]="langOpen">
                <span class="side-ic gray"><app-icon name="globe" [size]="20" /></span>
                <span class="side-label">{{ 'Langue' | t }} <small class="acct-sub">{{ langLabel }}</small></span>
                <app-icon [name]="langOpen ? 'chevronUp' : 'chevronDown'" [size]="22" class="muted" />
              </button>
              @if (langOpen) { <div class="acct-langs"><app-lang-switch variant="list" /></div> }
              @if (push.supported) {
                <button class="menu-item" (click)="togglePush()" [disabled]="push.busy() || push.permission() === 'denied'">
                  <span class="side-ic gray"><app-icon name="bell" [size]="20" /></span>
                  <span class="side-label">{{ 'Notifications sur cet appareil' | t }}
                    <small class="acct-sub">{{ pushStateLabel }}</small></span>
                  <span class="switch" [class.on]="push.subscribed()" aria-hidden="true"></span>
                </button>
              }
              @if (!push.installed() && (push.canInstall() || push.needsIosInstall)) {
                <button class="menu-item" (click)="install()">
                  <span class="side-ic gray"><app-icon name="download" [size]="20" /></span>
                  <span class="side-label">{{ "Installer l'application" | t }}
                    <small class="acct-sub">{{ 'Appels et messages même appli fermée' | t }}</small></span>
                </button>
              }
              <button class="menu-item" (click)="logout()">
                <span class="side-ic gray"><app-icon name="logout" [size]="20" /></span>
                <span class="side-label">{{ 'Se déconnecter' | t }}</span>
              </button>
              <div class="acct-foot">{{ 'YedPro · Artisans de Tunisie © 2026' | t }}</div>
            </div>
          }
        </div>
      } @else {
        <a routerLink="/login" class="btn btn-primary">{{ 'Se connecter' | t }}</a>
        <a routerLink="/register" class="btn btn-green">{{ 'Créer un compte' | t }}</a>
      }
    </div>
  </header>
  }
  <main [class.with-chrome]="chrome() && !(view.mobile() && inMessages())" [class.with-nav]="chrome() && view.mobile() && !inMessages()"
        [class.under-bar]="view.mobile() && path().startsWith('/artisans/')">
    @if (view.mobile() && path() === '/feed') { <ng-container [ngTemplateOutlet]="pushPrompt" /> }
    <router-outlet />
  </main>
  @if (chrome() && !view.mobile()) { <app-chat-dock /> }
  @if (auth.isLoggedIn()) { <app-call-overlay /> }
  <app-dialogs />
  @if (chrome() && !view.mobile()) { <ng-container [ngTemplateOutlet]="pushPrompt" /> }
  <ng-template #pushPrompt>
  @if (auth.isLoggedIn()) {
    @if (push.shouldPrompt) {
      <div class="push-banner" role="dialog" [attr.aria-label]="'Notifications' | t">
        <span class="pb-ic"><app-icon name="bell" [size]="22" /></span>
        <p>{{ 'Recevez vos messages et appels même quand YedPro est fermé.' | t }}</p>
        <div class="pb-actions">
          <button class="btn btn-flat btn-sm" (click)="push.dismissPrompt()">{{ 'Plus tard' | t }}</button>
          <button class="btn btn-primary btn-sm" (click)="enablePush()" [disabled]="push.busy()">{{ 'Activer' | t }}</button>
        </div>
      </div>
    } @else if (push.needsIosInstall && !push.promptDismissed()) {
      <div class="push-banner" role="dialog">
        <span class="pb-ic"><app-icon name="download" [size]="22" /></span>
        <p>{{ iosHelp }}</p>
        <div class="pb-actions">
          <button class="btn btn-primary btn-sm" (click)="push.dismissPrompt()">{{ 'Compris' | t }}</button>
        </div>
      </div>
    }
  }
  </ng-template>
  <app-toasts />
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .topbar {
      position: fixed; top: 0; left: 0; right: 0; z-index: 100; height: var(--topbar-h);
      background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.1), 0 2px 4px rgba(0,0,0,.06);
      display: flex; align-items: center; padding: 0 16px; gap: 8px;
    }
    main.with-chrome { padding-top: calc(var(--topbar-h) + env(safe-area-inset-top)); }
    main.with-nav { padding-bottom: calc(var(--botnav-h) + env(safe-area-inset-bottom)); }
    main.under-bar { padding-top: 0; }

    .top-left { flex: 1 1 0; display: flex; align-items: center; gap: 8px; min-width: 0; }
    .logo { width: 44px; height: 44px; flex-shrink: 0; }
    .logo img { display: block; width: 100%; height: 100%; }
    .logo:hover { filter: brightness(1.06); }

    .top-center { flex: 0 1 680px; display: flex; justify-content: center; align-items: stretch; height: 100%; gap: 8px; }
    .tab {
      position: relative; flex: 0 1 128px; display: flex; align-items: center; justify-content: center;
      color: var(--muted); text-decoration: none !important; margin: 4px 0;
      border-radius: 8px;
    }
    .tab:hover { background: var(--hover); }
    .tab.active { color: var(--blue); margin-bottom: 0; border-radius: 0; }
    .tab.active:hover { background: transparent; }
    .tab.active::after {
      content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 3px;
      background: var(--blue); border-radius: 3px 3px 0 0;
    }

    .top-right { flex: 1 1 0; display: flex; align-items: center; justify-content: flex-end; gap: 8px; }
    .pop-wrap { position: relative; }
    .badge-count {
      position: absolute; top: -4px; inset-inline-end: -4px; min-width: 19px; height: 19px; padding: 0 5px;
      border-radius: 10px; background: var(--red); color: #fff; font-size: 12px; font-weight: 700;
      display: flex; align-items: center; justify-content: center; box-shadow: 0 0 0 2px #fff;
    }
    .acct-btn { position: relative; border: none; background: none; padding: 0; cursor: pointer; border-radius: 50%; display: flex; }
    .acct-btn:hover { filter: brightness(.95); }
    .acct-chev {
      position: absolute; inset-inline-end: -2px; bottom: -2px; width: 16px; height: 16px; border-radius: 50%;
      background: var(--btn-gray); color: var(--ink); box-shadow: 0 0 0 2px #fff;
      display: flex; align-items: center; justify-content: center;
    }

    /* Infobulles (data-tip) */
    [data-tip] { position: relative; }
    [data-tip]:hover::before {
      content: attr(data-tip); position: absolute; top: calc(100% + 8px); left: 50%; transform: translateX(-50%);
      background: rgba(0,0,0,.8); color: #fff; font-size: 12px; font-weight: 500; white-space: nowrap;
      padding: 6px 10px; border-radius: 8px; pointer-events: none; z-index: 400;
    }
    .pop-wrap:has(.menu-pop) [data-tip]:hover::before { display: none; }

    /* Menus */
    .menu-pop { right: auto; inset-inline-end: 0; top: calc(100% + 8px); }
    .pop-title { margin: 4px 8px 8px; font-size: 24px; font-weight: 700; }
    .apps-pop { width: 360px; }
    .apps-pop .menu-item span:last-child { display: flex; flex-direction: column; }
    .apps-pop small { color: var(--muted); font-size: 13px; font-weight: 400; }
    .acct-pop { width: 360px; }
    .acct-card { background: #fff; border-radius: 8px; box-shadow: 0 2px 12px rgba(0,0,0,.15); padding: 4px; margin-bottom: 12px; }
    .acct-name { font-weight: 600; font-size: 17px; }
    .acct-role { padding: 4px 12px 8px; font-size: 13px; color: var(--muted); }
    .menu-item.static { cursor: default; }
    .menu-item.static:hover { background: none; }
    .acct-foot { font-size: 12px; color: var(--muted); padding: 12px 8px 4px; }
    .acct-pop .side-label { display: flex; flex-direction: column; }
    .acct-sub { color: var(--muted); font-size: 13px; font-weight: 400; }
    .acct-langs { padding-block: 0 4px; padding-inline: 52px 8px; }
    .menu-item:disabled { opacity: .6; cursor: default; }
    .switch { position: relative; width: 36px; height: 20px; border-radius: 10px; background: #ccd0d5; flex-shrink: 0; transition: background .15s; }
    .switch::after { content: ''; position: absolute; top: 2px; inset-inline-start: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: inset-inline-start .15s; box-shadow: 0 1px 2px rgba(0,0,0,.2); }
    .switch.on { background: var(--blue); }
    .switch.on::after { inset-inline-start: 18px; }

    /* Bandeau « notifications appli fermée » */
    .push-banner {
      position: fixed; z-index: 150; top: calc(var(--topbar-h) + 12px); inset-inline-end: 16px; width: 360px;
      background: #fff; border-radius: 12px; box-shadow: 0 12px 28px rgba(0,0,0,.2), 0 2px 4px rgba(0,0,0,.1);
      padding: 12px; display: grid; grid-template-columns: auto 1fr; gap: 8px 12px; align-items: center;
    }
    .push-banner p { margin: 0; font-size: 15px; line-height: 1.35; }
    .pb-ic { width: 40px; height: 40px; border-radius: 50%; background: #E7F3FF; color: var(--blue); display: flex; align-items: center; justify-content: center; }
    .pb-actions { grid-column: 1 / -1; display: flex; justify-content: flex-end; gap: 8px; }

    .notif-pop { width: 380px; max-height: calc(100vh - 72px); display: flex; flex-direction: column; }
    .np-head { display: flex; align-items: center; justify-content: space-between; }
    .np-tabs { display: flex; gap: 8px; padding: 0 8px 8px; }
    .np-tabs .chip { height: 36px; font-size: 15px; }
    .np-list { overflow-y: auto; flex: 1; margin-bottom: 8px; }
    .np-item {
      display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px; border: none; background: none;
      border-radius: 8px; cursor: pointer; text-align: start;
    }
    .np-item:hover { background: var(--hover); }
    .np-ic {
      width: 56px; height: 56px; border-radius: 50%; color: #fff; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
    }
    .np-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .np-title { font-size: 15px; font-weight: 600; color: var(--ink); }
    .np-title.read { font-weight: 400; }
    .np-text { font-size: 13px; color: var(--muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .np-time { font-size: 13px; font-weight: 600; color: var(--blue); }
    .np-time.read { color: var(--muted); font-weight: 400; }
    .np-dot { width: 12px; height: 12px; border-radius: 50%; background: var(--blue); flex-shrink: 0; }
    .np-empty { text-align: center; color: var(--muted); padding: 24px 8px; }
    .np-empty p { margin: 8px 0 0; font-size: 17px; font-weight: 600; }

    @media (max-width: 1100px) {
      .top-center { flex-basis: 420px; }
      .tab { flex-basis: 80px; }
    }
    @media (max-width: 760px) {
      .top-center { display: none; }
      .topbar { padding: 0 8px; }
      .notif-pop, .acct-pop, .apps-pop { position: fixed; inset-inline: 8px; width: auto; top: 60px; }
    }
    /* Téléphone : carte en haut du fil, qui ne cache rien */
    @media (max-width: 768px) {
      .push-banner { position: static; width: auto; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
    }
  `]
})
export class AppComponent implements OnInit {
  menu: Menu = null;
  notifTab: 'all' | 'unread' = 'all';
  notifPreview: AppNotification[] = [];
  /** Barre du haut masquée sur les écrans de connexion / inscription. */
  chrome = signal(true);
  langOpen = false;
  readonly view = inject(ViewportService);
  readonly page = inject(PageMeta);
  /** Adresse affichée, sans paramètres. */
  readonly path = signal('');
  readonly inMessages = computed(() => /^\/messages(\/|$)/.test(this.path()));
  readonly mobileMenu = signal(false);
  readonly langLabel = LANG_INFO.label;
  readonly push = inject(PushService);
  private toast = inject(ToastService);

  constructor(
    public auth: AuthService,
    public rt: RealtimeService,
    private api: ApiService,
    private router: Router,
    private presence: PresenceService
  ) {
    inject(UpdateService).start();
    inject(LanguageService); // synchronise la langue choisie avec le compte (notifications traduites)
    effect(() => {
      if (this.auth.isLoggedIn()) {
        this.rt.connect();
        this.auth.refreshRoles().subscribe();
        this.api.unreadCount().subscribe(c => this.rt.unread.set(c));
      } else {
        this.rt.disconnect();
        this.rt.unread.set(0);
        this.presence.reset();
      }
    }, { allowSignalWrites: true });
    inject(ScrollKeeper);
    // Couleur de la barre d'état du téléphone : celle du haut de la page.
    const theme = inject(ChatThemeService);
    effect(() => {
      const color = !this.view.mobile() ? '#1877F2' : this.inMessages() && theme.dark() ? '#000000' : '#FFFFFF';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', color);
    });
    this.router.events.pipe(filter(e => e instanceof NavigationEnd || e instanceof NavigationSkipped)).subscribe(e => {
      this.mobileMenu.set(false);
      if (!(e instanceof NavigationEnd)) return;
      const url = e.urlAfterRedirects;
      this.path.set(url.split(/[?#]/)[0]);
      this.chrome.set(!/^\/(login|register|mot-de-passe-oublie|reinitialiser-mot-de-passe)(\?|$|\/)/.test(url));
      this.menu = null;
    });
  }

  ngOnInit() {
    this.rt.notification$.subscribe(() => {
      this.api.unreadCount().subscribe(c => this.rt.unread.set(c));
      if (this.menu === 'notif') this.loadNotifs();
    });
  }

  get roleLabel() {
    const r: string[] = [];
    if (this.auth.isArtisan) r.push(t('Artisan'));
    if (this.auth.isClient) r.push(t('Client'));
    if (this.auth.isAdmin) r.push(t('Administrateur'));
    else if (this.auth.isStaff) r.push(t('Modérateur'));
    return r.join(' · ') || t('Membre');
  }

  get pushStateLabel(): string {
    if (this.push.permission() === 'denied') return t('Bloquées dans le navigateur');
    return this.push.subscribed() ? t('Activées') : t('Désactivées');
  }

  get iosHelp(): string {
    return t('Pour recevoir vos appels et messages sur iPhone, installez YedPro : touchez Partager, puis « Sur l’écran d’accueil ».');
  }

  async enablePush() {
    const ok = await this.push.enable();
    if (ok) this.toast.show(t('Notifications activées sur cet appareil.'));
    else if (this.push.permission() === 'denied') this.toast.show(t('Notifications bloquées : autorisez-les dans les réglages du navigateur.'), undefined, 7000);
    else if (this.push.permission() === 'granted') this.toast.show(t("Impossible d'activer les notifications pour le moment."));
  }

  togglePush() {
    if (this.push.subscribed()) this.push.disable().then(() => this.toast.show(t('Notifications désactivées sur cet appareil.')));
    else this.enablePush();
  }

  install() {
    this.menu = null;
    this.mobileMenu.set(false);
    if (this.push.canInstall()) this.push.install();
    else this.toast.show(this.iosHelp, undefined, 10000);
  }

  get visibleNotifs() {
    return this.notifTab === 'unread' ? this.notifPreview.filter(n => !n.isRead) : this.notifPreview;
  }

  @HostListener('document:click')
  onDocClick() { this.menu = null; }

  @HostListener('document:keydown.escape')
  onEsc() { this.menu = null; }

  toggle(m: Menu) {
    this.menu = this.menu === m ? null : m;
    if (this.menu === 'notif') this.loadNotifs();
  }
  loadNotifs() {
    this.api.notifications().subscribe(n => this.notifPreview = n.slice(0, 12));
  }
  markAllNotif() {
    this.api.markAllRead().subscribe(() => {
      this.notifPreview.forEach(n => n.isRead = true);
      this.rt.unread.set(0);
    });
  }
  openNotif(n: AppNotification) {
    if (!n.isRead) {
      this.api.markRead(n.id).subscribe(() => {
        n.isRead = true;
        this.rt.unread.update(v => Math.max(0, v - 1));
      });
    }
    this.menu = null;
    if (n.linkUrl) this.router.navigateByUrl(n.linkUrl);
    else this.router.navigate(['/notifications']);
  }
  notifIcon(type: number) {
    return ['chat', 'quote', 'star', 'personAdd', 'check', 'comment', 'work', 'clock', 'like', 'campaign', 'campaign', 'info'][type] ?? 'bell';
  }
  notifColor(type: number) {
    return ['linear-gradient(135deg,#00B2FF,#006AFF)', '#F5A623', '#F7B928', '#1877F2', '#45BD62',
      '#9360F7', '#FB724B', '#2ABBA7', '#1877F2', '#C5162E', '#1877F2', '#2ABBA7'][type] ?? '#1877F2';
  }

  logout() {
    this.menu = null;
    this.push.forgetDevice();
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
