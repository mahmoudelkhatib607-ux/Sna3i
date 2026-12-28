import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { ReactionType } from '../core/models/models';
import { IconComponent } from './icon.component';
import { t } from '../core/i18n/i18n';

export interface ReactionMeta { type: ReactionType; label: string; icon: string; color: string; bg: string; face: boolean; }

/**
 * Réactions (icônes Fluent dans des pastilles colorées : dessin original, pas celui de Facebook).
 * Libellés lus à la demande (getter) : traduits dans la langue de la page.
 */
export const REACTIONS: ReactionMeta[] = [
  { type: 0, get label() { return t('J’aime'); }, icon: 'like', color: '#1877F2', bg: 'linear-gradient(180deg,#3FA0FF,#0866FF)', face: false },
  { type: 1, get label() { return t('J’adore'); }, icon: 'heart', color: '#F02849', bg: 'linear-gradient(180deg,#FF6B81,#E41E3F)', face: false },
  { type: 2, get label() { return t('Bravo'); }, icon: 'trophy', color: '#E07B00', bg: 'linear-gradient(180deg,#FFB547,#F08A00)', face: false },
  { type: 3, get label() { return t('Haha'); }, icon: 'laugh', color: '#E8A300', bg: '#5C3A00', face: true },
  { type: 4, get label() { return t('Wouah'); }, icon: 'surprise', color: '#E8A300', bg: '#5C3A00', face: true },
  { type: 5, get label() { return t('Triste'); }, icon: 'sad', color: '#E8A300', bg: '#5C3A00', face: true }
];

export function reactionMeta(t: ReactionType | null | undefined): ReactionMeta {
  return REACTIONS.find(r => r.type === t) ?? REACTIONS[0];
}

/** Pastille ronde d'une réaction. */
@Component({
  selector: 'app-reaction-icon',
  standalone: true,
  imports: [IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (meta.face) {
      <span class="rx face" [style.width.px]="size" [style.height.px]="size" [style.color]="'#FFC83D'">
        <span class="inner" [style.background]="meta.bg"></span>
        <app-icon [name]="meta.icon" [size]="size * 1.18" />
      </span>
    } @else {
      <span class="rx" [style.width.px]="size" [style.height.px]="size" [style.background]="meta.bg">
        <app-icon [name]="meta.icon" [size]="size * 0.62" />
      </span>
    }
  `,
  styles: [`
    :host { display: inline-flex; line-height: 0; }
    .rx { position: relative; border-radius: 50%; color: #fff; display: inline-flex; align-items: center; justify-content: center; overflow: hidden; }
    .rx.face { overflow: visible; }
    .rx.face .inner { position: absolute; inset: 18%; border-radius: 50%; }
    .rx.face app-icon { position: relative; }
  `]
})
export class ReactionIconComponent {
  @Input({ required: true }) type!: ReactionType;
  @Input() size = 18;
  get meta() { return reactionMeta(this.type); }
}
