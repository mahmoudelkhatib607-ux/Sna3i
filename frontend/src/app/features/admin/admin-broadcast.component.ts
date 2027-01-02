import { DatePipe } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ReferenceService } from '../../core/services/reference.service';
import { AdminBroadcast, Trade } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { num, t, tn } from '../../core/i18n/i18n';

const empty = () => ({ title: '', body: '', titleAr: '', bodyAr: '', role: '', tradeId: null as number | null, governorate: '' });

/** Message à tous : on choisit à qui, on voit combien de personnes le recevront, puis on envoie. */
@Component({
  selector: 'app-admin-broadcast',
  imports: [DatePipe, FormsModule, IconComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head"><div><h1 class="m-hide">{{ 'Message à tous' | t }}</h1><p>{{ 'Chaque personne le reçoit dans ses notifications YedPro.' | t }}</p></div></header>
  <form class="card a-form" (ngSubmit)="send()">
    <h2>{{ 'À qui ?' | t }}</h2>
    <div class="a-grid">
      <label><span>{{ 'Personnes' | t }}</span><select name="role" [(ngModel)]="f.role" (ngModelChange)="roleChanged()">
        <option value="">{{ 'Tout le monde' | t }}</option><option value="Artisan">{{ 'Artisans' | t }}</option><option value="Client">{{ 'Clients' | t }}</option></select></label>
      @if (f.role !== 'Client') {
        <label><span>{{ 'Métier' | t }}</span><select name="tradeId" [(ngModel)]="f.tradeId" (ngModelChange)="tradeChanged()">
          <option [ngValue]="null">{{ 'Tous les métiers' | t }}</option>@for (x of trades; track x.id) { <option [ngValue]="x.id">{{ x.name | t }}</option> }</select></label>
      }
      <label><span>{{ 'Gouvernorat' | t }}</span><select name="governorate" [(ngModel)]="f.governorate" (ngModelChange)="recount()">
        <option value="">{{ 'Toute la Tunisie' | t }}</option>@for (g of governorates; track g) { <option [value]="g">{{ g | t }}</option> }</select></label>
    </div>
    <p class="count" aria-live="polite" [class.zero]="count === 0"><app-icon name="people" [size]="18" />
      @if (count === null) { {{ 'Calcul…' | t }} } @else if (count === 0) { {{ 'Personne ne correspond à ce choix.' | t }} } @else { {{ count | tn: '{n} personne recevra ce message' : '{n} personnes recevront ce message' : { n: n(count) } }} }</p>

    <h2>{{ 'Votre message' | t }}</h2>
    <input name="title" [(ngModel)]="f.title" maxlength="80" dir="auto" [placeholder]="'Titre' | t" [attr.aria-label]="'Titre' | t" />
    <textarea name="body" [(ngModel)]="f.body" rows="4" maxlength="500" dir="auto" [placeholder]="'Votre message' | t" [attr.aria-label]="'Votre message' | t"></textarea>
    @if (arabic) {
      <p class="a-sub">{{ 'Pour les personnes qui utilisent YedPro en arabe ou en derja.' | t }}</p>
      <input name="titleAr" [(ngModel)]="f.titleAr" maxlength="80" dir="rtl" [placeholder]="'Titre en arabe' | t" [attr.aria-label]="'Titre en arabe' | t" />
      <textarea name="bodyAr" [(ngModel)]="f.bodyAr" rows="4" maxlength="500" dir="rtl" [placeholder]="'Message en arabe' | t" [attr.aria-label]="'Message en arabe' | t"></textarea>
    }
    <div class="a-acts">
      <button type="button" class="btn btn-flat" (click)="toggleArabic()"><app-icon [name]="arabic ? 'close' : 'globe'" [size]="18" /> {{ (arabic ? 'Retirer la version arabe' : 'Ajouter une version arabe') | t }}</button>
      <button type="submit" class="btn btn-primary a-end" [disabled]="busy || !count || !f.title.trim() || !f.body.trim()"><app-icon name="send" [size]="18" /> {{ (busy ? 'Envoi…' : 'Envoyer') | t }}</button>
    </div>
  </form>

  <section class="card a-form">
    <h2>{{ 'Messages envoyés' | t }}</h2>
    @for (b of sent; track b.id) {
      <div class="a-log"><span class="a-ic"><app-icon name="campaign" [size]="20" /></span>
        <div><strong dir="auto">{{ b.title }}</strong><p dir="auto">{{ b.body }}</p>
          <p>{{ audience(b) }} · {{ b.recipients | tn: '{n} personne' : '{n} personnes' }} · {{ 'par {name}' | t: { name: b.adminName } }}</p></div>
        <time>{{ b.createdAt | date:'d MMM, HH:mm' }}</time></div>
    } @empty { <p class="muted">{{ (loaded ? 'Aucun message envoyé.' : 'Chargement…') | t }}</p> }
  </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .count { display: flex; align-items: center; gap: 8px; margin: 0; padding: 10px 12px; border-radius: 8px; background: var(--blue-soft); color: var(--blue-text); font-weight: 600; }
    .count.zero { background: var(--btn-gray); color: var(--ink); }
  `]
})
export class AdminBroadcastComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  f = empty();
  arabic = false;
  count: number | null = null;
  busy = false;
  trades: Trade[] = [];
  governorates: string[] = [];
  sent: AdminBroadcast[] = [];
  loaded = false;
  private counting?: Subscription;

  constructor() {
    const ref = inject(ReferenceService);
    ref.trades$.pipe(takeUntilDestroyed()).subscribe(x => this.trades = [...x].sort((a, b) => t(a.name).localeCompare(t(b.name))));
    ref.cities$.pipe(takeUntilDestroyed()).subscribe(c => this.governorates = [...new Set(c.map(x => x.governorate))].sort((a, b) => t(a).localeCompare(t(b))));
    this.recount();
    this.load();
  }

  n(v: number) { return num(v); }
  roleChanged() { if (this.f.role === 'Client') this.f.tradeId = null; this.recount(); }
  /** Un métier : forcément des artisans. */
  tradeChanged() { if (this.f.tradeId !== null) this.f.role = 'Artisan'; this.recount(); }
  toggleArabic() { this.arabic = !this.arabic; if (!this.arabic) this.f.titleAr = this.f.bodyAr = ''; }

  recount() {
    this.counting?.unsubscribe();
    this.count = null;
    this.counting = this.api.adminAudience(this.f).subscribe({ next: a => this.count = a.count, error: e => { this.count = 0; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); } });
  }

  audience(b: AdminBroadcast): string {
    const who = b.trade ? t(b.trade) : b.role === 'Artisan' ? t('Artisans') : b.role === 'Client' ? t('Clients') : t('Tout le monde');
    return b.governorate ? `${who}, ${t(b.governorate)}` : who;
  }

  private load() { this.api.adminBroadcasts().subscribe({ next: b => { this.sent = b; this.loaded = true; }, error: () => this.loaded = true }); }

  send() {
    if (this.busy || !this.count) return;
    if (!confirm(tn(this.count, 'Envoyer ce message à {n} personne ? Il ne pourra pas être repris.', 'Envoyer ce message à {n} personnes ? Il ne pourra pas être repris.'))) return;
    this.busy = true;
    this.api.adminSendBroadcast(this.f).subscribe({
      next: () => { this.busy = false; this.f = empty(); this.arabic = false; this.toast.show(t('Message envoyé.')); this.recount(); this.load(); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Le message n’a pas pu être envoyé.'))); }
    });
  }
}
