import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../../core/services/api.service';
import { QuotePdfService, dt } from '../../core/services/quote-pdf.service';
import { Quote, QuoteStatus } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';

const STATUS: Record<QuoteStatus, { label: string; cls: string }> = {
  0: { label: 'En attente', cls: 'pending' },
  1: { label: 'Accepté', cls: 'ok' },
  2: { label: 'Refusé', cls: 'ko' },
  3: { label: 'Travaux en cours', cls: 'progress' },
  4: { label: 'Terminé', cls: 'ok' }
};

/** Carte d'un devis dans la discussion : détail, acceptation, avancement des travaux, PDF. */
@Component({
  selector: 'app-quote-card',
  standalone: true,
  imports: [DatePipe, RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
  @let q = quote;
  <article class="qc" [attr.aria-label]="'Devis ' + (q.reference ?? '') + ' — ' + q.title">
    <header class="qc-head">
      <span class="qc-ic"><app-icon name="quote" [size]="18" /></span>
      <span class="qc-ref">Devis {{ q.reference }}</span>
      <span class="qc-status" [class]="'qc-status ' + statusCls">{{ statusLabel }}</span>
    </header>
    <h4 class="qc-title">{{ q.title }}</h4>

    <div class="qc-lines">
      @for (l of q.lines; track $index) {
        <div class="qc-line">
          <span class="qc-label">
            {{ l.label }}
            @if ((l.quantity ?? 1) !== 1 || l.unit) {
              <small>{{ num(l.quantity ?? 1) }} {{ l.unit || '' }} × {{ money(l.unitPrice ?? l.amount) }}</small>
            }
          </span>
          <span class="qc-amt">{{ money(l.amount) }}</span>
        </div>
      }
    </div>

    <div class="qc-totals">
      @if (q.vatRate > 0) {
        <div><span>Sous-total HT</span><span>{{ money(q.subTotal) }}</span></div>
        <div><span>TVA {{ q.vatRate }} %</span><span>{{ money(q.vatAmount) }}</span></div>
      }
      <div class="qc-total"><span>{{ q.vatRate > 0 ? 'Total TTC' : 'Total' }}</span><span>{{ money(q.total) }}</span></div>
      @if (q.depositPercent > 0) {
        <div class="qc-deposit"><span>Acompte à la commande ({{ q.depositPercent }} %)</span><span>{{ money(q.depositAmount) }}</span></div>
      }
    </div>

    @if (q.notes) {
      <p class="qc-notes" [class.open]="notesOpen">{{ q.notes }}</p>
      @if (q.notes.length > 120) {
        <button class="qc-more" (click)="notesOpen = !notesOpen">{{ notesOpen ? 'Voir moins' : 'Voir plus' }}</button>
      }
    }

    @if (q.status >= 1 && q.status !== 2) {
      <ol class="qc-steps" aria-label="Avancement">
        <li [class.done]="q.status >= 1">Accepté</li>
        <li [class.done]="q.status >= 3">Travaux en cours</li>
        <li [class.done]="q.status === 4">Terminé</li>
      </ol>
    }

    <div class="qc-meta">
      @if (q.status === 0 && q.validUntil) {
        @if (q.isExpired) {
          <span class="qc-expired"><app-icon name="hourglass" [size]="14" /> Expiré depuis le {{ q.validUntil | date:'d MMM y' }}</span>
        } @else {
          <span><app-icon name="hourglass" [size]="14" /> Valable jusqu’au {{ q.validUntil | date:'d MMM y' }}</span>
        }
      }
      @if (q.status === 4 && q.completedAt) { <span><app-icon name="checkCircle" [size]="14" /> Terminé le {{ q.completedAt | date:'d MMM y' }}</span> }
    </div>

    @if (error) { <p class="qc-error" role="alert">{{ error }}</p> }

    <div class="qc-actions">
      @if (q.status === 0 && !iAmArtisan && !q.isExpired) {
        @if (confirmAccept) {
          <button class="btn btn-primary btn-sm" [disabled]="busy" (click)="respond(true)">Confirmer · {{ money(q.total) }}</button>
          <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="confirmAccept = false">Annuler</button>
        } @else {
          <button class="btn btn-primary btn-sm" [disabled]="busy" (click)="confirmAccept = true">Accepter</button>
          <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="respond(false)">Refuser</button>
        }
      }
      @if (iAmArtisan && q.status === 1) {
        <button class="btn btn-primary btn-sm" [disabled]="busy" (click)="progress(3)"><app-icon name="wrench" [size]="15" /> Démarrer les travaux</button>
      }
      @if (iAmArtisan && (q.status === 1 || q.status === 3)) {
        <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="progress(4)"><app-icon name="check" [size]="15" /> Travaux terminés</button>
      }
      @if (!iAmArtisan && q.status === 4) {
        <a class="btn btn-primary btn-sm" [routerLink]="['/artisans', q.artisanId]" [queryParams]="{ avis: 1 }"><app-icon name="star" [size]="15" /> Laisser un avis</a>
      }
      <button class="btn btn-ghost btn-sm qc-pdf" [disabled]="pdfBusy" (click)="pdf()" title="Télécharger le devis en PDF">
        <app-icon name="download" [size]="15" /> {{ pdfBusy ? 'PDF…' : 'PDF' }}
      </button>
    </div>
  </article>
  `,
  styles: [`
    :host { display: block; align-self: center; width: min(380px, 92%); margin: 10px 0; }
    .qc { background: #fff; border-radius: 12px; padding: 12px 14px; box-shadow: 0 1px 3px rgba(0,0,0,.15); }
    .qc-head { display: flex; align-items: center; gap: 8px; }
    .qc-ic { width: 28px; height: 28px; border-radius: 50%; background: #FFF4DF; color: #E08A00; display: inline-flex; align-items: center; justify-content: center; }
    .qc-ref { font-size: 13px; color: var(--muted); font-weight: 600; flex: 1; }
    .qc-status { font-size: 12px; font-weight: 700; padding: 3px 8px; border-radius: 10px; }
    .qc-status.pending { background: #F0F2F5; color: #65676B; }
    .qc-status.ok { background: #E3F4E8; color: #1E7B34; }
    .qc-status.ko { background: #FDE7EA; color: #C4122F; }
    .qc-status.progress { background: #E7F0FF; color: #0753D1; }
    .qc-status.expired { background: #F0F2F5; color: #8A8D91; }
    .qc-title { margin: 8px 0 6px; font-size: 16px; font-weight: 700; color: var(--ink); }
    .qc-line { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; padding: 4px 0; }
    .qc-label { display: flex; flex-direction: column; min-width: 0; }
    .qc-label small { color: var(--muted); font-size: 12px; }
    .qc-amt { white-space: nowrap; font-variant-numeric: tabular-nums; }
    .qc-totals { border-top: 1px solid var(--line-soft); margin-top: 6px; padding-top: 6px; font-size: 14px; }
    .qc-totals > div { display: flex; justify-content: space-between; padding: 2px 0; color: var(--muted); }
    .qc-totals > div span:last-child { font-variant-numeric: tabular-nums; }
    .qc-totals .qc-total { color: var(--blue); font-weight: 700; font-size: 16px; padding-top: 4px; }
    .qc-deposit { font-size: 13px; }
    .qc-notes { margin: 8px 0 0; font-size: 13px; color: var(--ink); background: #F7F8FA; border-radius: 8px; padding: 8px 10px;
      white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
    .qc-notes.open { display: block; }
    .qc-more { border: none; background: none; color: var(--muted); font-weight: 600; font-size: 13px; padding: 2px 0; cursor: pointer; }
    .qc-more:hover { text-decoration: underline; }
    .qc-steps { list-style: none; display: flex; gap: 0; margin: 10px 0 0; padding: 0; font-size: 12px; color: var(--muted); }
    .qc-steps li { flex: 1; position: relative; padding-top: 14px; text-align: center; }
    .qc-steps li::before { content: ''; position: absolute; top: 3px; left: 50%; transform: translateX(-50%); width: 9px; height: 9px; border-radius: 50%; background: #CED0D4; z-index: 1; }
    .qc-steps li + li::after { content: ''; position: absolute; top: 6px; right: 50%; width: 100%; height: 3px; background: #CED0D4; }
    .qc-steps li.done { color: #1E7B34; font-weight: 600; }
    .qc-steps li.done::before, .qc-steps li.done::after { background: #31A24C; }
    .qc-meta { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; font-size: 12.5px; color: var(--muted); }
    .qc-meta span { display: inline-flex; align-items: center; gap: 4px; }
    .qc-expired { color: #C4122F; }
    .qc-error { color: #C4122F; font-size: 13px; margin: 8px 0 0; }
    .qc-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .qc-actions .btn { display: inline-flex; align-items: center; gap: 4px; }
    .qc-pdf { margin-left: auto; }
  `]
})
export class QuoteCardComponent {
  @Input({ required: true }) quote!: Quote;
  /** Je suis l'artisan de la conversation (avancement) ; sinon le client (acceptation, avis). */
  @Input() iAmArtisan = false;

  private api = inject(ApiService);
  private pdfs = inject(QuotePdfService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  busy = false;
  pdfBusy = false;
  confirmAccept = false;
  notesOpen = false;
  error = '';

  get statusLabel() { return this.quote.status === 0 && this.quote.isExpired ? 'Expiré' : STATUS[this.quote.status].label; }
  get statusCls() { return this.quote.status === 0 && this.quote.isExpired ? 'expired' : STATUS[this.quote.status].cls; }
  money(n: number) { return dt(n); }
  num(n: number) { return n.toLocaleString('fr-FR'); }

  respond(accept: boolean) {
    this.run(this.api.respondQuote(this.quote.id, accept), () => {
      this.quote.status = accept ? 1 : 2;
      this.quote.respondedAt = new Date().toISOString();
      this.toast.show(accept ? 'Devis accepté. L’artisan est prévenu.' : 'Devis refusé.');
    });
  }

  progress(status: 3 | 4) {
    this.run(this.api.quoteProgress(this.quote.id, status), () => {
      this.quote.status = status;
      const now = new Date().toISOString();
      if (status === 3) this.quote.startedAt = now; else this.quote.completedAt = now;
      this.toast.show(status === 3 ? 'Travaux démarrés. Le client est prévenu.' : 'Travaux terminés. Le client est invité à laisser un avis.');
    });
  }

  async pdf() {
    this.pdfBusy = true;
    try { await this.pdfs.download(this.quote.id); }
    catch { this.toast.show('Le PDF n’a pas pu être généré. Réessayez.'); }
    finally { this.pdfBusy = false; this.cdr.markForCheck(); }
  }

  private run(obs: import('rxjs').Observable<unknown>, done: () => void) {
    this.busy = true;
    this.error = '';
    obs.subscribe({
      next: () => { this.busy = false; this.confirmAccept = false; done(); this.cdr.markForCheck(); },
      error: (e: HttpErrorResponse) => {
        this.busy = false;
        this.error = typeof e.error === 'string' && e.error ? e.error : 'Action impossible. Réessayez.';
        this.cdr.markForCheck();
      }
    });
  }
}
