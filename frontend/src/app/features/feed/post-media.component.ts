import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { IconComponent } from '../../shared/icon.component';
import { MediaViewerComponent, isVideoUrl } from '../../shared/media-viewer.component';

/**
 * Grille média façon Facebook (1 à 5+), images ET vidéos, ouvertes en plein
 * écran dans la visionneuse. Les vidéos sont détectées par extension.
 */
@Component({
  selector: 'app-post-media',
  imports: [IconComponent, MediaViewerComponent],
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
    <app-media-viewer [media]="media" [index]="lightboxIndex" (closed)="lightboxIndex = null" />
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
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
  `]
})
export class PostMediaComponent {
  @Input() media: string[] = [];
  lightboxIndex: number | null = null;

  isVideo = isVideoUrl;

  /** Nombre de cases affichées dans la grille (max 4, puis overlay +N). */
  get displayCount() { return Math.min(this.media.length, 4); }
  get visible() { return this.media.slice(0, this.displayCount); }
  get extraCount() { return this.media.length - this.displayCount; }

  openLightbox(i: number) { this.lightboxIndex = i; }
}
