import { Component, EventEmitter, Input, Output, computed, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Barre du bas du téléphone : accueil, demandes, artisans, marketplace, notifications, moi (l'agenda est dans le menu). */
@Component({
  selector: 'app-mobile-nav',
  imports: [RouterLink, AvatarComponent, IconComponent, I18N],
  template: `
  <nav class="mn" [attr.aria-label]="'Navigation' | t">
    <a class="mn-tab" routerLink="/feed" [class.on]="is('/feed')" (click)="again('/feed')" [attr.aria-label]="'Accueil' | t">
      <app-icon [name]="is('/feed') ? 'home' : 'homeOutline'" [size]="28" />
    </a>
    @if (auth.isLoggedIn()) {
      <a class="mn-tab" routerLink="/demandes" [class.on]="is('/demandes')" (click)="again('/demandes')" [attr.aria-label]="'Demandes de travaux' | t">
        <app-icon [name]="is('/demandes') ? 'jobs' : 'jobsOutline'" [size]="28" />
      </a>
    }
    <a class="mn-tab" routerLink="/search" [class.on]="is('/search')" (click)="again('/search')" [attr.aria-label]="'Artisans' | t">
      <app-icon [name]="is('/search') ? 'people' : 'peopleOutline'" [size]="29" />
    </a>
    <a class="mn-tab" routerLink="/marketplace" [class.on]="is('/marketplace')" (click)="again('/marketplace')" [attr.aria-label]="'Marketplace' | t">
      <app-icon [name]="is('/marketplace') ? 'market' : 'marketOutline'" [size]="28" />
    </a>
    @if (auth.isLoggedIn()) {
      <a class="mn-tab" routerLink="/notifications" [class.on]="is('/notifications')" (click)="again('/notifications')" [attr.aria-label]="'Notifications' | t">
        <app-icon [name]="is('/notifications') ? 'bell' : 'bellOutline'" [size]="28" />
        @if (rt.unread() > 0) { <span class="mn-badge">{{ rt.unread() > 99 ? '99+' : rt.unread() }}</span> }
      </a>
      @if (auth.isArtisan) {
        <a class="mn-tab me" [routerLink]="['/artisans', auth.userId]" [class.on]="is('/artisans/' + auth.userId)" [attr.aria-label]="'Profil' | t">
          <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="30" />
        </a>
      } @else {
        <button class="mn-tab me" (click)="menu.emit()" [attr.aria-label]="'Menu' | t">
          <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="30" />
        </button>
      }
    } @else {
      <a class="mn-tab" routerLink="/login" [attr.aria-label]="'Se connecter' | t"><app-icon name="person" [size]="28" /></a>
    }
  </nav>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .mn {
      position: fixed; inset-inline: 0; bottom: 0; z-index: 100; display: flex; background: #fff;
      border-top: 1px solid var(--line); padding-bottom: env(safe-area-inset-bottom);
    }
    .mn-tab {
      flex: 1; height: var(--botnav-h); position: relative; display: flex; align-items: center; justify-content: center;
      border: none; background: none; padding: 0; color: #1C1E21; text-decoration: none !important; cursor: pointer;
      -webkit-tap-highlight-color: transparent;
    }
    .mn-tab:active app-icon, .mn-tab:active app-avatar { transform: scale(.9); }
    .mn-tab.on { color: var(--blue); }
    .mn-tab.me.on app-avatar { box-shadow: 0 0 0 2px #fff, 0 0 0 4px var(--blue); }
    .mn-badge {
      position: absolute; top: 5px; inset-inline-start: calc(50% + 3px); min-width: 19px; height: 19px; padding: 0 5px; border-radius: 10px;
      background: var(--red); color: #fff; font-size: 12px; font-weight: 700; line-height: 19px; text-align: center; box-shadow: 0 0 0 2px #fff;
    }
  `]
})
export class MobileNavComponent {
  /** Adresse de la page affichée, sans paramètres. */
  @Input({ required: true }) set path(v: string) { this.current.set(v); }
  @Output() menu = new EventEmitter<void>();
  auth = inject(AuthService);
  rt = inject(RealtimeService);
  private current = signal('');
  private section = computed(() => this.current());

  is(link: string) { return this.section() === link || this.section().startsWith(link + '/'); }
  /** Onglet déjà ouvert : on remonte en haut. */
  again(link: string) { if (this.current() === link) window.scrollTo({ top: 0, behavior: 'smooth' }); }
}
