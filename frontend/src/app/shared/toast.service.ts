import { Component, Injectable, inject, signal } from '@angular/core';

export interface Toast { id: number; text: string; action?: { label: string; run: () => void }; }

/** Petits messages de confirmation en bas à gauche (« Lien copié », « Publication masquée — Annuler »). */
@Injectable({ providedIn: 'root' })
export class ToastService {
  readonly items = signal<Toast[]>([]);
  private seq = 0;

  show(text: string, action?: Toast['action'], ms = 4500) {
    const t: Toast = { id: ++this.seq, text, action };
    this.items.update(l => [...l.slice(-2), t]);
    setTimeout(() => this.dismiss(t.id), ms);
  }

  dismiss(id: number) { this.items.update(l => l.filter(t => t.id !== id)); }
}

@Component({
  selector: 'app-toasts',
  standalone: true,
  template: `
    <div class="toasts" aria-live="polite">
      @for (t of toast.items(); track t.id) {
        <div class="toast">
          <span>{{ t.text }}</span>
          @if (t.action; as a) { <button (click)="a.run(); toast.dismiss(t.id)">{{ a.label }}</button> }
          <button class="x" (click)="toast.dismiss(t.id)" aria-label="Fermer">×</button>
        </div>
      }
    </div>
  `,
  styles: [`
    .toasts { position: fixed; left: 16px; bottom: 16px; z-index: 1200; display: flex; flex-direction: column; gap: 8px; }
    .toast {
      display: flex; align-items: center; gap: 12px; background: #fff; color: var(--ink);
      border-radius: 8px; padding: 12px 12px 12px 16px; font-size: 15px; min-width: 260px; max-width: 420px;
      box-shadow: 0 12px 28px rgba(0,0,0,.2), 0 2px 4px rgba(0,0,0,.1); animation: modal-pop .15s ease;
    }
    .toast span { flex: 1; }
    .toast button { border: none; background: none; color: var(--blue); font-weight: 600; cursor: pointer; font-size: 15px; padding: 4px 6px; border-radius: 6px; }
    .toast button:hover { background: var(--hover); }
    .toast .x { color: var(--muted); font-size: 20px; line-height: 1; }
  `]
})
export class ToastsComponent {
  toast = inject(ToastService);
}
