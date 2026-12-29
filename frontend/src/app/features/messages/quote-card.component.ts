import { ChangeDetectionStrategy, ChangeDetectorRef, Component, EventEmitter, Input, OnChanges, Output, SimpleChanges, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { ApiService } from '../../core/services/api.service';
import { QuotePdfService } from '../../core/services/quote-pdf.service';
import { Quote, QuoteRevision, QuoteStatus } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { num, t } from '../../core/i18n/i18n';
import { money, unitLabel } from './quote-builder.component';
import { apiError } from '../../core/http/api-error';

/** Libellés traduits à l'affichage (pas au chargement du module : le dictionnaire n'est pas encore là). */
const STATUS: Record<QuoteStatus, { label: () => string; cls: string }> = {
  0: { label: () => t('En attente'), cls: 'pending' },
  1: { label: () => t('Accepté'), cls: 'ok' },
  2: { label: () => t('Refusé'), cls: 'ko' },
  3: { label: () => t('Travaux en cours'), cls: 'progress' },
  4: { label: () => t('Terminé'), cls: 'ok' },
  5: { label: () => t('Annulé'), cls: 'expired' }
};

/** Carte d'un devis dans la discussion : détail, réponse du client, modification par l'artisan, avancement des travaux, PDF. */
@Component({
  selector: 'app-quote-card',
  standalone: true,
  imports: [DatePipe, RouterLink, IconComponent, I18N],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
  @let q = quote;
  <article class="qc" [attr.aria-label]="'Devis {ref} — {title}' | t: { ref: q.reference ?? '', title: q.title }">
    <header class="qc-head">
      <span class="qc-ic"><app-icon name="quote" [size]="18" /></span>
      <span class="qc-ref">{{ 'Devis {ref}' | t: { ref: q.reference } }}</span>
      <span class="qc-status" [class]="'qc-status ' + statusCls">{{ statusLabel }}</span>
    </header>
    <h4 class="qc-title" dir="auto">{{ q.title }}</h4>
    @if (q.version > 1) {
      <p class="qc-version"><app-icon name="edit" [size]="13" /> {{ 'Version {n}, modifiée le {date}' | t: { n: q.version, date: (q.revisedAt | date:'d MMM, HH:mm') } }}</p>
    }

    <div class="qc-lines">
      @for (l of q.lines; track $index) {
        <div class="qc-line">
          <span class="qc-label" dir="auto">
            {{ l.label }}
            @if ((l.quantity ?? 1) !== 1 || l.unit) {
              <small>{{ num(l.quantity ?? 1) }} {{ unitLabel(l.unit) }} × {{ money(l.unitPrice ?? l.amount) }}</small>
            }
          </span>
          <span class="qc-amt">{{ money(l.amount) }}</span>
        </div>
      }
    </div>

    <div class="qc-totals">
      @if (q.vatRate > 0) {
        <div><span>{{ 'Sous-total HT' | t }}</span><span>{{ money(q.subTotal) }}</span></div>
        <div><span>{{ 'TVA {rate} %' | t: { rate: q.vatRate } }}</span><span>{{ money(q.vatAmount) }}</span></div>
      }
      <div class="qc-total"><span>{{ (q.vatRate > 0 ? 'Total TTC' : 'Total') | t }}</span><span>{{ money(q.total) }}</span></div>
      @if (q.depositPercent > 0) {
        <div class="qc-deposit"><span>{{ 'Acompte à la commande ({pct} %)' | t: { pct: q.depositPercent } }}</span><span>{{ money(q.depositAmount) }}</span></div>
      }
    </div>

    @if (q.notes) {
      <p class="qc-notes" [class.open]="notesOpen" dir="auto">{{ q.notes }}</p>
      @if (q.notes.length > 120) {
        <button class="qc-more" (click)="notesOpen = !notesOpen">{{ (notesOpen ? 'Voir moins' : 'Voir plus') | t }}</button>
      }
    }

    @if (q.status === 1 || q.status === 3 || q.status === 4) {
      <ol class="qc-steps" [attr.aria-label]="'Avancement' | t">
        <li [class.done]="q.status >= 1">{{ 'Accepté' | t }}</li>
        <li [class.done]="q.status >= 3">{{ 'Travaux en cours' | t }}</li>
        <li [class.done]="q.status === 4">{{ 'Terminé' | t }}</li>
      </ol>
    }

    <div class="qc-meta">
      @if (q.status === 0 && q.validUntil) {
        @if (q.isExpired) {
          <span class="qc-expired"><app-icon name="hourglass" [size]="14" /> {{ 'Expiré depuis le {date}' | t: { date: (q.validUntil | date:'d MMM y') } }}</span>
        } @else {
          <span><app-icon name="hourglass" [size]="14" /> {{ 'Valable jusqu’au {date}' | t: { date: (q.validUntil | date:'d MMM y') } }}</span>
        }
      }
      @if (q.status === 4 && q.completedAt) { <span><app-icon name="checkCircle" [size]="14" /> {{ 'Terminé le {date}' | t: { date: (q.completedAt | date:'d MMM y') } }}</span> }
    </div>

    @if (q.version > 1) {
      <button class="qc-more" (click)="toggleHistory()" [attr.aria-expanded]="historyOpen">{{ (historyOpen ? 'Masquer les versions précédentes' : 'Voir les versions précédentes') | t }}</button>
      @if (historyOpen) {
        @for (r of revisions; track r.version) {
          <section class="qc-old">
            <strong>{{ 'Version {n} du {date}' | t: { n: r.version, date: (r.issuedAt | date:'d MMM y') } }}</strong>
            <span dir="auto">{{ r.title }}</span>
            @for (l of r.lines; track $index) {
              <div class="qc-line"><span class="qc-label" dir="auto">{{ l.label }}</span><span class="qc-amt">{{ money(l.amount) }}</span></div>
            }
            @if (r.vatRate > 0) { <div class="qc-line"><span>{{ 'TVA {rate} %' | t: { rate: r.vatRate } }}</span><span class="qc-amt">{{ money(r.total - r.subTotal) }}</span></div> }
            <div class="qc-line qc-old-total"><span>{{ (r.vatRate > 0 ? 'Total TTC' : 'Total') | t }}</span><span class="qc-amt">{{ money(r.total) }}</span></div>
            @if (r.depositPercent > 0) { <span>{{ 'Acompte {pct} % : {amount}' | t: { pct: r.depositPercent, amount: money(r.total * r.depositPercent / 100) } }}</span> }
            @if (r.notes) { <span class="qc-old-notes" dir="auto">{{ r.notes }}</span> }
          </section>
        }
      }
    }

    @if (error) { <p class="qc-error" role="alert">{{ error }}</p> }

    <div class="qc-actions">
      @if (q.status === 0 && !iAmArtisan && !q.isExpired) {
        @if (confirmAccept) {
          <button class="btn btn-primary btn-sm" [disabled]="busy" (click)="respond(true)">{{ 'Confirmer' | t }} · {{ money(q.total) }}</button>
          <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="confirmAccept = false">{{ 'Annuler' | t }}</button>
        } @else {
          <button class="btn btn-primary btn-sm" [disabled]="busy" (click)="confirmAccept = true">{{ 'Accepter' | t }}</button>
          <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="respond(false)">{{ 'Refuser' | t }}</button>
        }
      }
      @if (iAmArtisan && q.status === 0) {
        @if (confirmCancel) {
          <button class="btn btn-danger btn-sm" [disabled]="busy" (click)="cancel()">{{ 'Confirmer l’annulation' | t }}</button>
          <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="confirmCancel = false">{{ 'Garder le devis' | t }}</button>
        } @else {
          <button class="btn btn-secondary btn-sm" [disabled]="busy" (click)="edit.emit(q)"><app-icon name="edit" [size]="15" /> {{ 'Modifier' | t }}</button>
          <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="confirmCancel = true">{{ 'Annuler le devis' | t }}</button>
        }
      }
      @if (iAmArtisan && q.status === 1) {
        <button class="btn btn-primary btn-sm" [disabled]="busy" (click)="progress(3)"><app-icon name="wrench" [size]="15" /> {{ 'Démarrer les travaux' | t }}</button>
      }
      @if (iAmArtisan && (q.status === 1 || q.status === 3)) {
        <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="progress(4)"><app-icon name="check" [size]="15" /> {{ 'Travaux terminés' | t }}</button>
      }
      @if (!iAmArtisan && q.status === 4) {
        <a class="btn btn-primary btn-sm" [routerLink]="['/artisans', q.artisanId]" [queryParams]="{ avis: 1 }"><app-icon name="star" [size]="15" /> {{ 'Laisser un avis' | t }}</a>
      }
      <button class="btn btn-ghost btn-sm qc-pdf" [disabled]="pdfBusy" (click)="pdf()" [title]="'Télécharger le devis en PDF' | t">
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
    .qc-version { display: flex; align-items: center; gap: 4px; margin: 0 0 6px; font-size: 12.5px; color: #0753D1; }
    .qc-old { display: flex; flex-direction: column; gap: 2px; margin-top: 6px; padding: 8px 10px; border-radius: 8px; background: #F7F8FA; color: var(--muted); font-size: 13px; }
    .qc-old .qc-line { font-size: 13px; padding: 1px 0; }
    .qc-old-total { font-weight: 700; }
    .qc-old-notes { white-space: pre-line; }
    .qc-line { display: flex; justify-content: space-between; gap: 12px; font-size: 14px; padding: 4px 0; }
    :host-context([dir=rtl]) .qc-label small { direction: rtl; }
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
    .qc-steps li + li::after { content: ''; position: absolute; top: 6px; inset-inline-end: 50%; width: 100%; height: 3px; background: #CED0D4; }
    .qc-steps li.done { color: #1E7B34; font-weight: 600; }
    .qc-steps li.done::before, .qc-steps li.done::after { background: #31A24C; }
    .qc-meta { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 8px; font-size: 12.5px; color: var(--muted); }
    .qc-meta span { display: inline-flex; align-items: center; gap: 4px; }
    .qc-expired { color: #C4122F; }
    .qc-error { color: #C4122F; font-size: 13px; margin: 8px 0 0; }
    .qc-actions { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
    .qc-actions .btn { display: inline-flex; align-items: center; gap: 4px; }
    .qc-pdf { margin-inline-start: auto; }
  `]
})
export class QuoteCardComponent implements OnChanges {
  @Input({ required: true }) quote!: Quote;
  /** Je suis l'artisan de la conversation (avancement) ; sinon le client (acceptation, avis). */
  @Input() iAmArtisan = false;
  /** L'artisan veut modifier ce devis. */
  @Output() edit = new EventEmitter<Quote>();
  /** Le devis affiché n'est plus à jour : à recharger. */
  @Output() stale = new EventEmitter<void>();

  private api = inject(ApiService);
  private pdfs = inject(QuotePdfService);
  private toast = inject(ToastService);
  private cdr = inject(ChangeDetectorRef);
  busy = false;
  pdfBusy = false;
  confirmAccept = false;
  confirmCancel = false;
  historyOpen = false;
  revisions: QuoteRevision[] = [];
  notesOpen = false;
  error = '';

  get statusLabel() { return this.quote.status === 0 && this.quote.isExpired ? t('Expiré') : STATUS[this.quote.status].label(); }
  get statusCls() { return this.quote.status === 0 && this.quote.isExpired ? 'expired' : STATUS[this.quote.status].cls; }
  money = money;
  unitLabel = unitLabel;
  num(n: number) { return num(n); }

  ngOnChanges(c: SimpleChanges) {
    const before = c['quote']?.previousValue as Quote | undefined;
    if (!before || (before.version === this.quote.version && before.status === this.quote.status)) return;
    // Contenu ou statut changé sous les yeux de la personne : elle doit relire avant de confirmer.
    this.confirmAccept = this.confirmCancel = this.historyOpen = false;
    this.revisions = [];
  }

  toggleHistory() {
    this.historyOpen = !this.historyOpen;
    if (!this.historyOpen || this.revisions.length) return;
    this.api.quoteRevisions(this.quote.id).subscribe({
      next: r => { this.revisions = r; this.cdr.markForCheck(); },
      error: () => { this.historyOpen = false; this.cdr.markForCheck(); }
    });
  }

  cancel() {
    this.run(this.api.cancelQuote(this.quote.id), () => {
      this.quote.status = 5;
      this.toast.show(t('Devis annulé. Le client est prévenu.'));
    });
  }

  respond(accept: boolean) {
    this.run(this.api.respondQuote(this.quote.id, accept, this.quote.version), () => {
      this.quote.status = accept ? 1 : 2;
      this.quote.respondedAt = new Date().toISOString();
      this.toast.show(accept ? t('Devis accepté. L’artisan est prévenu.') : t('Devis refusé.'));
    });
  }

  progress(status: 3 | 4) {
    this.run(this.api.quoteProgress(this.quote.id, status), () => {
      this.quote.status = status;
      const now = new Date().toISOString();
      if (status === 3) this.quote.startedAt = now; else this.quote.completedAt = now;
      this.toast.show(status === 3 ? t('Travaux démarrés. Le client est prévenu.') : t('Travaux terminés. Le client est invité à laisser un avis.'));
    });
  }

  async pdf() {
    this.pdfBusy = true;
    try { await this.pdfs.download(this.quote.id); }
    catch { this.toast.show(t('Le PDF n’a pas pu être généré. Réessayez.')); }
    finally { this.pdfBusy = false; this.cdr.markForCheck(); }
  }

  private run(obs: import('rxjs').Observable<unknown>, done: () => void) {
    this.busy = true;
    this.error = '';
    obs.subscribe({
      next: () => { this.busy = false; this.confirmAccept = this.confirmCancel = false; done(); this.cdr.markForCheck(); },
      error: (e: HttpErrorResponse) => {
        this.busy = false;
        this.confirmAccept = this.confirmCancel = false;
        this.error = apiError(e, t('Action impossible. Réessayez.'));
        if (e.status === 409 || e.status === 400) this.stale.emit();
        this.cdr.markForCheck();
      }
    });
  }
}
