import { ChangeDetectionStrategy, ChangeDetectorRef, Component, Input, OnChanges, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Observable, catchError, of, shareReplay } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { JobRequest } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { dt } from '../../core/services/quote-pdf.service';

const cache = new Map<string, Observable<JobRequest | null>>();

/** Aperçu d'une demande de travaux dans une discussion (carte envoyée quand un artisan y répond). */
@Component({
  selector: 'app-job-link-card',
  standalone: true,
  imports: [RouterLink, IconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
  @if (loaded) {
    @if (job) {
      <a class="jc" [class.compact]="compact" [routerLink]="['/demandes', job.id]">
        @if (job.photos.length && !compact) { <img class="jc-img" [src]="job.photos[0]" alt="" loading="lazy" /> }
        <span class="jc-body">
          <span class="jc-kicker"><app-icon name="jobs" [size]="14" /> Demande de travaux
            @if (job.isUrgent) { <span class="jc-urgent"><app-icon name="flash" [size]="12" /> Urgent</span> }
          </span>
          <strong class="jc-title">{{ job.title }}</strong>
          <span class="jc-meta">{{ job.trade }}{{ job.city ? ' · ' + job.city : '' }}{{ job.budget ? ' · budget ' + money(job.budget) : '' }}</span>
          @if (job.status !== 0) { <span class="jc-meta">{{ job.status === 1 ? 'Attribuée' : 'Clôturée' }}</span> }
        </span>
      </a>
    } @else {
      <div class="jc jc-gone"><app-icon name="jobs" [size]="16" /> Demande de travaux indisponible</div>
    }
  } @else {
    <div class="jc jc-loading"><span class="muted small">Chargement…</span></div>
  }
  `,
  styles: [`
    :host { display: block; max-width: 300px; }
    .jc { display: flex; flex-direction: column; background: #fff; border: 1px solid var(--line-soft); border-radius: 12px; overflow: hidden; color: var(--ink); text-decoration: none !important; }
    .jc:hover { background: #FAFBFC; }
    .jc-img { width: 100%; height: 130px; object-fit: cover; display: block; }
    .jc-body { display: flex; flex-direction: column; gap: 2px; padding: 8px 10px; }
    .jc-kicker { display: inline-flex; align-items: center; gap: 4px; font-size: 12px; color: #0B8A7E; font-weight: 600; }
    .jc-urgent { display: inline-flex; align-items: center; gap: 2px; margin-left: 4px; color: #C4122F; background: #FDE7EA; padding: 1px 6px; border-radius: 8px; }
    .jc-title { font-size: 14px; line-height: 1.25; }
    .jc-meta { font-size: 12px; color: var(--muted); }
    .jc-gone, .jc-loading { flex-direction: row; align-items: center; gap: 6px; padding: 10px; font-size: 13px; color: var(--muted); }
  `]
})
export class JobLinkCardComponent implements OnChanges {
  @Input({ required: true }) jobId!: string;
  @Input() compact = false;
  private api = inject(ApiService);
  private cdr = inject(ChangeDetectorRef);
  job: JobRequest | null = null;
  loaded = false;

  money(n: number) { return dt(n); }

  ngOnChanges() {
    if (!cache.has(this.jobId))
      cache.set(this.jobId, this.api.getJobRequest(this.jobId).pipe(catchError(() => of(null)), shareReplay(1)));
    cache.get(this.jobId)!.subscribe(j => { this.job = j; this.loaded = true; this.cdr.markForCheck(); });
  }
}
