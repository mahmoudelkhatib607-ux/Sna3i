import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../../core/services/api.service';
import { dt } from '../../core/services/quote-pdf.service';
import { Quote } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';

interface DraftLine { label: string; quantity: number | null; unit: string; unitPrice: number | null; }

/** Formulaire de devis de l'artisan : lignes quantité × prix unitaire HT, TVA, validité, acompte, conditions. */
@Component({
  selector: 'app-quote-builder',
  standalone: true,
  imports: [FormsModule, IconComponent],
  template: `
  <form class="qb" (ngSubmit)="send()" aria-label="Nouveau devis">
    <div class="qb-head">
      <strong><app-icon name="quote" [size]="18" /> Nouveau devis</strong>
      <button type="button" class="icon-btn-plain qb-x" (click)="cancel.emit()" aria-label="Fermer"><app-icon name="close" [size]="18" /></button>
    </div>

    <label class="qb-lbl" for="qb-title">Objet</label>
    <input id="qb-title" name="title" [(ngModel)]="title" maxlength="120" placeholder="Ex. : Peinture du salon (30 m²)" required />

    <div class="qb-grid qb-grid-head" aria-hidden="true">
      <span>Désignation</span><span>Qté</span><span>Unité</span><span>P.U. HT</span><span class="r">Montant</span><span></span>
    </div>
    @for (l of lines; track $index; let i = $index) {
      <div class="qb-grid">
        <input [name]="'label' + i" [(ngModel)]="l.label" maxlength="200" placeholder="Désignation" aria-label="Désignation" />
        <input [name]="'qty' + i" [(ngModel)]="l.quantity" type="number" min="0" step="0.5" aria-label="Quantité" />
        <select [name]="'unit' + i" [(ngModel)]="l.unit" aria-label="Unité">
          @for (u of units; track u) { <option [value]="u">{{ u || '—' }}</option> }
        </select>
        <input [name]="'pu' + i" [(ngModel)]="l.unitPrice" type="number" min="0" step="1" placeholder="DT" aria-label="Prix unitaire HT" />
        <span class="r qb-amt">{{ money(amount(l)) }}</span>
        <button type="button" class="icon-btn-plain" (click)="remove(i)" [disabled]="lines.length === 1" aria-label="Supprimer la ligne"><app-icon name="trash" [size]="16" /></button>
      </div>
    }
    <button type="button" class="btn btn-flat btn-sm qb-add" (click)="add()" [disabled]="lines.length >= 40"><app-icon name="plus" [size]="16" /> Ajouter une ligne</button>

    <div class="qb-opts">
      <label>TVA
        <select name="vat" [(ngModel)]="vatRate">
          <option [ngValue]="0">Non assujetti (0 %)</option>
          <option [ngValue]="7">7 %</option>
          <option [ngValue]="13">13 %</option>
          <option [ngValue]="19">19 %</option>
        </select>
      </label>
      <label>Validité
        <select name="valid" [(ngModel)]="validDays">
          <option [ngValue]="15">15 jours</option>
          <option [ngValue]="30">30 jours</option>
          <option [ngValue]="60">60 jours</option>
          <option [ngValue]="0">Sans limite</option>
        </select>
      </label>
      <label>Acompte
        <select name="deposit" [(ngModel)]="depositPercent">
          <option [ngValue]="0">Aucun</option>
          <option [ngValue]="20">20 %</option>
          <option [ngValue]="30">30 %</option>
          <option [ngValue]="50">50 %</option>
        </select>
      </label>
    </div>

    <label class="qb-lbl" for="qb-notes">Conditions <span class="muted">(facultatif)</span></label>
    <textarea id="qb-notes" name="notes" [(ngModel)]="notes" maxlength="2000" rows="2" placeholder="Délais, fournitures comprises, garantie…"></textarea>

    <div class="qb-foot">
      <div class="qb-sum">
        @if (vatRate > 0) { <span>HT {{ money(subTotal) }} · TVA {{ money(vat) }}</span> }
        <strong>{{ vatRate > 0 ? 'Total TTC' : 'Total' }} : {{ money(total) }}</strong>
        @if (depositPercent > 0) { <span>Acompte {{ depositPercent }} % : {{ money(total * depositPercent / 100) }}</span> }
      </div>
      <div class="qb-btns">
        <button type="button" class="btn btn-ghost btn-sm" (click)="cancel.emit()">Annuler</button>
        <button type="submit" class="btn btn-primary btn-sm" [disabled]="busy || !valid">{{ busy ? 'Envoi…' : 'Envoyer le devis' }}</button>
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
    .qb-grid select { padding-right: 26px; background-position: right 4px center; }
    .qb-amt { font-size: 14px; font-variant-numeric: tabular-nums; white-space: nowrap; }
    .r { text-align: right; }
    .qb-add { margin-top: 6px; }
    .qb-opts { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; }
    .qb-opts label { flex: 1; min-width: 120px; margin: 0; font-size: 12px; color: var(--muted); }
    .qb-opts select { margin-top: 3px; height: 34px; padding: 0 32px 0 10px; font-size: 14px; color: var(--ink); }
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
  money(n: number) { return dt(n); }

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
        this.error = typeof e.error === 'string' && e.error ? e.error : 'Le devis n’a pas pu être envoyé.';
      }
    });
  }
}
