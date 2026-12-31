import { formatDate } from '@angular/common';
import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, Input, NgZone, OnChanges, OnDestroy, ViewChild, inject, signal } from '@angular/core';
import { LANG_INFO, num, t } from '../../core/i18n/i18n';

const HEIGHT = 270, LEFT = 40, RIGHT = 48, TOP = 20, BOTTOM = 28;
const BLUE = '#257de0', FONT = 'system-ui, "Segoe UI", sans-serif';

/** Courbe d'une série, une valeur par semaine ; repère et valeur au survol (ou au toucher). */
@Component({
  selector: 'app-trend-chart',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas role="img" [attr.aria-label]="summary"></canvas>
    @if (tip(); as h) { <div class="tc-tip" [style.left.px]="h.x"><strong>{{ h.value }}</strong>{{ h.when }}</div> }
  `,
  styles: [`
    :host { display: block; position: relative; min-width: 0; }
    canvas { display: block; width: 100%; height: 270px; touch-action: pan-y; }
    .tc-tip { position: absolute; top: 0; pointer-events: none; background: #1c1e21; color: #fff; border-radius: 8px; padding: 6px 10px; font-size: 13px; width: 150px; }
    .tc-tip strong { display: block; font-size: 15px; }
  `]
})
export class TrendChartComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) values: number[] = [];
  /** Premier jour de chaque semaine. */
  @Input({ required: true }) weeks: string[] = [];
  @Input() label = '';
  @ViewChild('canvas', { static: true }) private canvas!: ElementRef<HTMLCanvasElement>;

  readonly tip = signal<{ x: number; value: string; when: string } | null>(null);
  private zone = inject(NgZone);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private hovered: number | null = null;
  private resize?: ResizeObserver;

  get summary() { return `${this.label} : ${this.values.map((v, i) => `${this.day(i)} ${v}`).join(', ')}`; }

  ngAfterViewInit() {
    const cv = this.canvas.nativeElement;
    this.zone.runOutsideAngular(() => {
      this.resize = new ResizeObserver(() => this.draw());
      this.resize.observe(this.host.nativeElement);
      const move = (e: PointerEvent) => {
        const width = cv.clientWidth, step = (width - LEFT - RIGHT) / Math.max(1, this.values.length - 1);
        const i = Math.max(0, Math.min(this.values.length - 1, Math.round((e.clientX - cv.getBoundingClientRect().left - LEFT) / step)));
        this.hovered = i;
        this.draw();
        const x = LEFT + i * step;
        this.tip.set({ x: x + 160 > width ? x - 162 : x + 12, value: `${num(this.values[i])}`, when: t('Semaine du {date}', { date: this.day(i) }) });
      };
      cv.addEventListener('pointermove', move);
      cv.addEventListener('pointerdown', move);
      cv.addEventListener('pointerleave', () => { this.hovered = null; this.tip.set(null); this.draw(); });
    });
  }
  ngOnChanges() { this.draw(); }
  ngOnDestroy() { this.resize?.disconnect(); }

  private day(i: number) { return this.weeks[i] ? formatDate(this.weeks[i], 'd MMM', LANG_INFO.locale, '+0100') : ''; }

  private draw() {
    const width = this.host.nativeElement.clientWidth, v = this.values;
    if (width < 80 || !v.length) return;
    const cv = this.canvas.nativeElement, r = window.devicePixelRatio || 1, c = cv.getContext('2d')!;
    cv.width = width * r;
    cv.height = HEIGHT * r;
    c.scale(r, r);
    c.direction = 'ltr';
    const last = v.length - 1, max = niceMax(Math.max(...v));
    const x = (i: number) => LEFT + (width - LEFT - RIGHT) * i / Math.max(1, last), y = (n: number) => HEIGHT - BOTTOM - (HEIGHT - BOTTOM - TOP) * n / max;

    c.font = `12px ${FONT}`;
    c.textBaseline = 'middle';
    c.lineWidth = 1;
    for (let k = 0; k <= 4; k++) {
      const n = max * k / 4;
      c.strokeStyle = '#E4E6EB';
      c.beginPath(); c.moveTo(LEFT, y(n)); c.lineTo(width - RIGHT + 8, y(n)); c.stroke();
      c.fillStyle = '#65676B';
      c.textAlign = 'end';
      c.fillText(num(n), LEFT - 8, y(n));
    }
    c.textAlign = 'center';
    for (let i = 0; i <= last; i += 3) c.fillText(this.day(i), x(i), HEIGHT - 10);

    c.beginPath();
    v.forEach((n, i) => i ? c.lineTo(x(i), y(n)) : c.moveTo(x(i), y(n)));
    c.strokeStyle = BLUE;
    c.lineWidth = 2;
    c.lineJoin = 'round';
    c.stroke();
    c.lineTo(x(last), y(0));
    c.lineTo(x(0), y(0));
    c.fillStyle = 'rgba(37, 125, 224, .1)';
    c.fill();

    if (this.hovered !== null) {
      c.strokeStyle = '#8A8D91';
      c.lineWidth = 1;
      c.beginPath(); c.moveTo(x(this.hovered), TOP); c.lineTo(x(this.hovered), y(0)); c.stroke();
    }
    for (const i of new Set([last, this.hovered ?? last])) {
      c.beginPath();
      c.arc(x(i), y(v[i]), 5, 0, 2 * Math.PI);
      c.fillStyle = BLUE;
      c.fill();
      c.strokeStyle = '#fff';
      c.lineWidth = 2;
      c.stroke();
    }
    c.textAlign = 'start';
    c.fillStyle = '#050505';
    c.font = `700 14px ${FONT}`;
    c.fillText(num(v[last]), x(last) + 10, y(v[last]));
  }
}

/** Haut de l'axe : quatre graduations entières. */
function niceMax(max: number): number {
  const step = max / 4, power = 10 ** Math.floor(Math.log10(Math.max(1, step)));
  const nice = [1, 2, 3, 5, 10].map(m => m * power).find(s => s >= step)!;
  return Math.max(4, nice * 4);
}
