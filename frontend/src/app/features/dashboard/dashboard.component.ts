import { Component, ElementRef, OnDestroy, OnInit, ViewChild, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { Dashboard } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { IS_RTL, num, t, tn } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';

interface Bar { x: number; y: number; w: number; h: number; day: string; count: number; slotX: number; slotW: number; path: string; }

/**
 * Tableau de bord de l'artisan : visites du profil (histogramme par jour), contacts, réactivité,
 * devis, chiffre d'affaires, avis, abonnés, agenda. Une seule période (7 / 30 / 90 jours) pour tout.
 */
@Component({
  selector: 'app-dashboard',
  imports: [DatePipe, RouterLink, IconComponent, I18N],
  template: `
  <div class="db">
    <header class="db-head">
      <h1 class="m-hide"><span class="db-ic"><app-icon name="chart" [size]="22" /></span> {{ 'Tableau de bord' | t }}</h1>
      <!-- Filtre unique : il s'applique à tout ce qui suit -->
      <div class="db-period" role="radiogroup" [attr.aria-label]="'Période' | t">
        @for (p of periods; track p) {
          <button role="radio" class="chip" [class.active]="days === p" [attr.aria-checked]="days === p" (click)="load(p)">{{ p | tn: '{n} jour' : '{n} jours' }}</button>
        }
      </div>
    </header>

    @if (error) { <div class="card empty-state"><p>{{ error }}</p></div> }

    @if (d; as d) {
      <div class="db-body" [class.refetch]="loading">
        <!-- Indicateurs -->
        <section class="db-tiles" [attr.aria-label]="'Indicateurs' | t">
          <div class="card tile">
            <span class="t-label">{{ 'Visites du profil' | t }}</span>
            <span class="t-value">{{ fmt(d.views) }}</span>
            <span class="t-delta" [class.up]="d.views > d.viewsPrev" [class.down]="d.views < d.viewsPrev">
              <app-icon [name]="d.views >= d.viewsPrev ? 'trending' : 'chevronDown'" [size]="14" /> {{ '{delta} vs {n} j précédents' | t: { delta: delta(d.views, d.viewsPrev), n: d.days } }}
            </span>
          </div>
          <div class="card tile">
            <span class="t-label">{{ 'Nouveaux contacts' | t }}</span>
            <span class="t-value">{{ fmt(d.contacts) }}</span>
            <span class="t-delta" [class.up]="d.contacts > d.contactsPrev" [class.down]="d.contacts < d.contactsPrev">
              <app-icon [name]="d.contacts >= d.contactsPrev ? 'trending' : 'chevronDown'" [size]="14" /> {{ '{delta} vs {n} j précédents' | t: { delta: delta(d.contacts, d.contactsPrev), n: d.days } }}
            </span>
          </div>
          <div class="card tile">
            <span class="t-label">{{ 'Taux de réponse' | t }}</span>
            <span class="t-value">{{ d.responseRate }} %</span>
            <span class="t-sub">{{ d.medianResponseMinutes != null ? ('Délai médian : {duration}' | t: { duration: duration(d.medianResponseMinutes) }) : ('Pas encore assez de messages' | t) }}</span>
          </div>
          <div class="card tile">
            <span class="t-label">{{ 'Devis acceptés' | t }}</span>
            <span class="t-value">{{ d.quotesAccepted }} <small>/ {{ d.quotesSent }}</small></span>
            <span class="t-sub">{{ d.quotesSent ? ('{rate} % d’acceptation · {n} en attente' | t: { rate: rate(d.quotesAccepted, d.quotesSent), n: d.quotesPending }) : ('{n} en attente' | t: { n: d.quotesPending }) }}</span>
          </div>
          <div class="card tile">
            <span class="t-label">{{ 'Chiffre d’affaires accepté' | t }}</span>
            <span class="t-value">{{ money(d.revenue) }}</span>
            <span class="t-sub">{{ d.quotesCompleted | tn: '{n} chantier terminé' : '{n} chantiers terminés' }}</span>
          </div>
          <div class="card tile">
            <span class="t-label">{{ 'Note moyenne' | t }}</span>
            <span class="t-value">{{ d.reviewsCount ? fmt(d.averageRating) : '–' }} <small class="stars">★</small></span>
            <span class="t-sub">{{ d.reviewsCount | tn: '{n} avis' : '{n} avis' }}</span>
          </div>
          <div class="card tile">
            <span class="t-label">{{ 'Abonnés' | t }}</span>
            <span class="t-value">{{ fmt(d.followers) }}</span>
            <span class="t-sub">{{ '+{n} sur la période' | t: { n: d.newFollowers } }}</span>
          </div>
          <div class="card tile">
            <span class="t-label">{{ 'Rendez-vous à venir' | t }}</span>
            <span class="t-value">{{ d.upcomingAppointments }}</span>
            <span class="t-sub">{{ '{n} à confirmer' | t: { n: d.pendingAppointments } }}</span>
          </div>
        </section>

        <!-- Visites par jour -->
        <section class="card db-chart">
          <div class="c-head">
            <div>
              <h2>{{ 'Visites du profil par jour' | t }}</h2>
              <p class="muted small">{{ 'Une visite par personne et par jour · {views} sur {period}' | t: { views: fmt(d.views), period: (d.days | tn: '{n} jour' : '{n} jours') } }}</p>
            </div>
            <button class="btn btn-ghost btn-sm" (click)="showTable = !showTable" [attr.aria-pressed]="showTable">
              <app-icon [name]="showTable ? 'chart' : 'list'" [size]="16" /> {{ (showTable ? 'Graphique' : 'Tableau') | t }}
            </button>
          </div>

          @if (!showTable) {
            <!-- Axe du temps de gauche à droite, y compris en arabe (convention des graphiques) -->
            <div class="c-plot" #plot (pointerleave)="hover.set(null)">
              <svg [attr.width]="width()" [attr.height]="H" role="img" [attr.aria-label]="'Histogramme des visites par jour, maximum {n} visites' | t: { n: maxCount }">
                <!-- Grille horizontale et graduations -->
                @for (t of ticks; track t) {
                  <line [attr.x1]="padL" [attr.x2]="width() - padR" [attr.y1]="yOf(t)" [attr.y2]="yOf(t)" class="c-grid" />
                  <text [attr.x]="padL - 8" [attr.y]="yOf(t) + 4" class="c-tick" text-anchor="end">{{ t }}</text>
                }
                <line [attr.x1]="padL" [attr.x2]="width() - padR" [attr.y1]="yOf(0)" [attr.y2]="yOf(0)" class="c-base" />
                <!-- Barres -->
                @for (b of bars; track b.day; let i = $index) {
                  @if (b.count > 0) { <path [attr.d]="b.path" class="c-bar" [class.hot]="hover()?.day === b.day" /> }
                }
                <!-- Étiquette directe : le maximum seulement -->
                @if (maxBar; as m) {
                  <text [attr.x]="m.x + m.w / 2" [attr.y]="m.y - 6" class="c-label" text-anchor="middle">{{ m.count }}</text>
                }
                <!-- Dates -->
                @for (b of xLabels; track b.day) {
                  <text [attr.x]="b.x + b.w / 2" [attr.y]="H - 8" class="c-tick c-date" text-anchor="middle">{{ b.day | date:'d MMM' }}</text>
                }
                <!-- Zones de survol (plus larges que les barres), accessibles au clavier -->
                @for (b of bars; track b.day) {
                  <rect [attr.x]="b.slotX" [attr.y]="padT" [attr.width]="b.slotW" [attr.height]="H - padT - padB" class="c-hit"
                        tabindex="0" [attr.aria-label]="'{label} : {value}' | t: { label: (b.day | date:'EEEE d MMMM'), value: (b.count | tn: '{n} visite' : '{n} visites') }"
                        (pointerenter)="hover.set(b)" (focus)="hover.set(b)" (blur)="hover.set(null)" />
                }
              </svg>
              @if (hover(); as h) {
                <div class="c-tip" [style.left.px]="tipLeft(h)" [style.top.px]="Math.max(h.y - 58, 0)">
                  <strong>{{ h.count | tn: '{n} visite' : '{n} visites' }}</strong>
                  <span>{{ h.day | date:'EEE d MMM y' }}</span>
                </div>
              }
            </div>
          } @else {
            <div class="c-table-wrap">
              <table class="c-table">
                <thead><tr><th scope="col">{{ 'Jour' | t }}</th><th scope="col" class="num">{{ 'Visites' | t }}</th></tr></thead>
                <tbody>
                  @for (v of d.viewsByDay.slice().reverse(); track v.day) {
                    <tr><td>{{ v.day | date:'EEEE d MMMM y' }}</td><td class="num">{{ v.count }}</td></tr>
                  }
                </tbody>
              </table>
            </div>
          }
        </section>

        <!-- Badges et actions -->
        <section class="db-cols">
          <div class="card db-badges">
            <h2>{{ 'Vos badges' | t }}</h2>
            <div class="b-row" [class.on]="d.isVerified">
              <app-icon [name]="d.isVerified ? 'checkCircle' : 'shield'" [size]="22" />
              <span><strong>{{ 'Profil vérifié' | t }}</strong><small>{{ (d.isVerified ? 'Identité et activité contrôlées par YedPro.' : 'Déposez votre CIN et votre patente.') | t }}</small></span>
              @if (!d.isVerified) { <a class="btn btn-secondary btn-sm" routerLink="/verification">{{ 'Faire vérifier' | t }}</a> }
            </div>
            <div class="b-row" [class.on]="d.phoneVerified">
              <app-icon [name]="d.phoneVerified ? 'checkCircle' : 'phoneCheck'" [size]="22" />
              <span><strong>{{ 'Téléphone confirmé' | t }}</strong><small>{{ (d.phoneVerified ? 'Votre numéro est confirmé par SMS.' : 'Confirmez votre numéro en 1 minute.') | t }}</small></span>
              @if (!d.phoneVerified) { <a class="btn btn-secondary btn-sm" routerLink="/verification">{{ 'Confirmer' | t }}</a> }
            </div>
            <div class="b-row" [class.on]="d.fastResponder">
              <app-icon [name]="d.fastResponder ? 'checkCircle' : 'timer'" [size]="22" />
              <!-- responseLabel : libellé envoyé par le serveur, traduit par le dictionnaire api.ts -->
              <span><strong>{{ 'Très réactif' | t }}</strong><small>{{ !d.fastResponder ? ('Répondez en moins d’une heure à 80 % des messages (sur 90 jours).' | t) : d.responseLabel != null ? (d.responseLabel | t) : ('Vous répondez vite.' | t) }}</small></span>
            </div>
          </div>
          <div class="card db-todo">
            <h2>{{ 'À faire' | t }}</h2>
            <a class="todo" routerLink="/demandes">
              <span class="todo-n">{{ d.openJobRequests }}</span>
              <span>{{ d.openJobRequests | tn: 'demande de travaux ouverte dans vos métiers' : 'demandes de travaux ouvertes dans vos métiers' }}</span>
              <app-icon name="chevronRight" class="rtl-flip" [size]="18" />
            </a>
            <a class="todo" routerLink="/agenda">
              <span class="todo-n">{{ d.pendingAppointments }}</span>
              <span>{{ d.pendingAppointments | tn: 'rendez-vous à confirmer' : 'rendez-vous à confirmer' }}</span>
              <app-icon name="chevronRight" class="rtl-flip" [size]="18" />
            </a>
            <a class="todo" routerLink="/messages">
              <span class="todo-n">{{ d.quotesPending }}</span>
              <span>{{ d.quotesPending | tn: 'devis en attente de réponse du client' : 'devis en attente de réponse du client' }}</span>
              <app-icon name="chevronRight" class="rtl-flip" [size]="18" />
            </a>
          </div>
        </section>
      </div>
    } @else if (loading) {
      <p class="muted db-center">{{ 'Chargement…' | t }}</p>
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .db { max-width: 1000px; margin: 20px auto 40px; padding: 0 12px; }
    .db-head { display: flex; align-items: center; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-bottom: 16px; }
    .db-head h1 { display: flex; align-items: center; gap: 10px; font-size: 24px; margin: 0; }
    .db-ic { width: 40px; height: 40px; border-radius: 50%; background: #5B34E0; color: #fff; display: inline-flex; align-items: center; justify-content: center; }
    .db-period { display: flex; gap: 8px; }
    .db-body { transition: opacity .15s; }
    .db-body.refetch { opacity: .55; }
    .db-tiles { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 12px; }
    .tile { display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; }
    .t-label { font-size: 14px; color: #666666; }
    .t-value { font-size: 26px; font-weight: 600; color: #191919; line-height: 1.15; }
    .t-value small { font-size: 15px; color: #666666; font-weight: 400; }
    .t-delta, .t-sub { font-size: 13px; color: #666666; display: inline-flex; align-items: center; gap: 4px; }
    .t-delta.up { color: #006c10; }
    .t-delta.down { color: #C4122F; }
    .db-chart { margin-top: 16px; padding: 16px; }
    .c-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 12px; }
    .c-head h2 { font-size: 17px; margin: 0; }
    .c-head p { margin: 2px 0 0; }
    .c-plot { position: relative; margin-top: 8px; }
    .c-plot svg { display: block; overflow: visible; direction: ltr; }
    :host-context([dir=rtl]) .c-date { direction: rtl; }
    .c-grid { stroke: #e7e7e7; stroke-width: 1; shape-rendering: crispEdges; }
    .c-base { stroke: #c2c2c2; stroke-width: 1; shape-rendering: crispEdges; }
    .c-tick { fill: #666666; font-size: 12px; font-variant-numeric: tabular-nums; }
    .c-label { fill: #191919; font-size: 12px; font-weight: 600; }
    .c-bar { fill: #1877F2; transition: fill .1s; }
    .c-bar.hot { fill: #5A9BF5; }
    .c-hit { fill: transparent; cursor: default; outline: none; }
    .c-hit:focus-visible { stroke: #191919; stroke-width: 1.5; }
    .c-tip { position: absolute; transform: translateX(-50%); pointer-events: none; background: #fff; border-radius: 8px; box-shadow: var(--shadow-pop);
      padding: 6px 10px; display: flex; flex-direction: column; white-space: nowrap; font-size: 13px; color: #666666; }
    .c-tip strong { color: #191919; font-size: 15px; }
    .c-table-wrap { max-height: 320px; overflow-y: auto; margin-top: 8px; }
    .c-table { width: 100%; border-collapse: collapse; font-size: 14px; }
    .c-table th, .c-table td { padding: 6px 8px; border-bottom: 1px solid #e7e7e7; text-align: start; }
    .c-table th { color: #666666; font-weight: 600; position: sticky; top: 0; background: #fff; }
    .c-table .num { text-align: end; font-variant-numeric: tabular-nums; }
    .c-table td:first-child::first-letter { text-transform: uppercase; }
    .db-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin-top: 16px; }
    .db-cols h2 { font-size: 17px; margin: 0 0 8px; }
    .b-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line-soft); color: var(--muted); }
    .b-row:first-of-type { border-top: none; }
    .b-row.on { color: #1E7B34; }
    .b-row span { flex: 1; display: flex; flex-direction: column; color: var(--ink); }
    .b-row small { color: var(--muted); font-size: 13px; }
    .todo { display: flex; align-items: center; gap: 12px; padding: 10px 8px; border-radius: 8px; color: var(--ink); text-decoration: none !important; }
    .todo:hover { background: var(--hover); }
    .todo span:nth-child(2) { flex: 1; }
    .todo-n { min-width: 36px; height: 36px; border-radius: 18px; background: var(--blue-soft); color: var(--blue-text); font-weight: 700; display: inline-flex; align-items: center; justify-content: center; padding: 0 8px; }
    .db-center { text-align: center; }
    @media (max-width: 860px) { .db-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); } .db-cols { grid-template-columns: 1fr; } }
    @media (max-width: 768px) {
      .db { margin: 0; padding: 12px; }
      .db-tiles { gap: 8px; }
      .tile { padding: 12px; }
      .t-value { font-size: 23px; }
    }
  `]
})
export class DashboardComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  readonly periods = [7, 30, 90];
  readonly Math = Math;
  readonly H = 240;
  readonly padL = 36; readonly padR = 8; readonly padT = 20; readonly padB = 28;

  d: Dashboard | null = null;
  days = 30;
  loading = true;
  error = '';
  showTable = false;
  width = signal(600);
  hover = signal<Bar | null>(null);

  bars: Bar[] = [];
  ticks: number[] = [];
  xLabels: Bar[] = [];
  maxBar: Bar | null = null;
  maxCount = 0;
  private yMax = 1;
  private ro?: ResizeObserver;

  @ViewChild('plot') set plot(ref: ElementRef<HTMLElement> | undefined) {
    this.ro?.disconnect();
    if (!ref) return;
    this.ro = new ResizeObserver(([e]) => {
      const w = Math.max(280, Math.floor(e.contentRect.width));
      if (w !== this.width()) { this.width.set(w); this.layout(); }
    });
    this.ro.observe(ref.nativeElement);
  }

  ngOnInit() { this.load(30); }
  ngOnDestroy() { this.ro?.disconnect(); }

  load(days: number) {
    this.days = days;
    this.loading = true;
    this.error = '';
    this.api.dashboard(days).subscribe({
      next: d => { this.d = d; this.loading = false; this.hover.set(null); this.layout(); },
      error: e => { this.loading = false; this.error = apiError(e, t('Statistiques indisponibles pour le moment.')); }
    });
  }

  fmt(n: number) { return num(n); }
  /** Montant en dinars (« 1 250 DT » / « 1.250 د.ت »), comme dt() des devis. */
  money(n: number) {
    const s = num(Math.round(n * 100) / 100, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return s.replace(/[\u202f\u00a0]/g, ' ') + ' ' + t('DT');
  }
  rate(a: number, b: number) { return b ? Math.round(100 * a / b) : 0; }
  delta(cur: number, prev: number) {
    let s: string;
    if (prev === 0) s = cur === 0 ? '0' : '+' + cur;
    else {
      const p = Math.round(100 * (cur - prev) / prev);
      s = (p > 0 ? '+' : '') + p + ' %';
    }
    // En arabe, « +12 % » garde son ordre de lecture (isolé de gauche à droite).
    return IS_RTL ? '\u2066' + s + '\u2069' : s;
  }
  duration(min: number) {
    if (min < 1) return t('moins d’une minute');
    if (min < 60) return tn(Math.round(min), '{n} min', '{n} min');
    if (min < 1440) return tn(Math.round(min / 60), '{n} h', '{n} h');
    return tn(Math.round(min / 1440), '{n} j', '{n} j');
  }

  yOf(v: number) { return this.padT + (this.H - this.padT - this.padB) * (1 - v / this.yMax); }

  tipLeft(b: Bar) { return Math.min(Math.max(b.x + b.w / 2, 70), this.width() - 70); }

  /** Graduations « rondes » (1, 2, 5 × 10ⁿ), 4 intervalles environ. */
  private niceTicks(max: number) {
    if (max <= 4) return { top: Math.max(max, 1), step: 1 };
    const raw = max / 4, pow = Math.pow(10, Math.floor(Math.log10(raw)));
    const step = [1, 2, 5, 10].map(m => m * pow).find(s => s >= raw)!;
    return { top: Math.ceil(max / step) * step, step };
  }

  private layout() {
    const d = this.d;
    if (!d) return;
    const series = d.viewsByDay;
    this.maxCount = Math.max(0, ...series.map(s => s.count));
    const { top, step } = this.niceTicks(this.maxCount);
    this.yMax = top;
    this.ticks = [];
    for (let v = 0; v <= top; v += step) this.ticks.push(v);

    const plotW = this.width() - this.padL - this.padR;
    const slot = plotW / series.length;
    const w = Math.max(2, Math.min(24, slot - 2));      // ≤ 24 px, au moins 2 px d'écart
    const base = this.yOf(0);
    this.bars = series.map((s, i) => {
      const x = this.padL + i * slot + (slot - w) / 2;
      const y = this.yOf(s.count);
      const h = base - y;
      const r = Math.min(4, w / 2, h);
      // Extrémité arrondie (4 px), base carrée.
      const path = `M${x},${base}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${base}Z`;
      return { x, y, w, h, day: s.day, count: s.count, slotX: this.padL + i * slot, slotW: slot, path };
    });
    this.maxBar = this.maxCount > 0 ? this.bars.reduce((a, b) => (b.count > a.count ? b : a)) : null;
    const every = Math.ceil(series.length / Math.max(2, Math.floor(plotW / 70)));
    this.xLabels = this.bars.filter((_, i) => (series.length - 1 - i) % every === 0);
  }
}
