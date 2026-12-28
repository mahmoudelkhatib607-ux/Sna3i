import { Component, HostListener, Input } from '@angular/core';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { IS_RTL } from '../../core/i18n/i18n';

/**
 * Grille média façon Facebook (1 à 5+), images ET vidéos, avec visionneuse
 * plein écran (lightbox) et navigation. Les vidéos sont détectées par extension.
 */
@Component({
  selector: 'app-post-media',
  standalone: true,
  imports: [IconComponent, I18N],
  template: `
  @if (media.length) {
    <div class="pm-grid" [attr.data-count]="displayCount">
      @for (url of visible; track url; let i = $index) {
        <div class="pm-cell" (click)="openLightbox(i)">
          @if (isVideo(url)) {
            <video [src]="url" class="pm-media" muted preload="metadata"></video>
            <div class="pm-play"><app-icon name="play" [size]="28" /></div>
          } @else {
            <img [src]="url" class="pm-media" alt="" loading="lazy" />
          }
          @if (i === visible.length - 1 && extraCount > 0) {
            <div class="pm-more">+{{ extraCount }}</div>
          }
        </div>
      }
    </div>
  }

  @if (lightboxIndex !== null) {
    <div class="lb-overlay" (click)="closeLightbox()">
      <button class="lb-close" (click)="closeLightbox()" [attr.aria-label]="'Fermer' | t">×</button>
      <button class="lb-arrow lb-left" (click)="prev(); $event.stopPropagation()" [attr.aria-label]="'Précédent' | t">‹</button>

      <div class="lb-stage" (click)="$event.stopPropagation()">
        @if (isVideo(media[lightboxIndex])) {
          <video [src]="media[lightboxIndex]" class="lb-media" controls autoplay></video>
        } @else {
          <img [src]="media[lightboxIndex]" class="lb-media" alt="" />
        }
        <div class="lb-counter">{{ lightboxIndex + 1 }} / {{ media.length }}</div>
      </div>

      <button class="lb-arrow lb-right" (click)="next(); $event.stopPropagation()" [attr.aria-label]="'Suivant' | t">›</button>
    </div>
  }
  `,
  styles: [`
    .pm-grid {
      display: grid; gap: 3px; border-radius: 10px; overflow: hidden; margin-top: 4px;
      grid-template-columns: 1fr 1fr;
    }
    .pm-cell { position: relative; cursor: pointer; overflow: hidden; background: #000; }
    .pm-media { width: 100%; height: 100%; object-fit: cover; display: block; }

    /* 1 média : pleine largeur, hauteur libre (contain) */
    .pm-grid[data-count="1"] { grid-template-columns: 1fr; }
    .pm-grid[data-count="1"] .pm-cell { max-height: 540px; }
    .pm-grid[data-count="1"] .pm-media { max-height: 540px; object-fit: contain; background: #000; }

    /* 2 médias : côte à côte */
    .pm-grid[data-count="2"] .pm-cell { aspect-ratio: 1 / 1; }

    /* 3 médias : un grand en haut + deux en bas */
    .pm-grid[data-count="3"] .pm-cell:first-child { grid-column: 1 / span 2; aspect-ratio: 16 / 9; }
    .pm-grid[data-count="3"] .pm-cell:not(:first-child) { aspect-ratio: 1 / 1; }

    /* 4 et plus : mosaïque 2×2 */
    .pm-grid[data-count="4"] .pm-cell { aspect-ratio: 1 / 1; }

    .pm-play {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%);
      width: 54px; height: 54px; border-radius: 50%; background: rgba(0,0,0,.55); color: #fff;
      display: flex; align-items: center; justify-content: center; font-size: 22px; pointer-events: none;
    }
    .pm-more {
      position: absolute; inset: 0; background: rgba(0,0,0,.45); color: #fff;
      display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 700;
    }

    /* Lightbox */
    .lb-overlay {
      position: fixed; inset: 0; z-index: 1200; background: rgba(0,0,0,.92);
      display: flex; align-items: center; justify-content: center; gap: 16px;
    }
    .lb-stage { position: relative; max-width: 92vw; max-height: 92vh; display: flex; }
    .lb-media { max-width: 92vw; max-height: 92vh; object-fit: contain; border-radius: 8px; background: #000; }
    .lb-close {
      position: absolute; top: 16px; inset-inline-end: 20px; z-index: 2; background: rgba(255,255,255,.15);
      border: none; color: #fff; width: 44px; height: 44px; border-radius: 50%; font-size: 26px; cursor: pointer;
    }
    .lb-arrow {
      flex-shrink: 0; width: 48px; height: 48px; border-radius: 50%; z-index: 2;
      background: rgba(255,255,255,.15); border: none; color: #fff; font-size: 28px; cursor: pointer;
    }
    .lb-arrow:hover, .lb-close:hover { background: rgba(255,255,255,.3); }
    .lb-counter {
      position: absolute; bottom: 12px; left: 50%; transform: translateX(-50%);
      color: #fff; font-size: 13px; background: rgba(0,0,0,.5); padding: 4px 10px; border-radius: 12px;
    }
    @media (max-width: 640px) { .lb-arrow { display: none; } }
  `]
})
export class PostMediaComponent {
  @Input() media: string[] = [];
  lightboxIndex: number | null = null;

  private static readonly VIDEO_RE = /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i;

  isVideo(url: string) { return PostMediaComponent.VIDEO_RE.test(url); }

  /** Nombre de cases affichées dans la grille (max 4, puis overlay +N). */
  get displayCount() { return Math.min(this.media.length, 4); }
  get visible() { return this.media.slice(0, this.displayCount); }
  get extraCount() { return this.media.length - this.displayCount; }

  openLightbox(visibleIdx: number) { this.lightboxIndex = visibleIdx; }
  closeLightbox() { this.lightboxIndex = null; }
  prev() {
    if (this.lightboxIndex === null) return;
    this.lightboxIndex = (this.lightboxIndex - 1 + this.media.length) % this.media.length;
  }
  next() {
    if (this.lightboxIndex === null) return;
    this.lightboxIndex = (this.lightboxIndex + 1) % this.media.length;
  }

  @HostListener('document:keydown.escape') onEsc() { if (this.lightboxIndex !== null) this.closeLightbox(); }
  // De droite à gauche, le média suivant est à gauche.
  @HostListener('document:keydown.arrowleft') onLeft() { if (this.lightboxIndex !== null) { if (IS_RTL) this.next(); else this.prev(); } }
  @HostListener('document:keydown.arrowright') onRight() { if (this.lightboxIndex !== null) { if (IS_RTL) this.prev(); else this.next(); } }
}
