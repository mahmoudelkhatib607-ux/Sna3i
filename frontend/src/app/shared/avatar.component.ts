import { ChangeDetectionStrategy, Component, Input } from '@angular/core';

const PALETTE = ['#1877F2', '#E4405F', '#45BD62', '#F5A623', '#9360F7', '#FF66BF', '#2ABBA7', '#FB724B', '#0A7CFF', '#8C6B4F'];

/** Photo de profil ronde ; à défaut, initiales sur une couleur stable dérivée du nom. */
@Component({
  selector: 'app-avatar',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (src) {
      <img loading="lazy" decoding="async" [src]="src" alt="" [style.width.px]="size" [style.height.px]="size" />
    } @else {
      <span class="fallback" [style.width.px]="size" [style.height.px]="size"
            [style.font-size.px]="size * 0.4" [style.background]="color">{{ initials }}</span>
    }
    @if (online) { <span class="online" [style.width.px]="dot" [style.height.px]="dot" [style.margin.px]="size > 80 ? size * .05 : 0"></span> }
    @else if (recent) { <span class="recent">{{ recent }}</span> }
  `,
  styles: [`
    :host { position: relative; display: inline-flex; flex-shrink: 0; border-radius: 50%; line-height: 1; }
    img { border-radius: 50%; object-fit: cover; display: block; background: var(--btn-gray); }
    .fallback {
      border-radius: 50%; color: #fff; font-weight: 700; letter-spacing: .02em;
      display: flex; align-items: center; justify-content: center; user-select: none;
    }
    .recent {
      position: absolute; inset-inline-end: -4px; bottom: -2px; padding: 0 4px; border-radius: 10px;
      background: #E7F3E8; color: #31A24C; font-size: 10px; font-weight: 700; line-height: 15px;
      white-space: nowrap; box-shadow: 0 0 0 2px var(--avatar-ring, #fff);
    }
    .online {
      position: absolute; inset-inline-end: 0; bottom: 0; border-radius: 50%;
      background: #31A24C; box-shadow: 0 0 0 2px var(--avatar-ring, #fff);
    }
  `]
})
export class AvatarComponent {
  @Input() name: string | null | undefined = '';
  @Input() src: string | null | undefined = null;
  @Input() size = 40;
  @Input() online = false;
  /** Pastille « 5 min » (dernière activité récente) quand la personne n'est pas en ligne. */
  @Input() recent: string | null = null;

  get initials() {
    return (this.name || '?').trim().split(/\s+/).map(s => s[0]).slice(0, 2).join('').toUpperCase();
  }
  get color() {
    const n = this.name || '';
    let h = 0;
    for (let i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0;
    return PALETTE[h % PALETTE.length];
  }
  get dot() { return Math.max(8, Math.round(this.size * (this.size > 80 ? 0.14 : 0.28))); }
}
