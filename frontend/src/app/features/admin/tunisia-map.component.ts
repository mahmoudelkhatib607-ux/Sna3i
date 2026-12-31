import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, EventEmitter, Input, NgZone, OnChanges, OnDestroy, Output, ViewChild, inject, signal } from '@angular/core';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

type Point = [number, number];
interface Shape { name: string; rings: Point[][]; center: Point; }
interface Drawn { shape: Shape; path: Path2D; at: Point; }

/** Couleur et texte d'un gouvernorat, choisis par la page. */
export interface MapValue { color: string; label: string; }

const GRAND_TUNIS = ['Tunis', 'Ariana', 'Ben Arous', 'Manouba'];
/** Trop serrés pour un nom sur la carte (Grand Tunis : lisible dans l'agrandissement). */
const NO_LABEL = [...GRAND_TUNIS, 'Monastir'];
const NO_LABEL_PHONE = [...NO_LABEL, 'Jendouba', 'Béja', 'Le Kef', 'Siliana', 'Zaghouan', 'Mahdia', 'Sidi Bouzid'];
const FONT = 'system-ui, "Segoe UI", sans-serif';
/** À la latitude de la Tunisie, un degré de longitude est plus court qu'un degré de latitude. */
const LNG_SCALE = Math.cos(34 * Math.PI / 180);

