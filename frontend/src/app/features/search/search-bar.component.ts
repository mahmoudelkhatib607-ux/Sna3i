import { Component, ElementRef, HostListener, OnInit, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { NgTemplateOutlet } from '@angular/common';
import { Params, Router } from '@angular/router';
import { Subject, catchError, debounceTime, distinctUntilChanged, of, switchMap } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ReferenceService } from '../../core/services/reference.service';
import { ArtisanCard, Trade } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { BackCloseDirective } from '../../core/navigation/back-close.directive';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t, list } from '../../core/i18n/i18n';
import { initialsOf } from '../../shared/names';

/**
 * Barre de recherche du header avec suggestions instantanées (nom, mot-clé ou
 * métier), façon Facebook. Desktop : liste déroulante. Mobile : overlay plein écran.
 */
@Component({
  selector: 'app-search-bar',
  imports: [BackCloseDirective, FormsModule, NgTemplateOutlet, IconComponent, AvatarComponent, I18N],
  template: `
  <!-- Liste de suggestions, réutilisée en desktop et en mobile -->
  <ng-template #sugg>
    <button class="sb-item" (click)="submit()">
      <span class="sb-ic sb-ic-blue"><app-icon name="search" [size]="20" /></span>
      <span [innerHTML]="'Rechercher « <strong>{q}</strong> »' | thtml: { q: q }"></span>
    </button>

    @if (tradeMatches.length) {
      <div class="sb-section">{{ 'Métiers' | t }}</div>
      @for (t of tradeMatches; track t.id) {
        <button class="sb-item" (click)="goTrade(t)">
          <span class="sb-ic"><app-icon name="wrench" [size]="18" /></span>
          <span>{{ t.name | t }}</span>
        </button>
      }
    }

    @if (artisanMatches.length) {
      <div class="sb-section">{{ 'Artisans' | t }}</div>
      @for (a of artisanMatches; track a.userId) {
        <button class="sb-item" (click)="goArtisan(a)">
          <app-avatar [name]="a.fullName" [src]="a.avatarUrl" [size]="36" />
          <span class="sb-item-body">
            <span class="sb-name">{{ a.fullName }}
              @if (a.isVerified) { <span class="verified-badge"><app-icon name="check" [size]="10" /></span> }
            </span>
            <span class="sb-sub">{{ subtitle(a) }}</span>
          </span>
        </button>
      }
    }

    @if (!loading && !tradeMatches.length && !artisanMatches.length) {
      <div class="sb-empty">{{ 'Aucune suggestion. Appuyez sur Entrée pour lancer la recherche.' | t }}</div>
    }
  </ng-template>

  <div class="sb">
    <div class="sb-box">
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8a8d91" stroke-width="2.2">
        <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>
      </svg>
      <input [(ngModel)]="q" (ngModelChange)="onInput($event)" (focus)="open=true"
             (keyup.enter)="submit()" [placeholder]="'Rechercher sur YedPro' | t" dir="auto" />
      @if (q) { <button class="sb-clear" (click)="clear()" [attr.aria-label]="'Effacer' | t">×</button> }
    </div>

    <!-- Déclencheur mobile : ouvre l'overlay plein écran -->
    <button class="sb-mobile-trigger" (click)="openMobile()" [attr.aria-label]="'Rechercher' | t">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
        <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>
      </svg>
    </button>

    @if (open && q.trim().length >= 1) {
      <div class="sb-drop">
        <ng-container *ngTemplateOutlet="sugg"></ng-container>
      </div>
    }
  </div>

  <!-- Overlay plein écran (mobile) -->
  @if (mobileOpen) {
    <div class="sb-overlay" (appBackClose)="closeMobile()">
      <div class="sb-overlay-head">
        <button class="sb-back" (click)="closeMobile()" [attr.aria-label]="'Retour' | t">
          <svg class="rtl-flip" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
            <path d="M15 18l-6-6 6-6"/>
          </svg>
        </button>
        <div class="sb-box sb-box-mobile">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#8a8d91" stroke-width="2.2">
            <circle cx="11" cy="11" r="7"/><path d="M20 20l-3.5-3.5"/>
          </svg>
          <input #mobileInput [(ngModel)]="q" (ngModelChange)="onInput($event)"
                 type="text" enterkeyhint="search" (keyup.enter)="submit()" [placeholder]="'Rechercher un artisan, un métier…' | t" dir="auto" />
          @if (q) { <button class="sb-clear" (click)="clear()" [attr.aria-label]="'Effacer' | t">×</button> }
        </div>
      </div>
      <div class="sb-overlay-body">
        @if (q.trim().length >= 1) {
          <ng-container *ngTemplateOutlet="sugg"></ng-container>
        } @else {
          <div class="sb-empty">{{ 'Tapez un nom, un mot-clé ou un métier.' | t }}</div>
        }
      </div>
    </div>
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .sb { position: relative; }
    .sb-box {
      display: flex; align-items: center; gap: 8px; background: var(--bg); color: var(--placeholder);
      border-radius: 20px; height: 40px; padding: 0 12px; width: 240px; max-width: 30vw;
    }
    .sb-box input {
      border: none; background: none; outline: none; box-shadow: none; flex: 1; min-width: 0;
      font-size: 15px; color: var(--ink); padding: 0;
    }
    .sb-clear {
      border: none; background: none; cursor: pointer; font-size: 18px; color: var(--muted); line-height: 1;
    }
    .sb-mobile-trigger {
      display: none; border: none; background: var(--bg); color: var(--ink);
      width: 40px; height: 40px; border-radius: 50%; cursor: pointer;
      align-items: center; justify-content: center;
    }
    .sb-drop {
      position: absolute; top: calc(100% + 8px); inset-inline-start: -48px; width: 360px;
      background: #fff; border-radius: 8px; box-shadow: var(--shadow-pop);
      padding: 8px; z-index: 200; max-height: 70vh; overflow-y: auto;
    }
    .sb-section { font-size: 17px; font-weight: 600; color: var(--ink); padding: 8px 8px 4px; }
    .sb-item {
      display: flex; align-items: center; gap: 12px; width: 100%; text-align: start;
      border: none; background: none; padding: 8px; border-radius: 6px; cursor: pointer;
      font-size: 15px; color: var(--ink);
    }
    .sb-item:hover { background: var(--hover); }
    .sb-ic {
      width: 36px; height: 36px; border-radius: 50%; flex-shrink: 0; background: var(--btn-gray); color: var(--ink);
      display: flex; align-items: center; justify-content: center;
    }
    .sb-ic-blue { background: var(--blue); color: #fff; }
    .sb-item-body { display: flex; flex-direction: column; line-height: 1.25; min-width: 0; }
    .sb-name { font-weight: 600; font-size: 15px; color: var(--ink); display: inline-flex; align-items: center; }
    .sb-sub { font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .sb-empty { padding: 12px 8px; font-size: 15px; color: var(--muted); }

    /* Overlay plein écran mobile */
    .sb-overlay {
      position: fixed; inset: 0; z-index: 1100; background: #fff;
      display: flex; flex-direction: column;
    }
    .sb-overlay-head {
      display: flex; align-items: center; gap: 8px; padding: env(safe-area-inset-top) 12px 0 4px;
      border-bottom: 1px solid var(--line); height: calc(56px + env(safe-area-inset-top)); flex-shrink: 0;
    }
    .sb-back {
      border: none; background: none; cursor: pointer; color: var(--ink);
      width: 40px; height: 40px; border-radius: 50%; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
    }
    .sb-back:hover { background: var(--hover, #f0f2f5); }
    .sb-box-mobile { flex: 1; min-width: 0; width: auto; max-width: none; }
    .sb-overlay-body { flex: 1; overflow-y: auto; padding: 6px; }

    /* Bascule desktop ↔ mobile */
    @media (max-width: 640px) {
      .sb-box:not(.sb-box-mobile) { display: none; }
      .sb-mobile-trigger { display: flex; }
      .sb-drop { display: none; }   /* on utilise l'overlay plein écran à la place */
    }
  `]
})
export class SearchBarComponent implements OnInit {
  @ViewChild('mobileInput') mobileInput?: ElementRef<HTMLInputElement>;

