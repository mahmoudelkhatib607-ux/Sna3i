import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { BackCloseDirective } from '../core/navigation/back-close.directive';
import { I18N } from '../core/i18n/i18n.pipes';
import { IS_RTL } from '../core/i18n/i18n';
import { IconComponent } from './icon.component';

const VIDEO_RE = /\.(mp4|webm|mov|m4v|ogg)(\?.*)?$/i;
export const isVideoUrl = (url: string) => VIDEO_RE.test(url);

/** Photos et vidéos en plein écran : on glisse du doigt, ou flèches et clavier, pour passer de l'une à l'autre. */
@Component({
  selector: 'app-media-viewer',
  imports: [BackCloseDirective, IconComponent, I18N],
  template: `
  <div class="mv" role="dialog" aria-modal="true" (click)="$event.stopPropagation()" (appBackClose)="closed.emit()">
    <div class="mv-track" #track (scroll)="onScroll()">
      @for (url of media; track $index; let i = $index) {
        <div class="mv-slide" (click)="onSlide($event)">
          @if (i >= index - 1 && i <= index + 1) {
            @if (isVideo(url)) { <video [src]="url" controls playsinline preload="metadata" [attr.data-i]="i"></video> }
            @else { <img [src]="url" alt="" draggable="false" /> }
          }
        </div>
      }
    </div>
    <button class="mv-btn mv-close" (click)="closed.emit()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="24" /></button>
    @if (media.length > 1) {
      <div class="mv-count" dir="ltr">{{ index + 1 }} / {{ media.length }}</div>
      @if (index > 0) { <button class="mv-btn mv-prev" (click)="go(index - 1)" [attr.aria-label]="'Précédent' | t"><app-icon name="chevronRight" [size]="26" [class.mv-flip]="!rtl" /></button> }
      @if (index < media.length - 1) { <button class="mv-btn mv-next" (click)="go(index + 1)" [attr.aria-label]="'Suivant' | t"><app-icon name="chevronRight" [size]="26" [class.mv-flip]="rtl" /></button> }
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .mv { position: fixed; inset: 0; z-index: 1200; background: #000; }
    .mv-track {
      display: flex; width: 100%; height: 100%; overflow-x: auto; overflow-y: hidden;
      scroll-snap-type: x mandatory; overscroll-behavior: contain; scrollbar-width: none;
    }
    .mv-track::-webkit-scrollbar { display: none; }
    .mv-slide { flex: 0 0 100%; height: 100%; scroll-snap-align: center; scroll-snap-stop: always; display: flex; align-items: center; justify-content: center; }
    .mv-slide img, .mv-slide video { max-width: 100%; max-height: 100%; object-fit: contain; }
    .mv-btn {
      position: absolute; width: 44px; height: 44px; border-radius: 50%; border: none; padding: 0; cursor: pointer;
      background: rgba(60,60,60,.7); color: #fff; display: flex; align-items: center; justify-content: center;
    }
    .mv-btn:hover { background: rgba(100,100,100,.8); }
    .mv-close { top: calc(12px + env(safe-area-inset-top)); inset-inline-start: 12px; }
    .mv-prev, .mv-next { top: calc(50% - 22px); }
    .mv-prev { inset-inline-start: 10px; }
    .mv-next { inset-inline-end: 10px; }
    .mv-flip { transform: scaleX(-1); }
    .mv-count {
      position: absolute; top: calc(20px + env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); pointer-events: none;
      color: #fff; font-size: 14px; background: rgba(0,0,0,.55); padding: 4px 12px; border-radius: 14px;
    }
  `]
})
export class MediaViewerComponent implements AfterViewInit, OnDestroy {
  @Input({ required: true }) media: string[] = [];
  /** Média affiché à l'ouverture. */
  @Input() index = 0;
  @Output() closed = new EventEmitter<void>();
  @ViewChild('track') track!: ElementRef<HTMLElement>;
  isVideo = isVideoUrl;
  rtl = IS_RTL;
  private width = 0;
  private obs?: ResizeObserver;

  ngAfterViewInit() {
    // Aussi quand on tourne le téléphone : on reste sur le même média.
    this.obs = new ResizeObserver(() => this.move(this.index, 'instant'));
    this.obs.observe(this.track.nativeElement);
    this.move(this.index, 'instant');
    this.playCurrent();
  }
  ngOnDestroy() { this.obs?.disconnect(); }

  go(i: number) { if (i >= 0 && i < this.media.length) this.move(i, 'smooth'); }

  private move(i: number, behavior: ScrollBehavior) {
    const el = this.track.nativeElement;
    this.width = el.clientWidth;
    el.scrollTo({ left: i * el.clientWidth * (this.rtl ? -1 : 1), behavior });
  }

  onScroll() {
    const el = this.track.nativeElement;
    if (el.clientWidth !== this.width) return; // écran en train de tourner
    const i = Math.round(Math.abs(el.scrollLeft) / el.clientWidth);
    if (i === this.index || i >= this.media.length) return;
    this.index = i;
    setTimeout(() => this.playCurrent());
  }

  private playCurrent() {
    this.track.nativeElement.querySelectorAll('video').forEach(v => {
      if (Number(v.dataset['i']) === this.index) v.play().catch(() => {}); // le navigateur peut exiger un appui
      else v.pause();
    });
  }

  /** Un appui à côté du média ferme la visionneuse. */
  onSlide(ev: Event) { if (ev.target === ev.currentTarget) this.closed.emit(); }

  @HostListener('document:keydown.escape') onEsc() { this.closed.emit(); }
  // De droite à gauche, le média suivant est à gauche.
  @HostListener('document:keydown.arrowleft') onLeft() { this.go(this.index + (this.rtl ? 1 : -1)); }
  @HostListener('document:keydown.arrowright') onRight() { this.go(this.index + (this.rtl ? -1 : 1)); }
}