let shapesLoaded: Promise<Shape[]> | undefined;
function loadShapes(): Promise<Shape[]> {
  return shapesLoaded ??= fetch('/assets/tunisia-map.json')
    .then(r => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
    .then((d: { shapes: Omit<Shape, 'center'>[] }) => d.shapes.map(s => ({ ...s, center: centroid(s.rings[0]) })))
    .catch(e => { shapesLoaded = undefined; throw e; });
}

function centroid(ring: Point[]): Point {
  let area = 0, x = 0, y = 0;
  ring.forEach(([ax, ay], i) => {
    const [bx, by] = ring[(i + 1) % ring.length], cross = ax * by - bx * ay;
    area += cross; x += (ax + bx) * cross; y += (ay + by) * cross;
  });
  return [x / (3 * area), y / (3 * area)];
}

function isDark(hex: string): boolean {
  const v = parseInt(hex.slice(1), 16);
  return ((v >> 16) * 299 + (v >> 8 & 255) * 587 + (v & 255) * 114) / 1000 < 140;
}

/**
 * Carte des 24 gouvernorats dessinée dans un canvas, avec un agrandissement du Grand Tunis.
 * Survol : nom et valeur ; clic : choix d'un gouvernorat. Le classement à côté donne les mêmes chiffres au clavier.
 */
@Component({
  selector: 'app-tunisia-map',
  standalone: true,
  imports: [I18N],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <canvas #canvas role="img" [attr.aria-label]="'Carte de la Tunisie par gouvernorat' | t"></canvas>
    @if (failed()) { <p class="tm-fail">{{ 'La carte n’a pas pu être chargée.' | t }} <button class="btn btn-ghost btn-sm" (click)="load()">{{ 'Réessayer' | t }}</button></p> }
    <small class="muted">{{ 'Contours :' | t }} © OpenStreetMap</small>
    @if (tip(); as h) { <div class="tm-tip" [style.left.px]="h.x" [style.top.px]="h.y"><strong>{{ h.name | t }}</strong>{{ h.label }}</div> }
  `,
  styles: [`
    :host { display: block; position: relative; min-width: 0; }
    canvas { display: block; width: 100%; touch-action: manipulation; }
    .tm-fail { padding: 24px; text-align: center; }
    .tm-tip { position: absolute; z-index: 3; pointer-events: none; background: #1c1e21; color: #fff; border-radius: 8px; padding: 8px 11px; font-size: 13px; width: max-content; max-width: 220px; }
    .tm-tip strong { display: block; font-size: 14px; }
  `]
})
export class TunisiaMapComponent implements AfterViewInit, OnChanges, OnDestroy {
  @Input({ required: true }) values: Record<string, MapValue> = {};
  @Input() selected = '';
  @Output() selectedChange = new EventEmitter<string>();
  @ViewChild('canvas', { static: true }) private canvas!: ElementRef<HTMLCanvasElement>;

  readonly failed = signal(false);
  readonly tip = signal<{ x: number; y: number; name: string; label: string } | null>(null);
  private zone = inject(NgZone);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private shapes: Shape[] = [];
  private drawn: Drawn[] = [];
  private hovered: string | null = null;
  private resize?: ResizeObserver;

  ngAfterViewInit() {
    const cv = this.canvas.nativeElement;
    this.zone.runOutsideAngular(() => {
      let width = 0;
      this.resize = new ResizeObserver(() => { const w = this.host.nativeElement.clientWidth; if (w !== width) { width = w; this.draw(); } });
      this.resize.observe(this.host.nativeElement);
      cv.addEventListener('pointermove', e => { if (e.pointerType !== 'touch') this.hover(e); });
      cv.addEventListener('pointerleave', () => this.leave());
      cv.addEventListener('click', e => {
        const name = this.at(e);
        if (name) this.zone.run(() => this.selectedChange.emit(name));
      });
    });
    this.load();
  }
  ngOnChanges() { this.draw(); }
  ngOnDestroy() { this.resize?.disconnect(); }

  load() {
    this.failed.set(false);
    loadShapes().then(s => { this.shapes = s; this.draw(); }, () => this.failed.set(true));
  }

  private hover(e: PointerEvent) {
    const name = this.at(e);
    this.canvas.nativeElement.style.cursor = name ? 'pointer' : '';
    if (name !== this.hovered) { this.hovered = name; this.draw(); }
    if (!name) { this.tip.set(null); return; }
    const box = this.host.nativeElement.getBoundingClientRect();
    this.tip.set({ x: Math.max(0, Math.min(e.clientX - box.left + 14, box.width - 200)), y: e.clientY - box.top + 16, name, label: this.values[name]?.label ?? '' });
  }
  private leave() {
    this.tip.set(null);
    if (this.hovered) { this.hovered = null; this.draw(); }
  }

  private at(e: MouseEvent): string | null {
    const cv = this.canvas.nativeElement, c = cv.getContext('2d')!, box = cv.getBoundingClientRect(), r = window.devicePixelRatio || 1;
    const x = (e.clientX - box.left) * r, y = (e.clientY - box.top) * r;
    return this.drawn.find(d => c.isPointInPath(d.path, x, y))?.shape.name ?? null;
  }

  private draw() {
    const width = this.host.nativeElement.clientWidth;
    if (!this.shapes.length || width < 80) return;
    const cv = this.canvas.nativeElement, height = Math.round(width * 1.12), r = window.devicePixelRatio || 1;
    cv.style.height = height + 'px';
    cv.width = width * r;
    cv.height = height * r;
    const c = cv.getContext('2d')!;
    c.scale(r, r);
    c.lineJoin = 'round';
    c.direction = 'ltr';

    const phone = width < 420;
    const main = this.paint(c, this.shapes, 0, 6, width * .72, height - 12, phone ? NO_LABEL_PHONE : NO_LABEL, phone);

    // Agrandissement du Grand Tunis, dans la mer
    const zoom = this.shapes.filter(s => GRAND_TUNIS.includes(s.name));
    const size = width * .3, x = width - size - 4, y = height * .03;
    c.beginPath();
    c.roundRect(x - 6, y, size + 8, size * 1.08 + 26, 10);
    c.fillStyle = '#fff';
    c.fill();
    c.strokeStyle = '#CED0D4';
    c.lineWidth = 1;
    c.stroke();
    c.fillStyle = '#65676B';
    c.font = `600 ${phone ? 11 : 12}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.fillText(t('Grand Tunis'), x + size / 2, y + 15, size);
    const [px, py] = main.project([10.35, 36.85]);
    c.beginPath();
    c.moveTo(px + 3, py);
    c.lineTo(x - 6, py);
    c.strokeStyle = '#8A8D91';
    c.stroke();
    const inset = this.paint(c, zoom, x, y + 26, size - 4, size * 1.02 - 4, [], phone);
    this.drawn = [...inset.drawn, ...main.drawn]; // l'agrandissement d'abord : il est au-dessus
  }

  /** Dessine des gouvernorats dans un cadre, à l'échelle et centrés. */
  private paint(c: CanvasRenderingContext2D, shapes: Shape[], left: number, top: number, width: number, height: number, noLabel: string[], phone: boolean) {
    const points = shapes.flatMap(s => s.rings.flat()), xs = points.map(p => p[0]), ys = points.map(p => p[1]);
    const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
    const scale = Math.min(width / ((x1 - x0) * LNG_SCALE), height / (y1 - y0));
    const ox = left + (width - (x1 - x0) * LNG_SCALE * scale) / 2, oy = top + (height - (y1 - y0) * scale) / 2;
    const project = ([x, y]: Point): Point => [ox + (x - x0) * LNG_SCALE * scale, oy + (y1 - y) * scale];
    const drawn: Drawn[] = shapes.map(shape => {
      const path = new Path2D();
      for (const ring of shape.rings) {
        ring.forEach((p, i) => { const [x, y] = project(p); if (i) path.lineTo(x, y); else path.moveTo(x, y); });
        path.closePath();
      }
      return { shape, path, at: project(shape.center) };
    });
    const colorOf = (d: Drawn) => this.values[d.shape.name]?.color ?? '#E4E6EB';
    for (const d of drawn) {
      c.fillStyle = colorOf(d);
      c.fill(d.path);
      c.strokeStyle = '#fff';
      c.lineWidth = 1.5;
      c.stroke(d.path);
    }
    for (const d of drawn) {
      const chosen = d.shape.name === this.selected;
      if (!chosen && d.shape.name !== this.hovered) continue;
      c.strokeStyle = '#050505';
      c.lineWidth = chosen && !(shapes.length > 4 && GRAND_TUNIS.includes(d.shape.name)) ? 2.5 : 1.2; // tout petit sur la carte du pays
      c.stroke(d.path);
    }
    c.font = `600 ${phone ? 10.5 : 12}px ${FONT}`;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.lineWidth = 3;
    for (const d of drawn) {
      if (noLabel.includes(d.shape.name)) continue;
      const color = colorOf(d), text = t(d.shape.name);
      c.strokeStyle = color; // halo de la couleur du fond : lisible par-dessus une frontière
      c.strokeText(text, ...d.at);
      c.fillStyle = isDark(color) ? '#fff' : '#1c1e21';
      c.fillText(text, ...d.at);
    }
    return { drawn, project };
  }
}
