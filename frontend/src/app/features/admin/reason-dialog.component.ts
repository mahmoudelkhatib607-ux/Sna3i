import { AfterViewInit, Component, ElementRef, EventEmitter, HostListener, Input, Output, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Demande un motif avant une décision : avertir, suspendre, retirer une annonce. Textes déjà traduits par l'appelant. */
@Component({
  selector: 'app-reason-dialog',
  standalone: true,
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
        <div class="chip-row">
          @for (s of suggestions; track s) { <button type="button" class="chip" [class.active]="reason === s" (click)="pick(s)">{{ s }}</button> }
        </div>
        <textarea #area name="reason" rows="3" maxlength="300" dir="auto" [(ngModel)]="reason" [placeholder]="'Motif (obligatoire)' | t" [attr.aria-label]="'Motif (obligatoire)' | t"></textarea>
        <div class="rd-acts">
          <button type="button" class="btn btn-ghost" (click)="cancel.emit()">{{ 'Annuler' | t }}</button>
          <button type="submit" class="btn" [class.btn-primary]="!danger" [class.btn-danger]="danger" [disabled]="busy || !reason.trim()">{{ confirmLabel }}</button>
        </div>
      </div>
    </form>
  </div>
  `,
  styles: [`
    .rd { width: 500px; max-width: 100%; }
    .rd-body { padding: 16px; display: flex; flex-direction: column; gap: 12px; }
    .rd-body p { margin: 0; }
    textarea { width: 100%; resize: vertical; }
    .rd-acts { display: flex; justify-content: flex-end; gap: 8px; }
  `]
})
export class ReasonDialogComponent implements AfterViewInit {
  @Input({ required: true }) heading = '';
  @Input() hint = '';
  @Input({ required: true }) confirmLabel = '';
  @Input() suggestions: string[] = [];
  @Input() danger = false;
  @Input() busy = false;
  @Output() confirmed = new EventEmitter<string>();
  @Output() cancel = new EventEmitter<void>();
  @ViewChild('area') private area!: ElementRef<HTMLTextAreaElement>;
  reason = '';

  ngAfterViewInit() { this.area.nativeElement.focus(); }
  @HostListener('document:keydown.escape') escape() { this.cancel.emit(); }
  pick(s: string) { this.reason = s; this.area.nativeElement.focus(); }
  submit() { const r = this.reason.trim(); if (r && !this.busy) this.confirmed.emit(r); }
}
