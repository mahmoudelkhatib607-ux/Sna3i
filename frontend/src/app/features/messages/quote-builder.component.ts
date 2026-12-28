import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../../core/services/api.service';
import { Quote } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { num, t } from '../../core/i18n/i18n';

interface DraftLine { label: string; quantity: number | null; unit: string; unitPrice: number | null; }

/** Montant affiché à l'écran (« 1 234,5 DT », « 1.234,5 د.ت ») ; le PDF garde son propre format français. */
export function money(n: number): string {
  return num(Math.round(n * 100) / 100, { minimumFractionDigits: 0, maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ') + ' ' + t('DT');
}

/** Libellé affiché d'une unité (la valeur enregistrée reste le code : 'u', 'm²', 'jour'…). */
export function unitLabel(u: string | null | undefined): string {
  switch (u) {
    case 'u': return t('u');
    case 'm²': return t('m²');
    case 'ml': return t('ml');
    case 'm³': return t('m³');
    case 'h': return t('h');
    case 'jour': return t('jour');
    case 'forfait': return t('forfait');
    default: return u || '';
  }
}

/** Formulaire de devis de l'artisan : lignes quantité × prix unitaire HT, TVA, validité, acompte, conditions. */
@Component({
  selector: 'app-quote-builder',
  standalone: true,
  imports: [FormsModule, IconComponent, I18N],
  template: `
  <form class="qb" (ngSubmit)="send()" [attr.aria-label]="'Nouveau devis' | t">
    <div class="qb-head">
      <strong><app-icon name="quote" [size]="18" /> {{ 'Nouveau devis' | t }}</strong>
      <button type="button" class="icon-btn-plain qb-x" (click)="cancel.emit()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="18" /></button>
    </div>

    <label class="qb-lbl" for="qb-title">{{ 'Objet' | t }}</label>
    <input id="qb-title" name="title" [(ngModel)]="title" maxlength="120" [placeholder]="'Ex. : Peinture du salon (30 m²)' | t" dir="auto" required />

    <div class="qb-grid qb-grid-head" aria-hidden="true">
      <span>{{ 'Désignation' | t }}</span><span>{{ 'Qté' | t }}</span><span>{{ 'Unité' | t }}</span><span>{{ 'P.U. HT' | t }}</span><span class="r">{{ 'Montant' | t }}</span><span></span>
    </div>
    @for (l of lines; track $index; let i = $index) {
      <div class="qb-grid">
        <input [name]="'label' + i" [(ngModel)]="l.label" maxlength="200" [placeholder]="'Désignation' | t" [attr.aria-label]="'Désignation' | t" dir="auto" />
        <input [name]="'qty' + i" [(ngModel)]="l.quantity" type="number" min="0" step="0.5" [attr.aria-label]="'Quantité' | t" />
        <select [name]="'unit' + i" [(ngModel)]="l.unit" [attr.aria-label]="'Unité' | t">
          @for (u of units; track u) { <option [value]="u">{{ unitLabel(u) || '—' }}</option> }
        </select>
        <input [name]="'pu' + i" [(ngModel)]="l.unitPrice" type="number" min="0" step="1" [placeholder]="'DT' | t" [attr.aria-label]="'Prix unitaire HT' | t" />
        <span class="r qb-amt">{{ money(amount(l)) }}</span>
        <button type="button" class="icon-btn-plain" (click)="remove(i)" [disabled]="lines.length === 1" [attr.aria-label]="'Supprimer la ligne' | t"><app-icon name="trash" [size]="16" /></button>
      </div>
    }
    <button type="button" class="btn btn-flat btn-sm qb-add" (click)="add()" [disabled]="lines.length >= 40"><app-icon name="plus" [size]="16" /> {{ 'Ajouter une ligne' | t }}</button>

    <div class="qb-opts">
      <label>{{ 'TVA' | t }}
        <select name="vat" [(ngModel)]="vatRate">
          <option [ngValue]="0">{{ 'Non assujetti (0 %)' | t }}</option>
          <option [ngValue]="7">7 %</option>
          <option [ngValue]="13">13 %</option>
          <option [ngValue]="19">19 %</option>
        </select>
      </label>
      <label>{{ 'Validité' | t }}
        <select name="valid" [(ngModel)]="validDays">
          <option [ngValue]="15">{{ 15 | tn: '{n} jour' : '{n} jours' }}</option>
          <option [ngValue]="30">{{ 30 | tn: '{n} jour' : '{n} jours' }}</option>
          <option [ngValue]="60">{{ 60 | tn: '{n} jour' : '{n} jours' }}</option>
          <option [ngValue]="0">{{ 'Sans limite' | t }}</option>
        </select>
      </label>
      <label>{{ 'Acompte' | t }}
        <select name="deposit" [(ngModel)]="depositPercent">
          <option [ngValue]="0">{{ 'Aucun' | t }}</option>
          <option [ngValue]="20">20 %</option>
          <option [ngValue]="30">30 %</option>
          <option [ngValue]="50">50 %</option>
        </select>
      </label>
    </div>

    <label class="qb-lbl" for="qb-notes">{{ 'Conditions' | t }} <span class="muted">{{ '(facultatif)' | t }}</span></label>
    <textarea id="qb-notes" name="notes" [(ngModel)]="notes" maxlength="2000" rows="2" [placeholder]="'Délais, fournitures comprises, garantie…' | t" dir="auto"></textarea>

    <div class="qb-foot">
      <div class="qb-sum">
        @if (vatRate > 0) { <span>{{ 'HT {ht} · TVA {vat}' | t: { ht: money(subTotal), vat: money(vat) } }}</span> }
        <strong>{{ (vatRate > 0 ? 'Total TTC : {amount}' : 'Total : {amount}') | t: { amount: money(total) } }}</strong>
        @if (depositPercent > 0) { <span>{{ 'Acompte {pct} % : {amount}' | t: { pct: depositPercent, amount: money(total * depositPercent / 100) } }}</span> }
      </div>
      <div class="qb-btns">
        <button type="button" class="btn btn-ghost btn-sm" (click)="cancel.emit()">{{ 'Annuler' | t }}</button>
        <button type="submit" class="btn btn-primary btn-sm" [disabled]="busy || !valid">{{ (busy ? 'Envoi…' : 'Envoyer le devis') | t }}</button>
      </div>
    </div>
    @if (error) { <p class="error" role="alert">{{ error }}</p> }
  </form>
  `,
  styles: [`
    :host { display: block; border-top: 1px solid var(--line-soft); background: #F7F8FA; }
    .qb { padding: 10px 16px 12px; max-height: 58vh; overflow-y: auto; }
    .qb-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
    .qb-head strong { display: inline-flex; align-items: center; gap: 6px; }
    .qb-head app-icon { color: #E08A00; }
    .qb-lbl { margin: 8px 0 4px; }
    .qb-grid { display: grid; grid-template-columns: minmax(0, 1fr) 64px 84px 92px 96px 32px; gap: 6px; align-items: center; margin-top: 6px; }
    .qb-grid-head { font-size: 12px; font-weight: 600; color: var(--muted); margin-top: 10px; }
    .qb-grid input, .qb-grid select { height: 34px; padding: 0 8px; font-size: 14px; }
    .qb-grid select { padding-inline-end: 26px; background-position: right 4px center; }
    :host-context([dir=rtl]) .qb-grid select { background-position: left 4px center; }
    .qb-amt { font-size: 14px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .r { text-align: end; }
    .qb-add { margin-top: 6px; }
    .qb-opts { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
    .qb-opts label { flex: 1; min-width: 120px; margin: 0; font-size: 12px; color: var(--muted); }
    .qb-opts select { margin-top: 3px; height: 34px; padding-block: 0; padding-inline: 10px 32px; font-size: 14px; color: var(--ink); }
    textarea { min-height: 52px; font-size: 14px; }
    /* Totaux et bouton d'envoi toujours visibles en bas du panneau, même quand on fait défiler les lignes. */
    .qb-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; margin: 10px -16px -12px; flex-wrap: wrap;
      position: sticky; bottom: -12px; padding: 10px 16px 12px; background: #F7F8FA; border-top: 1px solid var(--line-soft); z-index: 1; }
    .qb-sum { display: flex; flex-direction: column; font-size: 13px; color: var(--muted); }
    .qb-sum strong { font-size: 16px; color: var(--blue); }
    .qb-btns { display: flex; gap: 8px; }
    @media (max-width: 640px) {
      .qb-grid { grid-template-columns: 64px 84px minmax(0, 1fr) auto 32px; padding-bottom: 6px; border-bottom: 1px solid var(--line-soft); }
      .qb-grid > :first-child { grid-column: 1 / -1; }
      .qb-grid-head { display: none; }
    }
  `]
})
export class QuoteBuilderComponent {
  @Input({ required: true }) conversationId!: string;
  @Output() created = new EventEmitter<Quote>();
  @Output() cancel = new EventEmitter<void>();

  private api = inject(ApiService);
  readonly units = ['', 'u', 'm²', 'ml', 'm³', 'h', 'jour', 'forfait'];
  title = '';
  lines: DraftLine[] = [{ label: '', quantity: 1, unit: '', unitPrice: null }];
  vatRate = 0;
  validDays = 30;
  depositPercent = 0;
  notes = '';
  busy = false;
  error = '';

  amount(l: DraftLine) { return Math.round((l.quantity ?? 0) * (l.unitPrice ?? 0) * 100) / 100; }
  get filled() { return this.lines.filter(l => l.label.trim() && this.amount(l) > 0); }
  get subTotal() { return this.filled.reduce((s, l) => s + this.amount(l), 0); }
  get vat() { return Math.round(this.subTotal * this.vatRate) / 100; }
  get total() { return this.subTotal + this.vat; }
  get valid() { return this.title.trim().length > 0 && this.filled.length > 0; }
  money = money;
  unitLabel = unitLabel;

  add() { this.lines = [...this.lines, { label: '', quantity: 1, unit: '', unitPrice: null }]; }
  remove(i: number) { this.lines = this.lines.filter((_, j) => j !== i); }

  send() {
    if (!this.valid || this.busy) return;
    this.busy = true;
    this.error = '';
    this.api.createQuote(this.conversationId, {
      title: this.title.trim(),
      lines: this.filled.map(l => ({ label: l.label.trim(), amount: this.amount(l), quantity: l.quantity ?? 1, unit: l.unit || null, unitPrice: l.unitPrice ?? 0 })),
      vatRate: this.vatRate, validDays: this.validDays, depositPercent: this.depositPercent,
      notes: this.notes.trim() || undefined
    }).subscribe({
      next: q => { this.busy = false; this.created.emit(q); },
      error: (e: HttpErrorResponse) => {
        this.busy = false;
        this.error = typeof e.error === 'string' && e.error ? t(e.error) : t('Le devis n’a pas pu être envoyé.');
      }
    });
  }
}
