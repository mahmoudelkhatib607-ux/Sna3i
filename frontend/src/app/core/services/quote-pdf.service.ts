import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { QuoteDocument } from '../models/models';

/** Montant en dinars, espaces simples (les polices PDF standard n'ont pas l'espace fine insécable). */
export function dt(n: number): string {
  const s = (Math.round(n * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  return s.replace(/[\u202f\u00a0]/g, ' ') + ' DT';
}

const STATUS: Record<number, string> = {
  0: 'En attente de réponse', 1: 'Accepté', 2: 'Refusé', 3: 'Travaux en cours', 4: 'Travaux terminés'
};

/**
 * Génère le PDF d'un devis (A4) dans le navigateur. jsPDF n'est chargé qu'au premier clic.
 * Les polices standard couvrent le français ; les caractères hors Latin-1 sont remplacés.
 */
@Injectable({ providedIn: 'root' })
export class QuotePdfService {
  private api = inject(ApiService);

  async download(quoteId: string) {
    const [doc, { jsPDF }, logo] = await Promise.all([
      firstValueFrom(this.api.quoteDocument(quoteId)), import('jspdf'), this.loadLogo()
    ]);
    const pdf = this.render(doc, new jsPDF({ unit: 'mm', format: 'a4' }), logo);
    pdf.save(`Devis-${doc.quote.reference ?? doc.quote.id.slice(0, 8)}.pdf`);
  }

  /** Le devis reste téléchargeable sans logo si l'image est inaccessible. */
  private async loadLogo(): Promise<Uint8Array | null> {
    try {
      const res = await fetch('icons/logo.png');
      return res.ok && res.headers.get('content-type')?.startsWith('image/') ? new Uint8Array(await res.arrayBuffer()) : null;
    } catch {
      return null;
    }
  }

  private render(d: QuoteDocument, pdf: import('jspdf').jsPDF, logo: Uint8Array | null) {
    const q = d.quote;
    const W = 210, M = 16, R = W - M;
    const BLUE: [number, number, number] = [8, 102, 255];
    const INK: [number, number, number] = [28, 30, 33];
    const MUTED: [number, number, number] = [101, 103, 107];
    const LINE: [number, number, number] = [218, 221, 225];
    const clean = (s: string | null | undefined) =>
      (s ?? '').replace(/[\u202f\u00a0]/g, ' ').replace(/[^\x00-\xFF\u2018\u2019\u201C\u201D\u2013\u2014\u2026\u20AC\u0152\u0153]/g, '?');
    const date = (iso?: string | null) => iso ? new Date(iso).toLocaleDateString('fr-FR', { timeZone: 'Africa/Tunis' }) : '';
    const text = (s: string, x: number, y: number, o: { size?: number; bold?: boolean; color?: [number, number, number]; align?: 'left' | 'right' | 'center' } = {}) => {
      pdf.setFont('helvetica', o.bold ? 'bold' : 'normal');
      pdf.setFontSize(o.size ?? 10);
      pdf.setTextColor(...(o.color ?? INK));
      pdf.text(clean(s), x, y, { align: o.align ?? 'left' });
    };

    // ---- En-tête ----
    if (logo) pdf.addImage(logo, 'PNG', M, 12, 15, 15, undefined, 'FAST');
    text('YedPro', logo ? M + 18 : M, 21.5, { size: 15, bold: true, color: BLUE });
    text('DEVIS', R, 20, { size: 22, bold: true, align: 'right' });
    text(`N° ${q.reference ?? '-'}`, R, 26.5, { size: 10, color: MUTED, align: 'right' });
    text(q.version > 1 ? `Version ${q.version}, émise le ${date(q.revisedAt)}` : `Émis le ${date(q.createdAt)}`, R, 31.5, { size: 10, color: MUTED, align: 'right' });
    if (q.validUntil) text(`Valable jusqu'au ${date(q.validUntil)}`, R, 36.5, { size: 10, color: MUTED, align: 'right' });

    // ---- Parties ----
    let y = 48;
    const box = (x: number, title: string, lines: string[]) => {
      pdf.setDrawColor(...LINE);
      pdf.roundedRect(x, y, 86, 34, 2, 2, 'S');
      text(title, x + 4, y + 6.5, { size: 8.5, bold: true, color: MUTED });
      lines.filter(Boolean).slice(0, 4).forEach((l, i) => text(l, x + 4, y + 13 + i * 5.2, { size: i === 0 ? 11 : 9.5, bold: i === 0 }));
    };
    box(M, 'ARTISAN', [
      d.artisanName + (d.artisanVerified ? '  (vérifié)' : ''),
      d.artisanTrades.join(', '),
      [d.artisanCity, d.artisanPhone].filter(Boolean).join(' · '),
      d.artisanEmail ?? ''
    ]);
    box(R - 86, 'CLIENT', [d.clientName, d.clientCity ?? '']);

    // ---- Objet ----
    y += 44;
    text('Objet :', M, y, { size: 11, bold: true });
    text(q.title, M + 15, y, { size: 11 });

    // ---- Lignes ----
    y += 7;
    const cols = { label: M + 2, qty: 128, unit: 132, pu: 165, amount: R - 2 };
    const header = () => {
      pdf.setFillColor(240, 242, 245);
      pdf.rect(M, y, R - M, 8, 'F');
      text('Désignation', cols.label, y + 5.4, { size: 9, bold: true, color: MUTED });
      text('Qté', cols.qty, y + 5.4, { size: 9, bold: true, color: MUTED, align: 'right' });
      text('Unité', cols.unit, y + 5.4, { size: 9, bold: true, color: MUTED });
      text('P.U. HT', cols.pu, y + 5.4, { size: 9, bold: true, color: MUTED, align: 'right' });
      text('Montant HT', cols.amount, y + 5.4, { size: 9, bold: true, color: MUTED, align: 'right' });
      y += 8;
    };
    header();
    for (const l of q.lines) {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(10);
      const wrapped: string[] = pdf.splitTextToSize(clean(l.label), cols.qty - cols.label - 14);
      const h = Math.max(8, wrapped.length * 4.6 + 3.4);
      if (y + h > 262) { pdf.addPage(); y = 20; header(); }
      pdf.setTextColor(...INK);
      pdf.text(wrapped, cols.label, y + 5.4);
      const qty = l.quantity ?? 1;
      text(qty.toLocaleString('fr-FR').replace(/[\u202f\u00a0]/g, ' '), cols.qty, y + 5.4, { align: 'right' });
      text(l.unit ?? '', cols.unit, y + 5.4);
      text(dt(l.unitPrice ?? l.amount), cols.pu, y + 5.4, { align: 'right' });
      text(dt(l.amount), cols.amount, y + 5.4, { align: 'right' });
      y += h;
      pdf.setDrawColor(...LINE);
      pdf.line(M, y, R, y);
    }

    // ---- Totaux ----
    if (y + 40 > 270) { pdf.addPage(); y = 20; }
    y += 6;
    const tx = 120;
    const row = (label: string, value: string, bold = false) => {
      text(label, tx, y, { size: bold ? 11.5 : 10, bold, color: bold ? INK : MUTED });
      text(value, R - 2, y, { size: bold ? 11.5 : 10, bold, align: 'right' });
      y += bold ? 7 : 6;
    };
    row('Sous-total HT', dt(q.subTotal));
    row(q.vatRate > 0 ? `TVA ${q.vatRate} %` : 'TVA', q.vatRate > 0 ? dt(q.vatAmount) : 'Non applicable');
    pdf.setDrawColor(...LINE);
    pdf.line(tx, y - 3.5, R, y - 3.5);
    y += 1;
    row(q.vatRate > 0 ? 'Total TTC' : 'Total', dt(q.total), true);
    if (q.depositPercent > 0) row(`Acompte à la commande (${q.depositPercent} %)`, dt(q.depositAmount));

    // ---- Statut et conditions ----
    let ly = y - (q.depositPercent > 0 ? 26 : 20);
    text('Statut', M, ly, { size: 9, bold: true, color: MUTED });
    const when = q.status === 4 ? q.completedAt : q.status === 3 ? q.startedAt : q.respondedAt;
    text(STATUS[q.status] + (when ? ` le ${date(when)}` : '') + (q.isExpired ? ' (expiré)' : ''), M, ly + 5.5, { size: 10 });

    y += 6;
    if (q.notes) {
      if (y + 20 > 262) { pdf.addPage(); y = 20; }
      text('Conditions et remarques', M, y, { size: 10, bold: true });
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(9.5);
      pdf.setTextColor(...INK);
      const notes: string[] = pdf.splitTextToSize(clean(q.notes), R - M);
      pdf.text(notes, M, y + 6);
      y += 6 + notes.length * 4.5 + 4;
    }

    // ---- Bon pour accord ----
    if (y + 30 > 275) { pdf.addPage(); y = 20; }
    pdf.setDrawColor(...LINE);
    pdf.roundedRect(R - 86, y, 86, 28, 2, 2, 'S');
    text('Bon pour accord', R - 82, y + 6.5, { size: 9.5, bold: true });
    text('Date et signature du client', R - 82, y + 11.5, { size: 8.5, color: MUTED });

    // ---- Pied de page ----
    const pages = pdf.getNumberOfPages();
    for (let i = 1; i <= pages; i++) {
      pdf.setPage(i);
      pdf.setDrawColor(...LINE);
      pdf.line(M, 284, R, 284);
      text(`Devis établi via YedPro le ${date(new Date().toISOString())}`, M, 289, { size: 8, color: MUTED });
      text(`Page ${i} / ${pages}`, R, 289, { size: 8, color: MUTED, align: 'right' });
    }
    return pdf;
  }
}
