import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { I18N } from '../core/i18n/i18n.pipes';

/**
 * Comparateur avant / après : l'image « après » est en fond, l'image « avant » est découpée
 * jusqu'au curseur. Glisser à la souris ou au doigt, ou flèches du clavier (curseur natif).
 */
@Component({
  selector: 'app-before-after',
  standalone: true,
  imports: [I18N],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
  <div class="ba" [style.--pos]="pos + '%'">
    <img class="ba-img" [src]="after" [alt]="'Après — {label}' | t: { label: label }" loading="lazy" draggable="false" />
    <img class="ba-img ba-before" [src]="before" [alt]="'Avant — {label}' | t: { label: label }" loading="lazy" draggable="false" />
    <span class="ba-tag left">{{ 'Avant' | t }}</span>
    <span class="ba-tag right">{{ 'Après' | t }}</span>
    <span class="ba-line" aria-hidden="true"><span class="ba-knob">‹ ›</span></span>
    <input class="ba-range" type="range" dir="ltr" min="0" max="100" step="1" [value]="pos"
           (input)="pos = +$any($event.target).value" [attr.aria-label]="'Comparer avant et après — {label}' | t: { label: label }" />
  </div>
  `,
  styles: [`
    :host { display: block; }
    .ba { position: relative; width: 100%; aspect-ratio: 4 / 3; overflow: hidden; background: var(--btn-gray); user-select: none; touch-action: pan-y; }
    .ba-img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; pointer-events: none; }
    .ba-before { clip-path: inset(0 calc(100% - var(--pos)) 0 0); }
    .ba-tag { position: absolute; top: 10px; padding: 3px 10px; border-radius: 12px; background: rgba(0,0,0,.6); color: #fff; font-size: 12px; font-weight: 700; pointer-events: none; }
    .ba-tag.left { left: 10px; }
    .ba-tag.right { right: 10px; }
    .ba-line { position: absolute; top: 0; bottom: 0; left: var(--pos); width: 3px; margin-left: -1.5px; background: #fff; box-shadow: 0 0 4px rgba(0,0,0,.4); pointer-events: none; }
    .ba-knob { position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); width: 40px; height: 40px; border-radius: 50%;
      background: #fff; box-shadow: 0 2px 6px rgba(0,0,0,.35); display: flex; align-items: center; justify-content: center; font-weight: 700; color: var(--ink); font-size: 15px; letter-spacing: -1px; }
    .ba-range { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: ew-resize; padding: 0; }
    .ba-range:focus-visible + .ba-line, .ba:has(.ba-range:focus-visible) .ba-knob { outline: 3px solid var(--blue); }
  `]
})
export class BeforeAfterComponent {
  @Input({ required: true }) before!: string;
  @Input({ required: true }) after!: string;
  @Input() label = '';
  pos = 50;
}
