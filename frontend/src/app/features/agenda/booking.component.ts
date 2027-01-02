import { Component, EventEmitter, HostListener, Input, OnInit, Output, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../../core/services/api.service';
import { FreeDay } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { BackCloseDirective } from '../../core/navigation/back-close.directive';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';

/** Prise de rendez-vous : jour, créneau d'une heure (heure de Tunis), adresse et précisions. */
@Component({
  selector: 'app-booking',
  imports: [BackCloseDirective, FormsModule, DatePipe, RouterLink, IconComponent, I18N],
  template: `
  <div class="bk-backdrop" (click)="closed.emit()" (appBackClose)="closed.emit()">
    <div class="bk" role="dialog" aria-modal="true" aria-labelledby="bk-title" (click)="$event.stopPropagation()">
      <header class="bk-head">
        <h2 id="bk-title">{{ 'Prendre rendez-vous' | t }}</h2>
        <button class="icon-btn" (click)="closed.emit()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
      </header>

      @if (done) {
        <div class="bk-done">
          <span class="bk-done-ic"><app-icon name="calendarClock" [size]="32" /></span>
          <h3>{{ 'Demande envoyée' | t }}</h3>
          <p [innerHTML]="'{name} doit confirmer le rendez-vous du <strong>{date}</strong>. Vous serez notifié, et un rappel vous sera envoyé la veille.' | thtml: { name: artisanName, date: (picked | date: ('EEEE d MMMM à HH:mm' | t) : '+0100') }"></p>
          <div class="bk-actions">
            <a class="btn btn-secondary" routerLink="/agenda" (click)="closed.emit()">{{ 'Voir mon agenda' | t }}</a>
            <button class="btn btn-primary" (click)="closed.emit()">{{ 'Terminé' | t }}</button>
          </div>
        </div>
      } @else {
        <p class="muted bk-sub" [innerHTML]="'Avec <strong>{name}</strong> · créneaux d’une heure, heure de Tunis' | thtml: { name: artisanName }"></p>

        @if (loading) {
          <p class="muted">{{ 'Chargement des disponibilités…' | t }}</p>
        } @else if (!hasAny) {
          <div class="bk-empty">
            <app-icon name="calendar" [size]="28" />
            <p>{{ 'Aucun créneau libre dans les deux prochaines semaines. Écrivez à {name} pour convenir d’une date.' | t: { name: artisanName } }}</p>
          </div>
        } @else {
          <div class="bk-days" role="listbox" [attr.aria-label]="'Jour' | t">
            @for (d of days; track d.date) {
              <button role="option" class="bk-day" [class.active]="d.date === day" [disabled]="!d.slots.length"
                      [attr.aria-selected]="d.date === day" (click)="selectDay(d.date)">
                <span class="bk-dow">{{ dayDate(d.date) | date:'EEE':'+0100' }}</span>
                <span class="bk-dnum">{{ dayDate(d.date) | date:'d':'+0100' }}</span>
                <span class="bk-dmon">{{ dayDate(d.date) | date:'MMM':'+0100' }}</span>
              </button>
            }
          </div>
          <div class="bk-slots" role="listbox" [attr.aria-label]="'Heure' | t">
            @for (s of slotsOfDay; track s.startAt) {
              <button role="option" class="bk-slot" [class.active]="s.startAt === picked" [attr.aria-selected]="s.startAt === picked" (click)="picked = s.startAt">{{ s.label }}</button>
            } @empty {
              <p class="muted small">{{ 'Aucun créneau ce jour-là.' | t }}</p>
            }
          </div>

          <label for="bk-addr">{{ 'Adresse de l’intervention' | t }}</label>
          <input id="bk-addr" dir="auto" [(ngModel)]="address" maxlength="300" [placeholder]="'Rue, quartier, ville' | t" />
          <label for="bk-note" class="bk-mt">{{ 'Précisions' | t }} <span class="muted">{{ '(facultatif)' | t }}</span></label>
          <textarea id="bk-note" dir="auto" [(ngModel)]="note" maxlength="1000" rows="2" [placeholder]="'Visite pour un devis, travaux à prévoir…' | t"></textarea>

          @if (error) { <p class="error" role="alert">{{ error }}</p> }
          <div class="bk-actions">
            <button class="btn btn-ghost" (click)="closed.emit()">{{ 'Annuler' | t }}</button>
            <button class="btn btn-primary" [disabled]="!picked || busy" (click)="book()">
              {{ busy ? ('Envoi…' | t) : picked ? ('Demander · {date}' | t: { date: (picked | date:'EEE d MMM, HH:mm':'+0100') }) : ('Choisissez un créneau' | t) }}
            </button>
          </div>
        }
      }
    </div>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .bk-backdrop { position: fixed; inset: 0; background: rgba(244,244,244,.8); z-index: 300; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .bk { background: #fff; border-radius: 8px; box-shadow: var(--shadow-pop); width: min(540px, 100%); max-height: 92vh; overflow-y: auto; padding: 0 16px 16px; }
    .bk-head { display: flex; align-items: center; justify-content: center; position: relative; height: 60px; border-bottom: 1px solid var(--line-soft); margin: 0 -16px 12px; }
    .bk-head h2 { font-size: 20px; margin: 0; }
    .bk-head .icon-btn { position: absolute; inset-inline-end: 16px; }
    .bk-sub { margin: 0 0 12px; }
    .bk-days { display: flex; gap: 8px; overflow-x: auto; padding-bottom: 6px; }
    .bk-day { flex: 0 0 64px; display: flex; flex-direction: column; align-items: center; gap: 1px; padding: 8px 0; border-radius: 10px; border: 1px solid var(--line-soft); background: #fff; cursor: pointer; font: inherit; }
    .bk-day:hover:not(:disabled) { background: var(--hover); }
    .bk-day:disabled { opacity: .4; cursor: not-allowed; }
    .bk-day.active { background: var(--blue); border-color: var(--blue); color: #fff; }
    .bk-dow, .bk-dmon { font-size: 12px; text-transform: capitalize; }
    .bk-dnum { font-size: 20px; font-weight: 700; }
    .bk-slots { display: grid; grid-template-columns: repeat(auto-fill, minmax(84px, 1fr)); gap: 8px; margin: 12px 0 16px; }
    .bk-slot { height: 40px; border-radius: 8px; border: 1px solid var(--line); background: #fff; font-weight: 600; font-size: 15px; cursor: pointer; font-family: inherit; }
    .bk-slot:hover { border-color: var(--blue); color: var(--blue); }
    .bk-slot.active { background: var(--blue-soft); border-color: var(--blue); color: var(--blue-text); }
    .bk-mt { margin-top: 10px; }
    .bk-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
    .bk-empty { display: flex; gap: 12px; align-items: center; background: var(--bg); border-radius: 8px; padding: 14px; color: var(--muted); }
    .bk-empty p { margin: 0; }
    .bk-done { text-align: center; padding: 8px 8px 0; }
    .bk-done-ic { width: 64px; height: 64px; border-radius: 50%; background: #E3F4E8; color: #1E7B34; display: inline-flex; align-items: center; justify-content: center; }
    .bk-done h3 { margin: 12px 0 6px; font-size: 20px; }
    .bk-done .bk-actions { justify-content: center; }
    @media (max-width: 768px) {
      .bk-backdrop { padding: 0; align-items: flex-end; background: rgba(0,0,0,.5); }
      .bk { width: 100%; max-height: calc(var(--vvh, 100dvh) - 24px); border-radius: 16px 16px 0 0; padding-bottom: calc(16px + env(safe-area-inset-bottom)); animation: sheet-up .22s ease-out; }
      .bk-days { margin: 0 -16px; padding: 0 16px 6px; scrollbar-width: none; }
      .bk-actions .btn { flex: 1; }
    }
  `]
})
export class BookingComponent implements OnInit {
  @Input({ required: true }) artisanId!: string;
  @Input() artisanName = '';
  @Output() closed = new EventEmitter<void>();

