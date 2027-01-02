import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { BlockedUser } from '../../core/models/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';

/** Paramètres › Personnes bloquées. */
@Component({
  selector: 'app-blocked',
  imports: [DatePipe, AvatarComponent, IconComponent, I18N],
  template: `
  <div class="bk">
    <div class="card bk-card">
      <h1 class="m-hide"><span class="bk-ic"><app-icon name="block" [size]="22" /></span> {{ 'Personnes bloquées' | t }}</h1>
      <p class="muted">{{ 'Une personne bloquée ne peut plus voir vos publications ni votre profil, vous écrire, vous appeler ni vous mentionner. Vous ne voyez plus son contenu non plus.' | t }}</p>
      @if (loading) {
        <p class="muted">{{ 'Chargement…' | t }}</p>
      } @else if (!users.length) {
        <p class="bk-empty">{{ 'Vous n’avez bloqué personne.' | t }}</p>
      }
      @for (u of users; track u.id) {
        <div class="bk-row">
          <app-avatar [name]="u.fullName" [src]="u.avatarUrl" [size]="44" />
          <div class="bk-main">
            <strong>{{ u.fullName }}</strong>
            <small class="muted">{{ 'Bloqué(e) le {date}' | t: { date: (u.blockedAt | date:'d MMMM y') } }}</small>
          </div>
          <button class="btn btn-secondary btn-sm" [disabled]="busy[u.id]" (click)="unblock(u)">{{ 'Débloquer' | t }}</button>
        </div>
      }
    </div>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .bk { max-width: 680px; margin: 20px auto; padding: 0 12px; }
    .bk-card { padding: 16px 20px; }
    .bk-card h1 { display: flex; align-items: center; gap: 10px; font-size: 22px; margin: 0 0 8px; }
    .bk-ic { width: 40px; height: 40px; border-radius: 50%; background: var(--btn-gray); display: inline-flex; align-items: center; justify-content: center; }
    .bk-empty { padding: 16px 0; font-size: 15px; }
    .bk-row { display: flex; align-items: center; gap: 12px; padding: 10px 0; border-top: 1px solid var(--line-soft); }
    .bk-main { flex: 1; display: flex; flex-direction: column; }
    @media (max-width: 768px) {
      .bk { margin: 0; padding: 0; }
      .bk-card { padding: 12px; border-radius: 0; box-shadow: none; }
    }
  `]
})
export class BlockedComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  users: BlockedUser[] = [];
  loading = true;
  busy: Record<string, boolean> = {};

  ngOnInit() {
    this.api.blockedUsers().subscribe({
      next: u => { this.users = u; this.loading = false; },
      error: () => this.loading = false
    });
  }

  unblock(u: BlockedUser) {
    this.busy[u.id] = true;
    this.api.unblockUser(u.id).subscribe({
      next: () => { this.users = this.users.filter(x => x.id !== u.id); this.toast.show(t('{name} est débloqué(e).', { name: u.fullName })); },
      error: e => { this.busy[u.id] = false; this.toast.show(apiError(e, t('Action impossible.'))); }
    });
  }
}
