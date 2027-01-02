import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

/** Motif, et durée en jours (null : sans fin, ou pas de durée demandée). */
export interface Decision { reason: string; days: number | null; }
export interface Duration { days: number | null; label: string; }

/** Durées de suspension acceptées par le serveur. */
export const suspensionDurations = (): Duration[] => [
  { days: 1, label: t('1 jour') }, { days: 7, label: t('7 jours') }, { days: 30, label: t('30 jours') }, { days: null, label: t('Sans fin') }
];

/** Demande un motif avant une décision : avertir, suspendre (avec une durée), retirer une annonce. Textes déjà traduits par l'appelant. */
@Component({
  selector: 'app-reason-dialog',
  imports: [FormsModule, IconComponent, I18N],
  template: `
  <div class="modal-overlay" (click)="cancel.emit()">
    <form class="modal rd" role="dialog" aria-modal="true" [attr.aria-label]="heading" (click)="$event.stopPropagation()" (ngSubmit)="submit()">
      <div class="modal-head">
        <h3>{{ heading }}</h3>
        <button type="button" class="modal-close" (click)="cancel.emit()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
      </div>
      <div class="rd-body">
        <p class="muted">{{ hint }}</p>
        @if (durations.length) {
          <div class="chip-row" role="group" [attr.aria-label]="'Durée' | t">
            <strong class="rd-lab">{{ 'Durée' | t }}</strong>
            @for (d of durations; track d.days) { <button type="button" class="chip" [class.active]="days === d.days" [attr.aria-pressed]="days === d.days" (click)="last(d)">{{ d.label }}</button> }
          </div>
        }
        @if (askReason) {
          <div class="chip-row">
            @for (s of suggestions; track s) { <button type="button" class="chip" [class.active]="reason === s" (click)="pick(s)">{{ s }}</button> }
          </div>
          <textarea #area name="reason" rows="3" maxlength="300" dir="auto" [(ngModel)]="reason" [placeholder]="'Motif (obligatoire)' | t" [attr.aria-label]="'Motif (obligatoire)' | t"></textarea>
        }
        <div class="rd-acts">
          <button type="button" class="btn btn-ghost" (click)="cancel.emit()">{{ 'Annuler' | t }}</button>
          <button type="submit" class="btn" [class.btn-primary]="!danger" [class.btn-danger]="danger" [disabled]="busy || !ready">{{ confirmLabel }}</button>
        </div>
      </div>
    </form>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .rd { width: 500px; max-width: 100%; }
    .rd-body { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
    .rd-body p { margin: 0; }
    .rd-lab { align-self: center; }
    textarea { width: 100%; resize: vertical; }
    .rd-acts { display: flex; justify-content: flex-end; gap: 8px; }
  `]
})
export class ReasonDialogComponent implements AfterViewInit {
  @Input({ required: true }) heading = '';
  @Input() hint = '';
  @Input({ required: true }) confirmLabel = '';
  @Input() suggestions: string[] = [];
  /** Durées au choix ; `days` : celle choisie au départ. */
  @Input() durations: Duration[] = [];
  @Input() days: number | null = null;
  @Input() askReason = true;
  @Input() danger = false;
  @Input() busy = false;
  @Output() confirmed = new EventEmitter<Decision>();
  @Output() cancel = new EventEmitter<void>();
  @ViewChild('area') private area?: ElementRef<HTMLTextAreaElement>;
  reason = '';

  ngAfterViewInit() { this.area?.nativeElement.focus(); }
  @HostListener('document:keydown.escape') escape() { this.cancel.emit(); }
  get ready() { return !this.askReason || !!this.reason.trim(); }
  pick(s: string) { this.reason = s; this.area?.nativeElement.focus(); }
  last(d: Duration) { this.days = d.days; }
  submit() { if (this.ready && !this.busy) this.confirmed.emit({ reason: this.reason.trim(), days: this.days }); }
}
