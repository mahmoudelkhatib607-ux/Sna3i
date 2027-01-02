import { AfterViewInit, Component, ElementRef, NgZone, OnDestroy, ViewChild, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { IconComponent } from './icon.component';
import { I18N } from '../core/i18n/i18n.pipes';
import { IS_RTL } from '../core/i18n/i18n';

/** Rangée défilante avec flèches « précédent / suivant » (stories, suggestions). Le contenu est projeté. */
@Component({
  selector: 'app-scroll-row',
  imports: [IconComponent, I18N],
  template: `
    @if (!atStart()) {
      <button type="button" class="row-nav left" (click)="scroll(-1)" [attr.aria-label]="'Précédent' | t">
        <app-icon name="chevronLeft" [size]="24" class="rtl-flip" />
      </button>
    }
    <div class="row" #row (scroll)="update()"><ng-content /></div>
    @if (!atEnd()) {
      <button type="button" class="row-nav right" (click)="scroll(1)" [attr.aria-label]="'Suivant' | t">
        <app-icon name="chevronRight" [size]="24" class="rtl-flip" />
      </button>
    }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; position: relative; }
    .row { display: flex; gap: 8px; overflow-x: auto; padding: 0 var(--row-pad, 0); scrollbar-width: none; scroll-behavior: smooth; }
    .row::-webkit-scrollbar { display: none; }
    .row-nav {
      position: absolute; top: 50%; transform: translateY(-50%); z-index: 6;
      width: 48px; height: 48px; border-radius: 50%; border: none; cursor: pointer;
      background: #fff; color: var(--muted); box-shadow: 0 2px 8px rgba(0,0,0,.2);
      display: flex; align-items: center; justify-content: center;
    }
    .row-nav:hover { background: var(--hover); }
    .row-nav.left { inset-inline-start: 8px; }
    .row-nav.right { inset-inline-end: 8px; }
    @media (hover: none), (max-width: 768px) { .row-nav { display: none; } }
  `]
})
export class ScrollRowComponent implements AfterViewInit, OnDestroy {
  @ViewChild('row', { static: true }) row!: ElementRef<HTMLElement>;
  atStart = signal(true);
  atEnd = signal(true);
  private zone = inject(NgZone);
  private size?: ResizeObserver;
  private content?: MutationObserver;

  ngAfterViewInit() {
    // Largeur ou contenu modifié : les flèches suivent sans que l'écran parent s'en occupe.
    const refresh = () => this.zone.run(() => this.update());
    this.size = new ResizeObserver(refresh);
    this.size.observe(this.row.nativeElement);
    this.content = new MutationObserver(refresh);
    this.content.observe(this.row.nativeElement, { childList: true });
  }
  ngOnDestroy() { this.size?.disconnect(); this.content?.disconnect(); }

  scroll(dir: number) {
    // De droite à gauche (arabe), « suivant » fait défiler la rangée vers la gauche.
    this.row.nativeElement.scrollBy({ left: dir * 360 * (IS_RTL ? -1 : 1), behavior: 'smooth' });
  }

  update() {
    const el = this.row.nativeElement;
    const x = Math.abs(el.scrollLeft); // négatif de droite à gauche
    this.atStart.set(x <= 1);
    this.atEnd.set(x + el.clientWidth >= el.scrollWidth - 1);
  }
}
