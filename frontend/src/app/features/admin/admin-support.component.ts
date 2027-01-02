import { DatePipe } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Observable, Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AdminSupportRequest } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { supportTopics } from '../support/support-topics';
import { AdminBadgesService } from './admin-badges.service';

const PAGE = 20;

/** Demandes d'aide reçues : lire, répondre, fermer. Sans compte, la réponse part par e-mail. */
@Component({
  selector: 'app-admin-support',
  imports: [DatePipe, FormsModule, RouterLink, IconComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head">
    <h1 class="m-hide">{{ 'Demandes d’aide' | t }}</h1>
    <div class="a-seg a-end" role="group">
      <button [class.on]="status === 0" [attr.aria-pressed]="status === 0" (click)="show(0)">{{ 'À répondre' | t }}</button>
      <button [class.on]="status === 1" [attr.aria-pressed]="status === 1" (click)="show(1)">{{ 'Répondues' | t }}</button>
      <button [class.on]="status === 2" [attr.aria-pressed]="status === 2" (click)="show(2)">{{ 'Fermées' | t }}</button>
    </div>
  </header>
  @for (r of items; track r.id) {
    <article class="card a-form">
      <div class="who">
        <div>@if (r.userId) { <a [routerLink]="['/admin/utilisateurs', r.userId]"><strong>{{ r.name }}</strong></a> } @else { <strong>{{ r.name }}</strong> <span class="a-st gray">{{ 'Sans compte' | t }}</span> }
          <div class="muted small"><bdi>{{ r.email }}</bdi></div></div>
        <span class="a-st warm">{{ topics[r.topic] }}</span>
      </div>
      @for (m of r.messages; track m.id) {
        <div class="msg" [class.staff]="m.fromStaff"><p dir="auto">{{ m.body }}</p><small>{{ m.fromStaff ? (m.author || 'YedPro') : r.name }} · {{ m.createdAt | date:'d MMM, HH:mm' }}</small></div>
      }
      @if (r.userId) {
        <textarea [name]="'answer' + r.id" [(ngModel)]="answers[r.id]" rows="2" maxlength="2000" dir="auto" [placeholder]="'Votre réponse' | t" [attr.aria-label]="'Votre réponse' | t"></textarea>
      }
      <div class="a-acts">
        @if (r.status !== 2) { <button class="btn btn-ghost" [disabled]="busy" (click)="close(r)">{{ 'Fermer la demande' | t }}</button> }
        @if (r.userId) { <button class="btn btn-primary a-end" [disabled]="busy || !(answers[r.id] || '').trim()" (click)="reply(r)"><app-icon name="send" [size]="18" /> {{ 'Répondre' | t }}</button> }
        @else { <a class="btn btn-primary a-end" [href]="mail(r)"><app-icon name="mail" [size]="18" /> {{ 'Répondre par e-mail' | t }}</a> }
      </div>
    </article>
  } @empty { <div class="card empty-state"><p>{{ (loading ? 'Chargement…' : 'Aucune demande ici.') | t }}</p></div> }
  @if (items.length < total) { <div class="a-more"><button class="btn btn-secondary" [disabled]="loading" (click)="load(true)">{{ (loading ? 'Chargement…' : 'Afficher la suite') | t }}</button></div> }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .who { display: flex; align-items: flex-start; gap: 10px; justify-content: space-between; overflow-wrap: anywhere; }
    .who a { color: var(--ink); }
    .msg { max-width: 85%; align-self: flex-start; padding: 8px 12px; border-radius: 14px; background: var(--btn-gray); overflow-wrap: anywhere; }
    .msg.staff { align-self: flex-end; background: var(--blue-soft); }
    .msg p { margin: 0; white-space: pre-wrap; }
    .msg small { color: #4B4F56; font-size: 12px; }
  `]
})
export class AdminSupportComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private badges = inject(AdminBadgesService);
  readonly topics = supportTopics();
  status: 0 | 1 | 2 = 0;
  items: AdminSupportRequest[] = [];
  total = 0;
  loading = false;
  busy = false;
  answers: Record<string, string> = {};
  private request?: Subscription;

  constructor() { this.load(); }

  show(status: 0 | 1 | 2) { this.status = status; this.items = []; this.total = 0; this.load(); }
  load(more = false) {
    this.request?.unsubscribe();
    this.loading = true;
    this.request = this.api.adminSupport(this.status, more ? this.items.length : 0, PAGE).subscribe({
      next: p => { this.items = more ? [...this.items, ...p.items] : p.items; this.total = p.total; this.loading = false; },
      error: e => { this.loading = false; this.toast.show(apiError(e, t('La liste n’a pas pu être chargée.'))); }
    });
  }
  mail(r: AdminSupportRequest) { return `mailto:${encodeURIComponent(r.email)}?subject=${encodeURIComponent('YedPro : ' + this.topics[r.topic])}`; }
  reply(r: AdminSupportRequest) { this.act(this.api.adminAnswerSupport(r.id, this.answers[r.id].trim()), t('Réponse envoyée.'), () => delete this.answers[r.id]); }
  close(r: AdminSupportRequest) { this.act(this.api.adminCloseSupport(r.id), t('Demande fermée.')); }

  private act(call: Observable<unknown>, done: string, then?: () => void) {
    this.busy = true;
    call.subscribe({
      next: () => { this.busy = false; then?.(); this.toast.show(done); this.load(); this.badges.refresh(); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
