import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { JobRequest } from '../../core/models/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { ScrollRowComponent } from '../../shared/scroll-row.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { num, t } from '../../core/i18n/i18n';

/** Fil de l'artisan : demandes de clients de ses métiers et de son gouvernorat, auxquelles il n'a pas encore répondu. */
@Component({
  selector: 'app-nearby-jobs',
  standalone: true,
  imports: [DatePipe, RouterLink, AvatarComponent, IconComponent, ScrollRowComponent, I18N],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
  @if (jobs().length) {
    <section class="card nj">
      <div class="nj-head">
        <h3>{{ 'Demandes de clients près de chez vous' | t }}</h3>
        <a routerLink="/demandes" class="btn btn-flat btn-sm">{{ 'Voir tout' | t }}</a>
      </div>
      <app-scroll-row class="nj-row">
        @for (j of jobs(); track j.id) {
          <article class="nj-card" [class.urgent]="j.isUrgent">
            <header class="nj-who">
              <app-avatar [name]="j.clientName" [src]="j.clientAvatarUrl" [size]="36" />
              <div>
                <strong>{{ j.clientName }}</strong>
                <span>{{ j.createdAt | date:'d MMM, HH:mm' }}</span>
              </div>
              @if (j.isUrgent) { <span class="nj-urgent"><app-icon name="flash" [size]="12" /> {{ 'Urgent' | t }}</span> }
            </header>
            <a class="nj-title" [routerLink]="['/demandes', j.id]" dir="auto">{{ j.title }}</a>
            <p class="nj-desc" dir="auto">{{ j.description }}</p>
            <div class="nj-meta">{{ j.trade | t }}{{ j.city ? ' · ' + (j.city | t) : '' }}</div>
            @if (j.budget) { <div class="nj-meta">{{ 'Budget : {amount}' | t: { amount: money(j.budget) } }}</div> }
            <a class="btn btn-primary btn-block" [routerLink]="['/demandes', j.id]" [queryParams]="{ reponse: 1 }">{{ 'Répondre' | t }}</a>
          </article>
        }
      </app-scroll-row>
    </section>
  }
  `,
  styles: [`
    .nj { margin-bottom: 16px; padding: 12px 0 16px; }
    .nj-head { display: flex; align-items: center; justify-content: space-between; padding: 0 16px 12px; }
    .nj-head h3 { margin: 0; font-size: 17px; font-weight: 600; }
    .nj-row { --row-pad: 16px; }
    .nj-card {
      flex: 0 0 270px; display: flex; flex-direction: column; gap: 4px; padding: 12px; background: #fff;
      border: 1px solid var(--line); border-radius: 8px;
    }
    .nj-card.urgent { border-inline-start: 4px solid #E41E3F; }
    .nj-who { display: flex; align-items: center; gap: 8px; margin-bottom: 4px; }
    .nj-who > div { flex: 1; min-width: 0; display: flex; flex-direction: column; font-size: 13px; color: var(--muted); }
    .nj-who strong { color: var(--ink); font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .nj-urgent {
      display: inline-flex; align-items: center; gap: 2px; padding: 3px 8px; border-radius: 10px;
      background: #FDE7EA; color: #C4122F; font-size: 12px; font-weight: 700; white-space: nowrap;
    }
    .nj-title {
      color: var(--ink); font-weight: 600; font-size: 16px; line-height: 1.25;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .nj-desc {
      margin: 0; font-size: 14px; overflow-wrap: anywhere;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .nj-meta { font-size: 13px; color: var(--muted); }
    .nj-meta:last-of-type { margin-bottom: 8px; }
    .nj-card .btn { margin-top: auto; }
    @media (max-width: 768px) {
      .nj { margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .nj-head { padding: 0 12px 10px; }
      .nj-row { --row-pad: 12px; }
      .nj-card { flex-basis: 76vw; max-width: 300px; border-radius: 12px; }
    }
  `]
})
export class NearbyJobsComponent implements OnInit {
  private api = inject(ApiService);
  readonly jobs = signal<JobRequest[]>([]);

  ngOnInit() {
    this.api.nearbyJobRequests().subscribe({ next: l => this.jobs.set(l), error: () => this.jobs.set([]) });
  }

  /** Montant en dinars (« 900 DT »), chiffres et séparateurs selon la langue. */
  money(n: number) {
    const amount = num(Math.round(n * 100) / 100, { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ');
    return t('{amount} DT', { amount });
  }
}