  q = '';
  open = false;
  mobileOpen = false;
  loading = false;
  artisanMatches: ArtisanCard[] = [];
  tradeMatches: Trade[] = [];
  private trades: Trade[] = [];
  private query$ = new Subject<string>();

  constructor(
    private api: ApiService,
    private ref: ReferenceService,
    private router: Router,
    private host: ElementRef
  ) {}

  ngOnInit() {
    this.ref.trades$.subscribe(t => this.trades = t);
    this.query$.pipe(
      debounceTime(250),
      distinctUntilChanged(),
      switchMap(q => {
        this.loading = true;
        // Une erreur passagère ne doit pas couper les suggestions suivantes.
        return this.api.searchArtisans({ q }).pipe(catchError(() => of<ArtisanCard[]>([])));
      })
    ).subscribe({
      next: r => { this.artisanMatches = r.slice(0, 5); this.loading = false; },
      error: () => { this.artisanMatches = []; this.loading = false; }
    });
  }

  onInput(value: string) {
    this.open = true;
    const q = value.trim().toLowerCase();
    // Nom français (référence) ou nom traduit : on trouve « Plombier » en tapant aussi son nom en arabe.
    this.tradeMatches = q
      ? this.trades.filter(x => x.name.toLowerCase().includes(q) || t(x.name).toLowerCase().includes(q)).slice(0, 4)
      : [];
    if (q.length >= 1) this.query$.next(value.trim());
    else this.artisanMatches = [];
  }

  openMobile() {
    this.mobileOpen = true;
    this.open = false;
    setTimeout(() => this.mobileInput?.nativeElement.focus(), 50);
  }

  closeMobile() { this.mobileOpen = false; }

  submit() {
    const q = this.q.trim();
    if (!q) return;
    this.leave(['/search'], { q });
  }

  goArtisan(a: ArtisanCard) {
    this.leave(['/artisans', a.userId]);
  }

  goTrade(t: Trade) {
    this.leave(['/search'], { tradeId: t.id });
  }

  clear() {
    this.q = '';
    this.artisanMatches = [];
    this.tradeMatches = [];
  }

  /** La recherche plein écran laisse sa place à la page ouverte : « retour » revient à la page d'avant. */
  private leave(to: string[], queryParams?: Params) {
    this.router.navigate(to, { queryParams, replaceUrl: this.mobileOpen });
    this.close();
  }

  private close() {
    this.open = false;
    this.mobileOpen = false;
  }

  @HostListener('document:click', ['$event'])
  onDocClick(ev: MouseEvent) {
    if (!this.host.nativeElement.contains(ev.target)) this.open = false;
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.mobileOpen) this.closeMobile();
    else this.open = false;
  }

  initials(name: string) {
    return initialsOf(name);
  }

  /** Sous-titre d'une suggestion : métiers, sinon ville, sinon « Artisan » (traduits). */
  subtitle(a: ArtisanCard): string {
    return list(a.trades.map(x => t(x))) || t(a.cityName) || t('Artisan');
  }
}
