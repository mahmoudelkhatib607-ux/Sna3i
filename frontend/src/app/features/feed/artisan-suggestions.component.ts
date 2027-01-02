import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ArtisanCard } from '../../core/models/models';
import { ChatDockService } from '../messages/chat-dock.component';
import { IconComponent } from '../../shared/icon.component';
import { ScrollRowComponent } from '../../shared/scroll-row.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { list, t } from '../../core/i18n/i18n';

/** « Artisans que vous pourriez suivre » (utilisateur connecté). */
@Component({
  selector: 'app-artisan-suggestions',
  imports: [RouterLink, IconComponent, ScrollRowComponent, I18N],
  template: `
  @if (suggestions.length) {
    <div class="card sg">
      <div class="sg-head">
        <h3>{{ 'Artisans que vous pourriez suivre' | t }}</h3>
        <a routerLink="/search" class="btn btn-flat btn-sm">{{ 'Voir tout' | t }}</a>
      </div>
      <app-scroll-row class="sg-row">
        @for (a of suggestions; track a.userId) {
          <div class="sg-card">
            <a class="sg-photo" [routerLink]="['/artisans', a.userId]">
              @if (a.avatarUrl) {
                <img loading="lazy" decoding="async" [src]="a.avatarUrl" alt="" />
              } @else {
                <div class="sg-photo-fallback"><app-icon name="person" [size]="96" /></div>
              }
            </a>
            <button class="sg-x" (click)="dismissSuggestion(a)" [attr.aria-label]="'Retirer' | t">
              <app-icon name="close" [size]="16" />
            </button>
            <div class="sg-info">
              <a class="sg-name" [routerLink]="['/artisans', a.userId]">
                {{ a.fullName }}
                @if (a.isVerified) { <span class="verified-badge"><app-icon name="check" [size]="10" /></span> }
              </a>
              <div class="sg-sub">{{ tradesOf(a) }}</div>
              <div class="sg-sub">
                @if (a.cityName) { {{ a.cityName | t }} }
                @if (a.reviewsCount) { · <span class="stars">★</span> {{ a.averageRating }} }
              </div>
              <button class="btn btn-secondary btn-block" (click)="followSuggestion(a)" [disabled]="followBusy[a.userId]">
                <app-icon name="personAdd" [size]="18" /> {{ 'Suivre' | t }}
              </button>
              <button class="btn btn-ghost btn-block" (click)="dismissSuggestion(a)">{{ 'Retirer' | t }}</button>
            </div>
          </div>
        }
      </app-scroll-row>
    </div>
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    /* ---------- Suggestions ---------- */
    .sg { margin-bottom: 16px; padding: 12px 0 16px; }
    .sg-head { display: flex; align-items: center; justify-content: space-between; padding: 0 16px 12px; }
    .sg-head h3 { margin: 0; font-size: 17px; font-weight: 600; }
    .sg-row { --row-pad: 16px; }
    .sg-card {
      position: relative; flex: 0 0 200px; border: 1px solid var(--line); border-radius: 8px;
      overflow: hidden; display: flex; flex-direction: column; background: #fff;
    }
    .sg-photo { display: block; width: 100%; aspect-ratio: 1 / 1; background: var(--btn-gray); }
    .sg-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .sg-photo-fallback {
      width: 100%; height: 100%; display: flex; align-items: flex-end; justify-content: center;
      color: #BCC0C4; overflow: hidden;
    }
    .sg-photo-fallback app-icon { transform: translateY(10%) scale(1.5); }
    .sg-x {
      position: absolute; top: 8px; inset-inline-end: 8px; width: 28px; height: 28px; border-radius: 50%;
      border: none; cursor: pointer; background: rgba(0,0,0,.45); color: #fff;
      display: flex; align-items: center; justify-content: center;
    }
    .sg-x:hover { background: rgba(0,0,0,.6); }
    .sg-info { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 2px; flex: 1; }
    .sg-name {
      font-weight: 600; font-size: 17px; color: var(--ink); line-height: 1.2;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .sg-name:hover { text-decoration: underline; }
    .sg-sub { font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 17px; }
    .sg-info .btn { margin-top: 6px; }
    .sg-info .btn + .btn { margin-top: 6px; }
    @media (max-width: 768px) {
      .sg { margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .sg-head { padding: 0 12px 10px; }
      .sg-row { --row-pad: 12px; }
      .sg-card { flex-basis: 58vw; max-width: 240px; border-radius: 12px; }
    }
  `]
})
export class ArtisanSuggestionsComponent implements OnInit {
  private api = inject(ApiService);
  private dock = inject(ChatDockService);
  suggestions: ArtisanCard[] = [];
  followBusy: Record<string, boolean> = {};

  ngOnInit() { this.load(); }

  load() {
    this.api.suggestions().subscribe({ next: s => this.suggestions = s, error: () => this.suggestions = [] });
  }

  /** Suit un artisan suggéré, le retire des suggestions et rafraîchit les bulles de contacts. */
  followSuggestion(a: ArtisanCard) {
    if (this.followBusy[a.userId]) return;
    this.followBusy[a.userId] = true;
    this.api.follow(a.userId).subscribe({
      next: () => {
        this.suggestions = this.suggestions.filter(s => s.userId !== a.userId);
        this.followBusy[a.userId] = false;
        this.dock.loadContacts(); // met à jour les bulles de contacts flottantes
      },
      error: () => this.followBusy[a.userId] = false
    });
  }

  /** Masque une suggestion (sans la suivre). */
  dismissSuggestion(a: ArtisanCard) {
    this.suggestions = this.suggestions.filter(s => s.userId !== a.userId);
  }

  /** Métiers d'un artisan suggéré, traduits (« Artisan » s'il n'en a pas). */
  tradesOf(a: ArtisanCard) { return list(a.trades.map(x => t(x))) || t('Artisan'); }
}
