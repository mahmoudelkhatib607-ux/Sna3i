import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { PortfolioItem } from '../../core/models/models';
import { BeforeAfterComponent } from '../../shared/before-after.component';
import { MediaViewerComponent, isVideoUrl } from '../../shared/media-viewer.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/**
 * Une réalisation : comparateur entre la première photo « avant » et la première photo « après »,
 * puis toutes les photos et vidéos de chaque côté, à ouvrir en plein écran.
 */
@Component({
  selector: 'app-before-after-card',
  imports: [DatePipe, BeforeAfterComponent, MediaViewerComponent, IconComponent, I18N],
  template: `
  <div class="card bc">
    @if (photoBefore && photoAfter) { <app-before-after [before]="photoBefore" [after]="photoAfter" [label]="item.title" /> }
    @if (!photoBefore || !photoAfter || media.length > 2) {
      @for (g of groups; track g.label) {
        <div class="bc-group">
          <strong>{{ g.label | t }}</strong>
          <div class="bc-row">
            @for (url of g.urls; track $index; let i = $index) {
              <button type="button" class="bc-cell" (click)="open = g.start + i" [attr.aria-label]="'Ouvrir en plein écran' | t">
                @if (isVideo(url)) { <video [src]="url + '#t=0.1'" muted playsinline preload="metadata"></video><span class="bc-play"><app-icon name="play" [size]="20" /></span> }
                @else { <img [src]="url" alt="" loading="lazy" /> }
              </button>
            }
          </div>
        </div>
      }
    }
    <div class="bc-body">
      <div>
        <strong dir="auto">{{ item.title }}</strong>
        @if (item.description) { <p dir="auto">{{ item.description }}</p> }
        <span class="small muted">{{ item.createdAt | date:'d MMMM y' }}</span>
      </div>
      @if (canDelete) { <button class="icon-btn-plain" (click)="removed.emit()" [attr.aria-label]="'Supprimer la réalisation' | t"><app-icon name="trash" [size]="18" /></button> }
    </div>
  </div>
  @if (open !== null) { <app-media-viewer [media]="media" [index]="open" (closed)="open = null" /> }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .bc { padding: 0; overflow: hidden; }
    .bc-group { padding: 10px 16px 0; }
    .bc-row { display: flex; gap: 6px; overflow-x: auto; padding: 6px 0 2px; scrollbar-width: thin; }
    .bc-cell { position: relative; flex: 0 0 104px; height: 104px; border: none; padding: 0; border-radius: 8px; overflow: hidden; cursor: pointer; background: var(--btn-gray); }
    .bc-cell img, .bc-cell video { width: 100%; height: 100%; object-fit: cover; display: block; }
    .bc-play { position: absolute; inset: 0; margin: auto; width: 38px; height: 38px; border-radius: 50%; background: rgba(0,0,0,.55); color: #fff; display: flex; align-items: center; justify-content: center; }
    .bc-body { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; padding: 12px 16px; }
    .bc-body strong { display: block; }
    .bc-body p { margin: 4px 0; }
  `]
})
export class BeforeAfterCardComponent {
  @Input({ required: true }) set value(it: PortfolioItem) {
    this.item = it;
    const before = [it.beforeUrl, ...it.moreBefore], after = [it.afterUrl, ...it.moreAfter];
    this.groups = [{ label: 'Avant', urls: before, start: 0 }, { label: 'Après', urls: after, start: before.length }];
    this.media = [...before, ...after];
    this.photoBefore = before.find(u => !isVideoUrl(u));
    this.photoAfter = after.find(u => !isVideoUrl(u));
  }
  @Input() canDelete = false;
  @Output() removed = new EventEmitter<void>();
  item!: PortfolioItem;
  groups: { label: string; urls: string[]; start: number }[] = [];
  media: string[] = [];
  photoBefore?: string;
  photoAfter?: string;
  /** Média ouvert en plein écran. */
  open: number | null = null;
  isVideo = isVideoUrl;
}
