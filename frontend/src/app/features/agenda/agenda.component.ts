import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Appointment, AvailabilitySlot } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { apiError, markHandled } from '../../core/http/api-error';

interface DayRule { dow: number; label: string; ranges: { start: string; end: string }[]; }

// Libellés traduits à l'appel (la langue est connue une fois le dictionnaire chargé).
const STATUS = () => [t('En attente'), t('Confirmé'), t('Refusé'), t('Annulé')];
const DAYS = () => [t('Dimanche'), t('Lundi'), t('Mardi'), t('Mercredi'), t('Jeudi'), t('Vendredi'), t('Samedi')];

/** Agenda : rendez-vous (client et artisan), confirmation, annulation ; horaires de l'artisan. */
@Component({
  selector: 'app-agenda',
  imports: [FormsModule, DatePipe, RouterLink, IconComponent, AvatarComponent, I18N],
  template: `
  <div class="ag">
    <header class="ag-head">
      <h1 class="m-hide"><span class="ag-ic"><app-icon name="calendar" [size]="22" /></span> {{ 'Agenda' | t }}</h1>
      <p class="muted">{{ 'Vos rendez-vous avec les artisans et les clients. Un rappel est envoyé la veille et une heure avant.' | t }}</p>
    </header>

    <nav class="ag-tabs" role="tablist">
      <button role="tab" class="chip" [class.active]="tab === 'upcoming'" [attr.aria-selected]="tab === 'upcoming'" (click)="setTab('upcoming')">{{ 'À venir' | t }}</button>
      <button role="tab" class="chip" [class.active]="tab === 'past'" [attr.aria-selected]="tab === 'past'" (click)="setTab('past')">{{ 'Passés' | t }}</button>
      @if (auth.isArtisan) {
        <button role="tab" class="chip" [class.active]="tab === 'hours'" [attr.aria-selected]="tab === 'hours'" (click)="setTab('hours')">
          <app-icon name="clock" [size]="16" /> {{ 'Mes disponibilités' | t }}
        </button>
      }
    </nav>

    @if (tab !== 'hours') {
      @if (toConfirm.length && tab === 'upcoming') {
        <section class="card ag-confirm">
          <h2><app-icon name="calendarClock" [size]="20" /> {{ 'À confirmer ({n})' | t: { n: toConfirm.length } }}</h2>
          @for (a of toConfirm; track a.id) {
            <div class="ag-item">
              <div class="ag-time"><strong>{{ a.startAt | date:'EEE d MMM':'+0100' }}</strong><span>{{ a.startAt | date:'HH:mm':'+0100' }}–{{ a.endAt | date:'HH:mm':'+0100' }}</span></div>
              <app-avatar [name]="a.clientName" [src]="a.clientAvatarUrl" [size]="40" />
              <div class="ag-body">
                <strong>{{ a.clientName }}</strong>
                @if (a.address) { <span class="small"><app-icon name="place" [size]="14" /> <span dir="auto">{{ a.address }}</span></span> }
                @if (a.note) { <span class="small muted" dir="auto">« {{ a.note }} »</span> }
              </div>
              <div class="ag-acts">
                <button class="btn btn-primary btn-sm" [disabled]="busy[a.id]" (click)="act(a, 'confirm')">{{ 'Confirmer' | t }}</button>
                <button class="btn btn-ghost btn-sm" [disabled]="busy[a.id]" (click)="act(a, 'decline')">{{ 'Refuser' | t }}</button>
              </div>
            </div>
          }
        </section>
      }

      @for (g of groups; track g.day) {
        <h3 class="ag-day">{{ g.date | date:'EEEE d MMMM y':'+0100' }}</h3>
        <div class="card ag-list">
          @for (a of g.items; track a.id) {
            <div class="ag-item" [class.dim]="a.status >= 2">
              <div class="ag-time"><strong>{{ a.startAt | date:'HH:mm':'+0100' }}</strong><span>{{ a.endAt | date:'HH:mm':'+0100' }}</span></div>
              @let other = a.asArtisan ? { id: a.clientId, name: a.clientName, avatar: a.clientAvatarUrl } : { id: a.artisanId, name: a.artisanName, avatar: a.artisanAvatarUrl };
              <app-avatar [name]="other.name" [src]="other.avatar" [size]="40" />
              <div class="ag-body">
                <span>
                  @if (a.asArtisan) { <strong>{{ other.name }}</strong> } @else { <a [routerLink]="['/artisans', other.id]"><strong>{{ other.name }}</strong></a> }
                  <span class="ag-role muted small">· {{ (a.asArtisan ? 'client' : 'artisan') | t }}</span>
                </span>
                @if (a.address) { <span class="small"><app-icon name="place" [size]="14" /> <span dir="auto">{{ a.address }}</span></span> }
                @if (a.note) { <span class="small muted" dir="auto">« {{ a.note }} »</span> }
              </div>
              <span class="ag-status" [class]="'ag-status s' + a.status">{{ statusLabel(a) }}</span>
              @if (tab === 'upcoming' && a.status <= 1) {
                <div class="ag-acts">
                  @if (!a.asArtisan) {
                    <button class="icon-btn" (click)="write(a)" [attr.aria-label]="'Écrire à l’artisan' | t" [attr.data-tip]="'Message' | t"><app-icon name="chat" [size]="18" /></button>
                  }
                  @if (a.asArtisan && a.status === 0) {
                    <button class="btn btn-primary btn-sm" [disabled]="busy[a.id]" (click)="act(a, 'confirm')">{{ 'Confirmer' | t }}</button>
                  }
                  @if (cancelFor === a.id) {
                    <button class="btn btn-ghost btn-sm ag-danger" [disabled]="busy[a.id]" (click)="act(a, 'cancel')">{{ 'Confirmer l’annulation' | t }}</button>
                    <button class="btn btn-ghost btn-sm" (click)="cancelFor = null">{{ 'Non' | t }}</button>
                  } @else {
                    <button class="btn btn-ghost btn-sm" (click)="cancelFor = a.id">{{ 'Annuler' | t }}</button>
                  }
                </div>
              }
            </div>
          }
        </div>
      }

      @if (!loading && !groups.length && !toConfirm.length) {
        <div class="card empty-state">
          <div class="empty-ic"><app-icon name="calendar" [size]="36" /></div>
          <h3>{{ (tab === 'upcoming' ? 'Aucun rendez-vous à venir' : 'Aucun rendez-vous passé') | t }}</h3>
          <p>{{ 'Ouvrez le profil d’un artisan et choisissez « Rendez-vous » pour réserver une visite.' | t }}</p>
          <a class="btn btn-primary" routerLink="/search">{{ 'Trouver un artisan' | t }}</a>
        </div>
      }
      @if (loading && !groups.length) { <p class="muted ag-center">{{ 'Chargement…' | t }}</p> }
    } @else {
      <!-- Horaires hebdomadaires -->
      <section class="card ag-hours">
        <h2>{{ 'Horaires de rendez-vous' | t }}</h2>
        <p class="muted small">{{ 'Les clients réservent des créneaux d’une heure dans ces plages (heure de Tunis), au plus tôt 2 h à l’avance. Vous confirmez chaque demande.' | t }}</p>
        @if (!hoursLoaded) {
          @if (hoursLoadError) {
            <p class="error" role="alert">{{ 'Impossible de charger vos horaires.' | t }}</p>
            <button class="btn btn-secondary btn-sm" (click)="loadHours()">{{ 'Réessayer' | t }}</button>
          } @else {
            <p class="muted ag-center">{{ 'Chargement de vos horaires…' | t }}</p>
          }
        } @else {
        @if (isDefault) {
          <p class="ag-note"><app-icon name="info" [size]="16" /> {{ 'Horaires par défaut proposés aux clients tant que vous n’avez rien enregistré.' | t }}</p>
        }
        @for (d of rules; track d.dow) {
          <div class="ag-rule">
            <label class="ag-dayname">
              <input type="checkbox" [checked]="d.ranges.length > 0" (change)="toggleDay(d, $any($event.target).checked)" />
              {{ d.label }}
            </label>
            <div class="ag-ranges">
              @for (r of d.ranges; track $index; let i = $index) {
                <span class="ag-range">
                  <input type="time" step="1800" [(ngModel)]="r.start" [attr.aria-label]="'{day} début' | t: { day: d.label }" />
                  <span>–</span>
                  <input type="time" step="1800" [(ngModel)]="r.end" [attr.aria-label]="'{day} fin' | t: { day: d.label }" />
                  <button class="icon-btn-plain" (click)="d.ranges.splice(i, 1)" [attr.aria-label]="'Retirer la plage' | t"><app-icon name="close" [size]="16" /></button>
                </span>
              } @empty { <span class="muted small">{{ 'Indisponible' | t }}</span> }
              @if (d.ranges.length > 0 && d.ranges.length < 3) {
                <button class="btn btn-flat btn-sm" (click)="addRange(d)"><app-icon name="plus" [size]="14" /> {{ 'Plage' | t }}</button>
              }
            </div>
          </div>
        }
        @if (noRanges) {
          <p class="ag-note"><app-icon name="info" [size]="16" /> {{ 'Aucune plage : une fois enregistré, les clients ne pourront plus vous demander de rendez-vous en ligne.' | t }}</p>
        }
        @if (hoursError) { <p class="error" role="alert">{{ hoursError }}</p> }
        <div class="ag-save">
          <button class="btn btn-primary" [disabled]="saving" (click)="saveHours()">{{ (saving ? 'Enregistrement…' : 'Enregistrer mes horaires') | t }}</button>
        </div>
        }
      </section>
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .ag { max-width: 760px; margin: 20px auto 40px; padding: 0 12px; }
    .ag-head h1 { display: flex; align-items: center; gap: 10px; font-size: 24px; margin: 0 0 4px; }
    .ag-head p { margin: 0 0 14px; }
    .ag-ic { width: 40px; height: 40px; border-radius: 50%; background: #E0245E; color: #fff; display: inline-flex; align-items: center; justify-content: center; }
    .ag-tabs { display: flex; gap: 8px; margin-bottom: 16px; flex-wrap: wrap; }
    .ag-tabs .chip { display: inline-flex; align-items: center; gap: 6px; }
    .ag-confirm { margin-bottom: 18px; border-inline-start: 4px solid #F7B928; }
    .ag-confirm h2 { display: flex; align-items: center; gap: 8px; font-size: 17px; margin: 0 0 6px; }
    .ag-day { font-size: 15px; font-weight: 600; color: var(--muted); margin: 18px 4px 8px; text-transform: capitalize; }
    .ag-list { padding: 4px 16px; }
    .ag-item { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line-soft); }
    .ag-list .ag-item:first-child, .ag-confirm .ag-item:first-of-type { border-top: none; }
    .ag-item.dim { opacity: .6; }
    .ag-time { width: 78px; display: flex; flex-direction: column; font-variant-numeric: tabular-nums; flex-shrink: 0; }
    .ag-time strong { font-size: 15px; text-transform: capitalize; }
    .ag-time span { color: var(--muted); font-size: 13px; }
    .ag-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .ag-body a { color: var(--ink); }
    .ag-role { margin-inline-start: 4px; }
    .ag-body .small { display: inline-flex; align-items: center; gap: 3px; }
    .ag-status { font-size: 12px; font-weight: 700; padding: 3px 8px; border-radius: 10px; white-space: nowrap; }
    .ag-status.s0 { background: #FFF4DF; color: #A35F00; }
    .ag-status.s1 { background: #E3F4E8; color: #1E7B34; }
    .ag-status.s2, .ag-status.s3 { background: var(--btn-gray); color: var(--muted); }
    .ag-acts { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; justify-content: flex-end; }
    .ag-danger { color: #C4122F; }
    .ag-center { text-align: center; }
    .ag-hours h2 { font-size: 18px; margin: 0 0 4px; }
    .ag-note { display: flex; align-items: center; gap: 6px; background: var(--blue-soft); color: var(--blue-text); border-radius: 8px; padding: 8px 10px; font-size: 14px; }
    .ag-rule { display: flex; align-items: flex-start; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line-soft); }
    .ag-dayname { width: 120px; display: flex; align-items: center; gap: 8px; margin: 6px 0 0; font-size: 15px; cursor: pointer; }
    .ag-ranges { flex: 1; display: flex; flex-wrap: wrap; align-items: center; gap: 8px; min-height: 36px; }
    .ag-range { display: inline-flex; align-items: center; gap: 4px; background: var(--bg); border-radius: 8px; padding-block: 2px; padding-inline: 6px 4px; }
    .ag-range input { width: 104px; height: 32px; padding: 0 6px; background: #fff; }
    .ag-save { display: flex; justify-content: flex-end; margin-top: 12px; }
    @media (max-width: 600px) {
      .ag-item { flex-wrap: wrap; }
      .ag-acts { width: 100%; }
      .ag-rule { flex-direction: column; gap: 4px; }
    }
    @media (max-width: 768px) {
      .ag { margin: 0; padding: 12px 0 0; }
      .ag-head p { margin: 0 12px 12px; font-size: 14px; }
      .ag-tabs { flex-wrap: nowrap; overflow-x: auto; margin: 0 0 4px; padding: 0 12px 8px; scrollbar-width: none; }
      .ag-tabs .chip { flex-shrink: 0; white-space: nowrap; }
      .ag-day { margin: 14px 12px 8px; }
      .card { border-radius: 0; box-shadow: none; }
      .ag-confirm { margin: 0; }
      .ag-list { padding: 2px 12px; }
      .ag-item { align-items: flex-start; gap: 10px; padding: 12px 0; }
      .ag-time { width: 50px; }
      .ag-confirm .ag-time { width: 100%; flex-direction: row; gap: 8px; align-items: baseline; }
      .ag-body .small { align-items: flex-start; }
    }
  `]
})
export class AgendaComponent implements OnInit {
  auth = inject(AuthService);
  private api = inject(ApiService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private toast = inject(ToastService);

  tab: 'upcoming' | 'past' | 'hours' = 'upcoming';
  items: Appointment[] = [];
  loading = true;
  busy: Record<string, boolean> = {};
  cancelFor: string | null = null;

  rules: DayRule[] = [];
  /** Tant que les horaires ne sont pas chargés, rien n'est modifiable : enregistrer une liste vide couperait la réservation en ligne. */
  hoursLoaded = false;
  hoursLoadError = false;
  get noRanges() { return this.rules.every(d => d.ranges.length === 0); }
  isDefault = false;
  saving = false;
  hoursError = '';

  /** Demandes reçues par l'artisan, en attente de sa réponse. */
  get toConfirm() { return this.tab === 'upcoming' ? this.items.filter(a => a.asArtisan && a.status === 0) : []; }

  get groups() {
    const list = this.tab === 'upcoming' ? this.items.filter(a => !(a.asArtisan && a.status === 0)) : this.items;
    const map = new Map<string, Appointment[]>();
    for (const a of list) {
      const key = new Date(new Date(a.startAt).getTime() + 3600_000).toISOString().slice(0, 10); // jour à Tunis
      map.set(key, [...(map.get(key) ?? []), a]);
    }
    return [...map.entries()].map(([day, items]) => ({ day, date: items[0].startAt, items }));
  }

  ngOnInit() {
    // /agenda?onglet=horaires ouvre directement l'éditeur d'horaires (artisans).
    if (this.route.snapshot.queryParamMap.get('onglet') === 'horaires' && this.auth.isArtisan) this.setTab('hours');
    else this.load();
  }

  setTab(tab: 'upcoming' | 'past' | 'hours') {
    this.tab = tab;
    if (tab === 'hours') this.loadHours(); else this.load();
  }

  load() {
    if (this.tab === 'hours') return;
    this.loading = true;
    this.api.appointments(this.tab).subscribe({ next: l => { this.items = l; this.loading = false; }, error: () => this.loading = false });
  }

  statusLabel(a: Appointment) { return STATUS()[a.status]; }

  act(a: Appointment, action: 'confirm' | 'decline' | 'cancel') {
    this.busy[a.id] = true;
    this.api.appointmentAction(a.id, action).subscribe({
      next: () => {
        this.busy[a.id] = false;
        this.cancelFor = null;
        a.status = action === 'confirm' ? 1 : action === 'decline' ? 2 : 3;
        this.toast.show(action === 'confirm' ? t('Rendez-vous confirmé. Le client est prévenu.')
          : action === 'decline' ? t('Demande refusée.') : t('Rendez-vous annulé.'));
      },
      error: (e: HttpErrorResponse) => {
        this.busy[a.id] = false;
        this.toast.show(apiError(e, t('Action impossible.')));
      }
    });
  }

  write(a: Appointment) {
    this.api.startConversation(a.artisanId).subscribe(c => this.router.navigate(['/messages', c.id]));
  }

  // ---------- Horaires ----------
  loadHours() {
    if (!this.auth.userId) return;
    this.hoursLoaded = false;
    this.hoursLoadError = false;
    this.api.availability(this.auth.userId).subscribe({
      next: r => {
        this.isDefault = r.isDefault;
        const order = [1, 2, 3, 4, 5, 6, 0];
        const days = DAYS();
        this.rules = order.map(dow => ({
          dow, label: days[dow],
          ranges: r.slots.filter(s => s.dayOfWeek === dow).map(s => ({ start: this.hhmm(s.startMinute), end: this.hhmm(s.endMinute) }))
        }));
        this.hoursLoaded = true;
      },
      error: e => { markHandled(e); this.hoursLoadError = true; }
    });
  }

  toggleDay(d: DayRule, on: boolean) { d.ranges = on ? [{ start: '08:00', end: '17:00' }] : []; }
  addRange(d: DayRule) {
    const last = d.ranges[d.ranges.length - 1];
    const start = Math.min(this.minutes(last?.end ?? '08:00') + 60, 22 * 60);
    d.ranges.push({ start: this.hhmm(start), end: this.hhmm(Math.min(start + 180, 24 * 60)) });
  }

  saveHours() {
    if (!this.hoursLoaded) return;
    this.hoursError = '';
    const slots: AvailabilitySlot[] = [];
    for (const d of this.rules) {
      for (const r of d.ranges) {
        const s = this.minutes(r.start), e = this.minutes(r.end);
        if (isNaN(s) || isNaN(e) || e - s < 60) { this.hoursError = t('{day} : chaque plage doit durer au moins une heure.', { day: d.label }); return; }
        slots.push({ dayOfWeek: d.dow, startMinute: s, endMinute: e });
      }
    }
    this.saving = true;
    this.api.setAvailability(slots).subscribe({
      next: () => { this.saving = false; this.isDefault = false; this.toast.show(t('Horaires enregistrés.')); },
      error: (e: HttpErrorResponse) => {
        this.saving = false;
        this.hoursError = apiError(e, t('Enregistrement impossible.'));
      }
    });
  }

  private hhmm(m: number) { return `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`.replace(/^00:00$/, m >= 1440 ? '23:59' : '00:00'); }
  private minutes(t: string) { const [h, m] = (t || '').split(':').map(Number); return h * 60 + m + (t === '23:59' ? 1 : 0); }
}
