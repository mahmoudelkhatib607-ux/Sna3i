import { DatePipe } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { SupportRequest } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { supportTopics } from './support-topics';

/** « Contacter YedPro » : demander de l'aide et lire les réponses. Sans connexion, on laisse son e-mail. */
@Component({
  selector: 'app-help',
  imports: [DatePipe, FormsModule, IconComponent, I18N],
  template: `
  <div class="hp">
    <h1 class="m-hide">{{ 'Contacter YedPro' | t }}</h1>
    @if (sent) {
      <section class="card done" role="status"><app-icon name="checkCircle" [size]="40" />
        <h2>{{ 'Message envoyé' | t }}</h2>
        <p>{{ (auth.isLoggedIn() ? 'Nous vous répondrons ici. Vous recevrez une notification.' : 'Nous vous répondrons par e-mail.') | t }}</p>
        <button class="btn btn-secondary" (click)="again()">{{ 'Écrire un autre message' | t }}</button></section>
    } @else {
      <form class="card" (ngSubmit)="send()">
        <h2>{{ 'Comment pouvons-nous vous aider ?' | t }}</h2>
        <div class="chip-row" role="group" [attr.aria-label]="'Sujet' | t">
          @for (x of topics; track x; let i = $index) { <button type="button" class="chip" [class.active]="topic === i" [attr.aria-pressed]="topic === i" (click)="choose(i)">{{ x }}</button> }
        </div>
        @if (!auth.isLoggedIn()) {
          <input name="name" [(ngModel)]="name" maxlength="200" autocomplete="name" dir="auto" [placeholder]="'Votre nom' | t" [attr.aria-label]="'Votre nom' | t" />
          <input name="email" type="email" [(ngModel)]="email" maxlength="256" autocomplete="email" dir="ltr" [placeholder]="'Votre e-mail' | t" [attr.aria-label]="'Votre e-mail' | t" />
        }
        <textarea name="message" [(ngModel)]="message" rows="5" maxlength="2000" dir="auto" [placeholder]="'Expliquez-nous en quelques mots' | t" [attr.aria-label]="'Votre message' | t"></textarea>
        @if (error) { <p class="err" role="alert">{{ error }}</p> }
        <button type="submit" class="btn btn-primary btn-block" [disabled]="busy || !ready">{{ (busy ? 'Envoi…' : 'Envoyer') | t }}</button>
      </form>
    }

    @if (requests.length) {
      <h2 class="mine">{{ 'Mes demandes' | t }}</h2>
      @for (r of requests; track r.id) {
        <article class="card">
          <div class="head"><strong>{{ topics[r.topic] }}</strong><span class="st" [class.ok]="r.status === 1" [class.off]="r.status === 2">{{ (r.status === 0 ? 'En attente' : r.status === 1 ? 'Répondu' : 'Fermée') | t }}</span></div>
          @for (m of r.messages; track m.id) {
            <div class="msg" [class.me]="!m.fromStaff"><p dir="auto">{{ m.body }}</p><small>{{ m.fromStaff ? 'YedPro' : ('Vous' | t) }} · {{ m.createdAt | date:'d MMM, HH:mm' }}</small></div>
          }
          <form class="more" (ngSubmit)="add(r)">
            <input [name]="'more' + r.id" [(ngModel)]="replies[r.id]" maxlength="2000" dir="auto" [placeholder]="'Ajouter un message' | t" [attr.aria-label]="'Ajouter un message' | t" />
            <button type="submit" class="btn btn-secondary" [disabled]="busy || (replies[r.id] || '').trim().length < 2" [attr.aria-label]="'Envoyer' | t"><app-icon name="send" [size]="18" class="rtl-flip" /></button>
          </form>
        </article>
      }
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .hp { max-width: 680px; margin: 0 auto; padding: 20px 12px 40px; }
    h1 { font-size: 24px; margin: 0 0 14px; }
    h2 { font-size: 18px; margin: 0; }
    .card { padding: 16px; margin-bottom: 12px; display: flex; flex-direction: column; gap: 12px; }
    .done { align-items: center; text-align: center; color: var(--ink); }
    .done app-icon { color: #31A24C; }
    .done p, .err { margin: 0; }
    .err { color: #B3122A; }
    .mine { margin: 22px 0 10px; }
    .head { display: flex; justify-content: space-between; align-items: center; gap: 10px; }
    .st { border-radius: 12px; padding: 3px 10px; font-size: 13px; font-weight: 600; background: #FFF4D6; color: #6B4700; white-space: nowrap; }
    .st.ok { background: #E3F5E6; color: #0B6B1B; }
    .st.off { background: var(--btn-gray); color: #3A3B3C; }
    .msg { max-width: 85%; align-self: flex-start; padding: 8px 12px; border-radius: 14px; background: var(--btn-gray); overflow-wrap: anywhere; }
    .msg.me { align-self: flex-end; background: var(--blue-soft); }
    .msg p { margin: 0; white-space: pre-wrap; }
    .msg small { color: #4B4F56; font-size: 12px; }
    .more { display: flex; gap: 8px; }
    .more input { flex: 1; min-width: 0; }
    @media (max-width: 768px) { .hp { padding: 8px 0 24px; } .card { border-radius: 0; margin-bottom: 8px; } .mine { margin: 16px 12px 8px; } }
  `]
})
export class HelpComponent {
  readonly auth = inject(AuthService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly topics = supportTopics();
  /** Aucun sujet choisi : « Autre chose ». */
  topic: number | null = null;
  name = '';
  email = '';
  message = '';
  error = '';
  busy = false;
  sent = false;
  requests: SupportRequest[] = [];
  replies: Record<string, string> = {};

  constructor() {
    this.load();
    // La réponse de l'équipe arrive pendant que la page est ouverte.
    inject(RealtimeService).notification$.pipe(takeUntilDestroyed()).subscribe(() => this.load());
  }

  get ready() { return this.message.trim().length > 1 && (this.auth.isLoggedIn() || (!!this.name.trim() && this.email.includes('@'))); }
  choose(i: number) { this.topic = i; }
  again() { this.sent = false; }

  send() {
    if (!this.ready || this.busy) return;
    this.busy = true;
    this.error = '';
    const who = this.auth.isLoggedIn() ? {} : { name: this.name.trim(), email: this.email.trim() };
    this.api.askSupport({ topic: this.topic ?? 4, message: this.message.trim(), ...who }).subscribe({
      next: () => { this.busy = false; this.sent = true; this.message = ''; this.topic = null; this.load(); },
      error: e => { this.busy = false; this.error = apiError(e, t('Le message n’a pas pu être envoyé.')); }
    });
  }
  add(r: SupportRequest) {
    const text = (this.replies[r.id] ?? '').trim();
    if (text.length < 2 || this.busy) return;
    this.busy = true;
    this.api.addToSupport(r.id, text).subscribe({
      next: () => { this.busy = false; delete this.replies[r.id]; this.load(); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Le message n’a pas pu être envoyé.'))); }
    });
  }
  private load() { if (this.auth.isLoggedIn()) this.api.mySupport().subscribe({ next: r => this.requests = r, error: () => {} }); }
}
