import { DatePipe } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AdminDashboard, AdminGovernorate, AdminKpi } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { num, t } from '../../core/i18n/i18n';
import { ExportButtonComponent } from './export-button.component';
import { AdminBadgesService } from './admin-badges.service';
import { MapValue, TunisiaMapComponent } from './tunisia-map.component';
import { TrendChartComponent } from './trend-chart.component';

type Metric = 'artisans' | 'clients' | 'listings' | 'jobRequests' | 'acceptedQuotes' | 'shortage';
type Series = 'signUps' | 'jobRequests' | 'listings' | 'quotes';

/** Une seule teinte, du clair au foncé ; gris : aucun. */
const RAMP = ['#cce3fd', '#9dc8f7', '#6aabf1', '#338ced', '#1b64be', '#0e3d7e'];
const NONE = '#E4E6EB';
/** Demandes par artisan, comparées à la moyenne du pays : bleu, il y a assez d'artisans ; orange, il en manque. */
const SHORTAGE = [{ upTo: .7, color: '#519ced' }, { upTo: .9, color: '#b6d5f8' }, { upTo: 1.1, color: '#dcdde1' }, { upTo: 1.5, color: '#f4a77c' }, { upTo: Infinity, color: '#e76624' }];

@Component({
  selector: 'app-admin-dashboard',
  imports: [DatePipe, RouterLink, IconComponent, TunisiaMapComponent, TrendChartComponent, ExportButtonComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head">
    <div><h1 class="m-hide">{{ 'Tableau de bord' | t }}</h1><p>{{ 'Grand chiffre : le total aujourd’hui. En dessous : les nouveaux sur la période choisie.' | t }}</p></div>
    <div class="a-seg a-end" role="group" [attr.aria-label]="'Période' | t">
      @for (p of periods; track p.days) { <button [class.on]="days === p.days" [attr.aria-pressed]="days === p.days" (click)="load(p.days)">{{ p.label }}</button> }
    </div>
  </header>

  @if (failed) { <div class="card empty-state"><p>{{ 'Le tableau de bord n’a pas pu être chargé.' | t }}</p><button class="btn btn-secondary" (click)="load(days)">{{ 'Réessayer' | t }}</button></div> }
  @if (d; as d) {
    <div class="kpis" [class.wait]="loading">
      @for (k of kpis; track k.label) {
        <div class="card kpi">
          <span class="muted small">{{ k.label }}</span>
          <strong>{{ n(k.value.total) }}</strong>
          <span class="small kpi-more">
            <span>{{ '+{n} en {period}' | t: { n: n(k.value.added), period } }}</span>
            @let tr = trend(k.value);
            <span [class.up]="tr.pct > 0" [class.down]="tr.pct < 0" [class.muted]="!tr.pct">{{ tr.text }}</span>
          </span>
        </div>
      }
    </div>

    <div class="todo">
      <a class="card" routerLink="/admin/signalements" [class.quiet]="!d.openReports">
        <span class="todo-ic"><app-icon name="flag" [size]="20" /></span>
        <span><strong>{{ d.openReports | tn: '{n} signalement' : '{n} signalements' }}</strong>
          <small class="muted">@if (d.oldestReportAt) { {{ 'le plus ancien : {date}' | t: { date: (d.oldestReportAt | date:'d MMM') } }} } @else { {{ 'rien à traiter' | t }} }</small></span>
        <b>{{ (d.openReports ? 'Traiter' : 'Voir') | t }}</b>
      </a>
      <a class="card" routerLink="/admin/verifications" [class.quiet]="!d.pendingVerifications">
        <span class="todo-ic"><app-icon name="idCard" [size]="20" /></span>
        <span><strong>{{ d.pendingVerifications | tn: '{n} vérification' : '{n} vérifications' }}</strong>
          <small class="muted">{{ (d.pendingVerifications ? 'pièces à contrôler' : 'rien à traiter') | t }}</small></span>
        <b>{{ (d.pendingVerifications ? 'Traiter' : 'Voir') | t }}</b>
      </a>
      <a class="card" routerLink="/admin/annonces" [queryParams]="d.reportedListings ? { etat: 'Reported' } : {}" [class.quiet]="!d.reportedListings">
        <span class="todo-ic"><app-icon name="market" [size]="20" /></span>
        <span><strong>{{ d.reportedListings | tn: '{n} annonce signalée' : '{n} annonces signalées' }}</strong>
          <small class="muted">{{ (d.reportedListings ? 'marketplace' : 'rien à traiter') | t }}</small></span>
        <b>{{ (d.reportedListings ? 'Traiter' : 'Voir') | t }}</b>
      </a>
    </div>

    @if (badges.stats()?.waitingSupport; as n) {
      <a class="card help" routerLink="/admin/aide"><span class="todo-ic"><app-icon name="comment" [size]="20" /></span>
        <span><strong>{{ n | tn: '{n} demande d’aide' : '{n} demandes d’aide' }}</strong><small class="muted">{{ 'attend une réponse' | t }}</small></span><b>{{ 'Répondre' | t }}</b></a>
    }

    <section class="card">
      <div class="block-head">
        <div><h2>{{ 'Activité par gouvernorat' | t }}</h2><p class="a-sub">{{ 'Touchez un gouvernorat pour voir ses chiffres' | t }}</p></div>
        <div class="a-seg a-end" role="group" [attr.aria-label]="'Chiffre affiché sur la carte' | t">
          @for (m of metrics; track m.id) { <button [class.on]="metric === m.id" [attr.aria-pressed]="metric === m.id" (click)="choose(m.id)">{{ m.label }}</button> }
        </div>
      </div>
      <div class="how"><strong>{{ metricLabel }}</strong><p>{{ meaning }}</p><p>{{ reading }}</p></div>
      <div class="map">
        <div>
          <app-tunisia-map [values]="values" [selected]="selected" (selectedChange)="select($event)" />
          <div class="legend">
            @if (metric === 'shortage') {
              <span>{{ 'Assez d’artisans' | t }}</span><span class="scale">@for (s of shortage; track s.color) { <i [style.background]="s.color"></i> }</span><span>{{ 'Il en manque' | t }}</span>
            } @else {
              <span><i class="none"></i> {{ 'Aucun' | t }}</span><span>{{ 'Peu' | t }}</span><span class="scale">@for (c of ramp; track c) { <i [style.background]="c"></i> }</span><span>{{ 'Beaucoup' | t }}</span>
            }
          </div>
        </div>
        @if (current; as g) {
          <div class="gov">
            <h2>{{ g.name | t }}</h2>
            <p class="says" [class.alert]="metric === 'shortage' && lacks(g)">{{ sentence(g) }}</p>
            <dl>
              <dt>{{ 'Artisans' | t }}</dt><dd>{{ n(g.artisans) }}</dd>
              <dt>{{ 'Clients' | t }}</dt><dd>{{ n(g.clients) }}</dd>
              <dt>{{ 'Annonces en ligne' | t }}</dt><dd>{{ n(g.listings) }}</dd>
              <dt>{{ 'Demandes de travaux en {period}' | t: { period } }}</dt><dd>{{ n(g.jobRequests) }}</dd>
              <dt>{{ 'Devis acceptés en {period}' | t: { period } }}</dt><dd>{{ n(g.acceptedQuotes) }}</dd>
              <dt>{{ 'Demandes pour 100 artisans' | t }}</dt><dd>{{ decimal(rate(g)) }}</dd>
            </dl>
            <h3>{{ 'Classement des gouvernorats' | t }}</h3>
            <p class="a-sub">{{ metric === 'shortage' ? ('Demandes pour 100 artisans' | t) : metricLabel }}</p>
            <div class="bars rank">
              @for (r of ranking; track r.name) {
                <button [class.sel]="r.name === selected" [attr.aria-pressed]="r.name === selected" (click)="select(r.name)">
                  <span>{{ r.name | t }}</span><span class="track"><i [style.width.%]="share(r)"></i></span><span>{{ show(r) }}</span>
                </button>
              }
            </div>
          </div>
        }
      </div>
    </section>

    <div class="two">
      <section class="card">
        <div class="block-head">
          <div><h2>{{ 'Évolution par semaine' | t }}</h2><p class="a-sub">{{ 'Les 12 dernières semaines' | t }}</p></div>
          <div class="a-seg a-end" role="group" [attr.aria-label]="'Courbe affichée' | t">
            @for (s of seriesList; track s.id) { <button [class.on]="series === s.id" [attr.aria-pressed]="series === s.id" (click)="draw(s.id)">{{ s.label }}</button> }
          </div>
        </div>
        <app-trend-chart [values]="curve" [weeks]="weeks" [label]="seriesLabel" />
      </section>
      <section class="card">
        <h2>{{ 'Métiers les plus demandés' | t }}</h2>
        <p class="a-sub">{{ 'Demandes de travaux en {period}' | t: { period } }}</p>
        <div class="bars">
          @for (x of d.trades; track x.trade) {
            <div><span>{{ x.trade | t }}</span><span class="track"><i [style.width.%]="d.trades[0].count ? x.count / d.trades[0].count * 100 : 0"></i></span><span>{{ n(x.count) }}</span></div>
          }
        </div>
      </section>
    </div>

    @if (badges.stats(); as s) {
      <section class="card">
        <div class="block-head"><h2>{{ 'Autres chiffres' | t }}</h2><app-export-button class="a-end" kind="quotes" [label]="'Exporter les devis' | t" /></div>
        <dl class="others">
          <div><dd>{{ n(s.verified) }}</dd><dt>{{ 'Vérifiés' | t }}</dt></div>
          <div><dd>{{ n(s.posts) }}</dd><dt>{{ 'Publications' | t }}</dt></div>
          <div><dd>{{ n(s.reviews) }}</dd><dt>{{ 'Avis' | t }}</dt></div>
          <div><dd>{{ n(s.quotes) }}</dd><dt>{{ 'Devis' | t }}</dt></div>
          <div><dd>{{ n(s.openJobRequests) }}</dd><dt>{{ 'Demandes de travaux ouvertes' | t }}</dt></div>
          <div><dd>{{ n(s.upcomingAppointments) }}</dd><dt>{{ 'Rendez-vous à venir' | t }}</dt></div>
        </dl>
      </section>
    }
  } @else if (loading) { <p class="muted" style="padding: 0 12px">{{ 'Chargement…' | t }}</p> }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    h2 { font-size: 18px; margin: 0; }
    h3 { font-size: 15px; margin: 14px 0 6px; }
    .kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 14px; margin-bottom: 14px; }
    .kpis.wait { opacity: .6; }
    .kpi { padding: 14px 16px; display: flex; flex-direction: column; }
    .kpi strong { font-size: 28px; line-height: 1.25; }
    .kpi-more { display: flex; flex-direction: column; }
    .up { color: #0B6B1B; } .down { color: #C5162E; }
    .todo { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 14px; margin-bottom: 14px; }
    .todo a { display: flex; align-items: center; gap: 12px; padding: 12px 16px; color: var(--ink); text-decoration: none; }
    .help { display: flex; align-items: center; gap: 12px; padding: 12px 14px; margin-bottom: 14px; color: var(--ink); text-decoration: none; }
    .help small { display: block; font-size: 13px; }
    .help b { margin-inline-start: auto; color: var(--blue-text); font-weight: 600; }
    .todo a:hover { background: #FAFBFC; }
    .todo small { display: block; font-size: 13px; }
    .todo b { margin-inline-start: auto; color: var(--blue-text); font-weight: 600; }
    .todo-ic { width: 40px; height: 40px; flex: none; border-radius: 50%; display: grid; place-items: center; background: #FDE8EB; color: #C5162E; }
    .quiet .todo-ic { background: var(--btn-gray); color: var(--muted); }
    .card { padding: 16px; }
    section.card { margin-bottom: 14px; }
    .block-head { display: flex; align-items: center; gap: 12px; flex-wrap: wrap; margin-bottom: 14px; }
    .map { display: grid; grid-template-columns: minmax(0, 1.15fr) minmax(0, 1fr); gap: 20px; }
    .legend { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; font-size: 13px; color: var(--muted); margin-top: 8px; }
    .legend i { display: inline-block; width: 26px; height: 12px; }
    .legend .none { width: 14px; background: #E4E6EB; border-radius: 3px; vertical-align: -1px; }
    .scale { display: flex; border-radius: 3px; overflow: hidden; }
    dl { margin: 12px 0; }
    .gov dl { display: grid; grid-template-columns: 1fr auto; gap: 7px 10px; }
    .gov dt { color: var(--muted); }
    .gov dd { margin: 0; text-align: end; font-weight: 600; font-variant-numeric: tabular-nums; }
    .how { background: var(--blue-soft); border-radius: 8px; padding: 10px 14px; margin-bottom: 14px; font-size: 14px; }
    .how p { margin: 2px 0 0; }
    .says { margin: 4px 0 0; font-size: 14px; }
    .alert { background: #FFF4D6; border-radius: 8px; padding: 10px 12px; }
    .rank { max-height: 460px; overflow: auto; }
    .bars > * { display: grid; grid-template-columns: 118px minmax(0, 1fr) 52px; align-items: center; gap: 8px; width: 100%; padding: 4px; border: none; background: none; color: inherit; font-size: 15px; text-align: start; border-radius: 6px; }
    .bars > button { cursor: pointer; }
    .bars > button:hover { background: var(--hover); }
    .bars .sel { font-weight: 700; background: var(--blue-soft); }
    .track i { display: block; height: 14px; min-width: 2px; background: #257de0; border-start-end-radius: 4px; border-end-end-radius: 4px; }
    .bars span:last-child { text-align: end; font-variant-numeric: tabular-nums; }
    .two { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 0 14px; }
    .two .bars { margin-top: 8px; }
    .others { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 10px; margin: 12px 0 0; }
    .others dd { margin: 0; font-size: 20px; font-weight: 700; }
    .others dt { color: var(--muted); font-size: 13px; }
    @media (max-width: 1250px) { .map { grid-template-columns: minmax(0, 1fr); } .map > div:first-child { max-width: 620px; width: 100%; margin: 0 auto; } .kpis { gap: 10px; } }
    @media (max-width: 1000px) { .kpis, .others { grid-template-columns: repeat(3, minmax(0, 1fr)); } .todo, .two { grid-template-columns: minmax(0, 1fr); } .todo { gap: 8px; } }
    @media (max-width: 768px) {
      .kpis { grid-template-columns: 1fr 1fr; gap: 8px; padding: 0 12px; }
      .kpi { border-radius: 8px; padding: 10px 12px; }
      .kpi strong { font-size: 24px; }
      .kpi:last-child:nth-child(odd) { grid-column: 1 / -1; }
      .todo { gap: 1px; }
      .others { grid-template-columns: 1fr 1fr; }
      .bars > * { grid-template-columns: 104px minmax(0, 1fr) 46px; }
    }
  `]
})
export class AdminDashboardComponent implements OnInit {
  private api = inject(ApiService);
  readonly badges = inject(AdminBadgesService);
  readonly ramp = RAMP;
  readonly shortage = SHORTAGE;
  readonly periods = [{ days: 7, label: t('7 jours') }, { days: 30, label: t('30 jours') }, { days: 365, label: t('12 mois') }];
  readonly metrics: { id: Metric; label: string }[] = [
    { id: 'artisans', label: t('Artisans') }, { id: 'clients', label: t('Clients') }, { id: 'listings', label: t('Annonces') },
    { id: 'jobRequests', label: t('Demandes') }, { id: 'acceptedQuotes', label: t('Devis acceptés') }, { id: 'shortage', label: t('Manque d’artisans') }
  ];
  readonly seriesList: { id: Series; label: string }[] = [
    { id: 'signUps', label: t('Inscriptions') }, { id: 'jobRequests', label: t('Demandes') }, { id: 'listings', label: t('Annonces') }, { id: 'quotes', label: t('Devis') }
  ];

  d: AdminDashboard | null = null;
  days = 30;
  loading = false;
  failed = false;
  metric: Metric = 'artisans';
  series: Series = 'signUps';
  selected = 'Tunis';
  values: Record<string, MapValue> = {};
  ranking: AdminGovernorate[] = [];
  kpis: { label: string; value: AdminKpi }[] = [];
  curve: number[] = [];
  weeks: string[] = [];
  /** Demandes pour 100 artisans dans tout le pays. */
  average = 0;
  private request?: Subscription;

  ngOnInit() { this.load(30); }

  load(days: number) {
    this.request?.unsubscribe();
    this.days = days;
    this.loading = true;
    this.failed = false;
    this.request = this.api.adminDashboard(days).subscribe({
      next: d => {
        this.d = d;
        this.loading = false;
        this.kpis = [
          { label: t('Artisans'), value: d.artisans }, { label: t('Clients'), value: d.clients }, { label: t('Annonces en ligne'), value: d.listings },
          { label: t('Demandes de travaux'), value: d.jobRequests }, { label: t('Devis acceptés'), value: d.acceptedQuotes }
        ];
        const sum = (k: 'artisans' | 'jobRequests') => d.governorates.reduce((a, g) => a + g[k], 0);
        this.average = sum('artisans') ? sum('jobRequests') / sum('artisans') * 100 : 0;
        this.weeks = d.weeks.map(w => w.from);
        this.choose(this.metric);
        this.draw(this.series);
      },
      error: () => { this.loading = false; this.failed = true; this.d = null; }
    });
  }

  choose(metric: Metric) {
    this.metric = metric;
    if (!this.d) return;
    this.ranking = [...this.d.governorates].sort((a, b) => this.value(b) - this.value(a));
    // Six classes de même effectif : quelques grandes villes n'écrasent pas le reste du pays.
    const steps = [...new Set(this.d.governorates.map(g => this.value(g)).filter(v => v > 0))].sort((a, b) => a - b);
    this.values = Object.fromEntries(this.d.governorates.map(g => {
      const v = this.value(g);
      const color = metric === 'shortage' ? this.shortageColor(g)
        : v ? RAMP[steps.length < 2 ? 3 : Math.round(steps.indexOf(v) / (steps.length - 1) * (RAMP.length - 1))] : NONE;
      return [g.name, { color, label: metric === 'shortage' ? t('{n} demandes pour 100 artisans', { n: this.show(g) }) : `${this.metricLabel} : ${this.show(g)}` }];
    }));
  }
  select(name: string) { this.selected = name; }
  draw(series: Series) { this.series = series; this.curve = this.d?.weeks.map(w => w[series]) ?? []; }

  /** « 30 jours » : la période choisie, dans les phrases. */
  get period() { return this.periods.find(p => p.days === this.days)!.label; }
  /** Ce que compte la carte. */
  get meaning() {
    const period = this.period;
    switch (this.metric) {
      case 'artisans': return t('Nombre d’artisans inscrits dans chaque gouvernorat, aujourd’hui.');
      case 'clients': return t('Nombre de clients inscrits dans chaque gouvernorat, aujourd’hui.');
      case 'listings': return t('Nombre d’annonces en ligne sur la marketplace dans chaque gouvernorat, aujourd’hui.');
      case 'jobRequests': return t('Nombre de demandes de travaux publiées dans chaque gouvernorat, en {period}.', { period });
      case 'acceptedQuotes': return t('Nombre de devis acceptés par les clients de chaque gouvernorat, en {period}.', { period });
      case 'shortage': return t('Compare les demandes de travaux publiées en {period} au nombre d’artisans inscrits. Moyenne du pays : {n} demandes pour 100 artisans.', { period, n: this.decimal(this.average) });
    }
  }
  /** Comment lire les couleurs. */
  get reading() {
    return this.metric === 'shortage'
      ? t('Orange : beaucoup de demandes pour peu d’artisans. Bleu : les artisans sont assez nombreux. Gris : proche de la moyenne.')
      : t('Plus la couleur est foncée, plus il y en a. Gris : aucun.');
  }
  /** Le gouvernorat choisi, expliqué en une phrase. */
  sentence(g: AdminGovernorate): string {
    if (this.metric !== 'shortage') {
      const total = this.ranking.reduce((a, r) => a + this.value(r), 0);
      return t('{n} sur {total} dans tout le pays, soit {pct} %. Place {rank} sur {count}.',
        { n: this.show(g), total: num(total), pct: total ? this.decimal(this.value(g) / total * 100) : 0, rank: this.rank(g), count: this.ranking.length });
    }
    const facts = t('{jobs} demandes en {period} pour {artisans} artisans, soit {n} pour 100 artisans.',
      { jobs: num(g.jobRequests), period: this.period, artisans: num(g.artisans), n: this.show(g) });
    const ratio = this.average ? this.rate(g) / this.average : 1;
    const verdict = this.lacks(g) ? t('C’est bien plus que la moyenne : il faut recruter des artisans ici.')
      : g.jobRequests < 5 ? t('Il y a trop peu de demandes pour conclure.')
      : ratio > 1.1 ? t('C’est un peu plus que la moyenne : à surveiller.')
      : ratio > .9 ? t('C’est proche de la moyenne du pays.')
      : t('C’est moins que la moyenne : il y a assez d’artisans.');
    return `${facts} ${verdict}`;
  }

  get metricLabel() { return this.metrics.find(m => m.id === this.metric)!.label; }
  get seriesLabel() { return this.seriesList.find(s => s.id === this.series)!.label; }
  get current() { return this.d?.governorates.find(g => g.name === this.selected); }
  rank(g: AdminGovernorate) { return this.ranking.findIndex(r => this.value(r) === this.value(g)) + 1; }
  share(g: AdminGovernorate) { const max = this.value(this.ranking[0]); return max ? this.value(g) / max * 100 : 0; }
  show(g: AdminGovernorate) { return this.metric === 'shortage' ? this.decimal(this.value(g)) : num(this.value(g)); }
  lacks(g: AdminGovernorate) { return g.jobRequests >= 5 && this.rate(g) > this.average * 1.5; }
  n(v: number) { return num(v); }
  decimal(v: number) { return num(v, { maximumFractionDigits: 1 }); }

  /** Compare les nouveaux de la période à ceux de la période d'avant. */
  trend(k: AdminKpi): { pct: number; text: string } {
    const period = this.period;
    if (!k.previous) return { pct: 0, text: t('Rien à comparer avant') };
    const pct = Math.round((k.added - k.previous) / k.previous * 100);
    const params = { pct: num(Math.abs(pct)), period };
    return { pct, text: pct > 0 ? `▲ ${t('{pct} % de plus que les {period} d’avant', params)}`
      : pct < 0 ? `▼ ${t('{pct} % de moins que les {period} d’avant', params)}` : t('Autant que les {period} d’avant', params) };
  }

  private value(g: AdminGovernorate) { return this.metric === 'shortage' ? this.rate(g) : g[this.metric]; }
  rate(g: AdminGovernorate) { return g.jobRequests / Math.max(1, g.artisans) * 100; }
  private shortageColor(g: AdminGovernorate) {
    return this.average ? SHORTAGE.find(s => this.rate(g) / this.average <= s.upTo)!.color : NONE;
  }
}