  private api = inject(ApiService);
  days: FreeDay[] = [];
  day = '';
  picked: string | null = null;
  address = '';
  note = '';
  loading = true;
  busy = false;
  done = false;
  error = '';

  get hasAny() { return this.days.some(d => d.slots.length); }
  get slotsOfDay() { return this.days.find(d => d.date === this.day)?.slots ?? []; }
  /** Midi heure de Tunis : le jour affiché ne dépend pas du fuseau du navigateur. */
  dayDate(d: string) { return new Date(d + 'T12:00:00+01:00'); }

  @HostListener('document:keydown.escape') esc() { this.closed.emit(); }

  ngOnInit() { this.load(); }

  private load(keepError = false) {
    this.loading = true;
    this.api.freeSlots(this.artisanId, 14).subscribe({
      next: d => {
        this.days = d;
        this.loading = false;
        if (!keepError) this.error = '';
        if (!this.slotsOfDay.length) this.day = d.find(x => x.slots.length)?.date ?? '';
        if (this.picked && !this.slotsOfDay.some(s => s.startAt === this.picked)) this.picked = null;
      },
      error: e => { this.loading = false; this.error = apiError(e, t('Disponibilités indisponibles pour le moment.')); }
    });
  }

  selectDay(d: string) { this.day = d; this.picked = null; }

  book() {
    if (!this.picked) return;
    this.busy = true;
    this.error = '';
    this.api.bookAppointment(this.artisanId, this.picked, this.note.trim() || undefined, this.address.trim() || undefined).subscribe({
      next: () => { this.busy = false; this.done = true; },
      error: (e: HttpErrorResponse) => {
        this.busy = false;
        this.error = apiError(e, t('Réservation impossible. Réessayez.'));
        if (e.status === 409) this.load(true);
      }
    });
  }
}
