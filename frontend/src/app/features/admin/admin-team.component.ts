import { DatePipe } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { StaffMember } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { AvatarComponent } from '../../shared/avatar.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

/** Équipe : qui a accès à l'administration, et jusqu'où. */
@Component({
  selector: 'app-admin-team',
  imports: [DatePipe, FormsModule, AvatarComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head"><div><h1 class="m-hide">{{ 'Équipe' | t }}</h1><p>{{ 'Les personnes qui vous aident à gérer YedPro.' | t }}</p></div></header>
  <form class="card a-form" (ngSubmit)="add()">
    <h2>{{ 'Ajouter une personne' | t }}</h2>
    <p class="a-sub">{{ 'Elle doit déjà avoir un compte YedPro.' | t }}</p>
    <input type="email" name="email" [(ngModel)]="email" dir="ltr" autocomplete="off" [placeholder]="'E-mail de son compte' | t" [attr.aria-label]="'E-mail de son compte' | t" />
    <div class="roles" role="radiogroup" [attr.aria-label]="'Rôle' | t">
      <label [class.on]="role === 'Moderator'"><input type="radio" name="role" value="Moderator" [(ngModel)]="role" />
        <span><strong>{{ 'Modérateur' | t }}</strong><small>{{ 'Signalements, annonces, badges, avertissements et demandes d’aide. Pas les comptes ni les réglages.' | t }}</small></span></label>
      <label [class.on]="role === 'Admin'"><input type="radio" name="role" value="Admin" [(ngModel)]="role" />
        <span><strong>{{ 'Administrateur' | t }}</strong><small>{{ 'Tout, y compris suspendre un compte et changer l’équipe.' | t }}</small></span></label>
    </div>
    <div class="a-acts"><button type="submit" class="btn btn-primary a-end" [disabled]="busy || !email.includes('@')">{{ 'Donner l’accès' | t }}</button></div>
  </form>

  <section class="card a-form">
    @for (m of members; track m.id) {
      <div class="a-log row">
        <app-avatar [name]="m.fullName" [src]="m.avatarUrl" [size]="40" />
        <div><strong>{{ m.fullName }}</strong> <span class="a-st" [class.gray]="m.role !== 'Admin'">{{ (m.role === 'Admin' ? 'Administrateur' : 'Modérateur') | t }}</span>
          <p><bdi>{{ m.email }}</bdi>@if (m.lastSeenAt) { · {{ 'vu le {date}' | t: { date: (m.lastSeenAt | date:'d MMM y') } }} }</p></div>
        @if (m.id !== me) { <div class="a-acts"><button class="btn btn-sm a-danger" [disabled]="busy" (click)="remove(m)">{{ 'Retirer l’accès' | t }}</button></div> }
        @else { <span class="muted small">{{ 'Vous' | t }}</span> }
      </div>
    } @empty { <p class="muted">{{ 'Chargement…' | t }}</p> }
  </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .roles { display: grid; grid-template-columns: repeat(auto-fit, minmax(230px, 1fr)); gap: 10px; }
    .roles label { display: flex; align-items: flex-start; gap: 10px; margin: 0; padding: 12px; border: 1px solid var(--line); border-radius: 8px; cursor: pointer; font-size: 15px; }
    .roles label.on { border-color: var(--blue); background: var(--blue-soft); }
    .roles input { margin-top: 3px; }
    .roles small { display: block; font-weight: 400; color: var(--muted); font-size: 13px; }
    .row { align-items: center; flex-wrap: wrap; }
    .row > div:nth-of-type(1) { flex: 1 1 180px; }
    .row > .a-acts { flex: none; }
  `]
})
export class AdminTeamComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly me = inject(AuthService).userId;
  members: StaffMember[] = [];
  email = '';
  role: 'Moderator' | 'Admin' = 'Moderator';
  busy = false;

  constructor() { this.load(); }

  add() {
    if (this.role === 'Admin' && !confirm(t('Donner tous les droits à {name} ?', { name: this.email.trim() }))) return;
    this.act(this.api.adminAddStaff(this.email.trim(), this.role), t('Accès donné.'), () => { this.email = ''; this.role = 'Moderator'; });
  }
  remove(m: StaffMember) {
    if (confirm(t('Retirer l’accès de {name} ? Son compte reste ouvert.', { name: m.fullName }))) this.act(this.api.adminRemoveStaff(m.id), t('Accès retiré.'));
  }

  private load() { this.api.adminTeam().subscribe({ next: m => this.members = m, error: e => this.toast.show(apiError(e, t('La liste n’a pas pu être chargée.'))) }); }
  private act(call: Observable<unknown>, done: string, then?: () => void) {
    this.busy = true;
    call.subscribe({
      next: () => { this.busy = false; this.toast.show(done); then?.(); this.load(); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
