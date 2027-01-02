import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { switchMap, of } from 'rxjs';
import { JobFormComponent } from './job-form.component';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ReferenceService } from '../../core/services/reference.service';
import { City, JobRequest, Trade } from '../../core/models/models';
import { ANYWHERE, Area, PlacePickerComponent } from '../../shared/place-picker.component';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { num, t } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';

type Tab = 'forYou' | 'mine';

/**
 * Demandes de travaux : le client publie son besoin (métier, ville, photos, urgence) ; les artisans
 * du métier le voient dans « Pour vous » et répondent, ce qui ouvre la discussion pour le devis.
 */
@Component({
  selector: 'app-jobs',
  imports: [FormsModule, JobFormComponent, PlacePickerComponent, DatePipe, RouterLink, IconComponent, AvatarComponent, I18N],
  template: `
  <div class="jb">
    <header class="jb-head">
      <h1 class="m-hide"><span class="jb-ic"><app-icon name="jobs" [size]="22" /></span> {{ 'Demandes de travaux' | t }}</h1>
      <p class="muted">{{ 'Décrivez vos travaux : les artisans du métier près de chez vous sont prévenus et vous répondent en message.' | t }}</p>
    </header>

    @if (focus) {
      <a class="jb-back" routerLink="/demandes"><app-icon name="chevronLeft" [size]="18" class="rtl-flip" /> {{ 'Toutes les demandes' | t }}</a>
      @if (focusError) {
        <div class="card empty-state"><h3>{{ 'Demande introuvable' | t }}</h3><p>{{ 'Elle a peut-être été clôturée ou n’est plus visible.' | t }}</p></div>
      }
    }

    @if (!focus) {
      <!-- Publier une demande -->
      @if (!composing) {
        <button class="card jb-compose-cta" (click)="composing = true">
          <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" />
          <span class="jb-cta-input">{{ 'De quels travaux avez-vous besoin ?' | t }}</span>
          <span class="btn btn-primary btn-sm"><app-icon name="plus" [size]="16" /> {{ 'Publier' | t }}</span>
        </button>
      } @else {
        <app-job-form [trades]="trades" [cities]="cities" (published)="onPublished($event)" (cancel)="composing = false" />
      }

      <!-- Onglets -->
      <nav class="jb-tabs" role="tablist">
        @if (auth.isArtisan) {
          <button role="tab" class="chip" [class.active]="tab === 'forYou'" [attr.aria-selected]="tab === 'forYou'" (click)="setTab('forYou')">
            {{ 'Pour vous' | t }} @if (openJobs.length) { <span class="jb-count">{{ openJobs.length }}</span> }
          </button>
        }
        <button role="tab" class="chip" [class.active]="tab === 'mine'" [attr.aria-selected]="tab === 'mine'" (click)="setTab('mine')">{{ 'Mes demandes' | t }}</button>
      </nav>

      @if (tab === 'forYou') {
        <div class="jb-filters">
          <app-place-picker [cities]="cities" [area]="filterArea" (areaChange)="filterArea = $event; loadOpen()" />
          <label class="jb-check"><input type="checkbox" [(ngModel)]="filterUrgent" (change)="loadOpen()" /> {{ 'Urgentes uniquement' | t }}</label>
        </div>
      }
    }

    @for (j of visible; track j.id) {
      <article class="card jb-card" [class.urgent]="j.isUrgent && j.status === 0">
        <header class="jb-card-head">
          <app-avatar [name]="j.clientName" [src]="j.clientAvatarUrl" [size]="40" />
          <div class="jb-who">
            <strong>{{ j.isMine ? ('Votre demande' | t) : j.clientName }}</strong>
            <span class="muted small">{{ j.createdAt | date:'d MMM, HH:mm' }} · {{ j.trade | t }}{{ j.city ? ' · ' + (j.city | t) : '' }}</span>
          </div>
          @if (j.isUrgent && j.status === 0) { <span class="jb-badge urgent"><app-icon name="flash" [size]="13" /> {{ 'Urgent' | t }}</span> }
          <span class="jb-badge" [class.open]="j.status === 0" [class.assigned]="j.status === 1">{{ statusLabel(j) }}</span>
        </header>
        <h3 class="jb-title" dir="auto">{{ j.title }}</h3>
        <p class="jb-desc" [class.open]="expanded[j.id]" dir="auto">{{ j.description }}</p>
        @if (j.description.length > 220) {
          <button class="jb-more" (click)="expanded[j.id] = !expanded[j.id]">{{ (expanded[j.id] ? 'Voir moins' : 'Voir plus') | t }}</button>
        }
        <div class="jb-facts">
          @if (j.budget) { <span><app-icon name="money" [size]="16" /> {{ 'Budget : {amount}' | t: { amount: money(j.budget) } }}</span> }
          @if (j.preferredDate) { <span><app-icon name="calendar" [size]="16" /> {{ 'Souhaité le {date}' | t: { date: (j.preferredDate | date:'d MMM y') } }}</span> }
          <span><app-icon name="chat" [size]="16" /> {{ j.responsesCount | tn: '{n} réponse' : '{n} réponses' }}</span>
        </div>
        @if (j.photos.length) {
          <div class="jb-gallery" [class.one]="j.photos.length === 1">
            @for (p of j.photos.slice(0, 3); track p) { <a [href]="p" target="_blank" rel="noopener"><img [src]="p" [alt]="'Photo jointe à la demande' | t" loading="lazy" /></a> }
          </div>
        }

        <!-- Auteur : réponses reçues -->
        @if (j.isMine) {
          @if (j.responses?.length) {
            <div class="jb-responses">
              <h4>{{ 'Artisans qui ont répondu' | t }}</h4>
              @for (r of j.responses; track r.artisanId) {
                <div class="jb-resp">
                  <a [routerLink]="['/artisans', r.artisanId]"><app-avatar [name]="r.artisanName" [src]="r.artisanAvatarUrl" [size]="36" /></a>
                  <div class="jb-resp-who">
                    <a [routerLink]="['/artisans', r.artisanId]">{{ r.artisanName }}
                      @if (r.artisanVerified) { <span class="verified-badge"><app-icon name="check" [size]="10" /></span> }
                    </a>
                    <span class="muted small"><span class="stars">★</span> {{ r.artisanRating }} · {{ r.createdAt | date:'d MMM, HH:mm' }}
                      @if (j.assignedArtisanId === r.artisanId) { · <strong class="jb-chosen">{{ 'Retenu' | t }}</strong> }
                    </span>
                  </div>
                  <a class="btn btn-secondary btn-sm" [routerLink]="['/messages', r.conversationId]">{{ 'Discussion' | t }}</a>
                </div>
              }
            </div>
          } @else if (j.status === 0) {
            <p class="muted small jb-wait"><app-icon name="hourglass" [size]="15" /> {{ 'Les artisans ont été prévenus. Leurs réponses arriveront dans vos messages.' | t }}</p>
          }
          <div class="jb-actions">
            @if (j.status === 0) { <button class="btn btn-ghost btn-sm" (click)="close(j)">{{ 'Clôturer la demande' | t }}</button> }
            @if (j.status === 2 && !j.assignedArtisanId) { <button class="btn btn-ghost btn-sm" (click)="reopen(j)">{{ 'Rouvrir' | t }}</button> }
          </div>
        } @else if (auth.isArtisan) {
          <!-- Artisan : répondre -->
          @if (j.respondedByMe) {
            <div class="jb-actions">
              <span class="jb-done"><app-icon name="checkCircle" [size]="16" /> {{ 'Vous avez répondu' | t }}</span>
              <a class="btn btn-secondary btn-sm" [routerLink]="['/messages', j.myConversationId]">{{ 'Ouvrir la discussion' | t }}</a>
            </div>
          } @else if (j.status === 0) {
            @if (replyFor === j.id) {
              <div class="jb-reply">
                <textarea [(ngModel)]="replyText" rows="3" maxlength="2000" [attr.aria-label]="'Votre réponse' | t" dir="auto"></textarea>
                @if (replyError) { <p class="error" role="alert">{{ replyError }}</p> }
                <div class="jb-actions">
                  <button class="btn btn-ghost btn-sm" (click)="replyFor = null">{{ 'Annuler' | t }}</button>
                  <button class="btn btn-primary btn-sm" [disabled]="replying || replyText.trim().length < 2" (click)="respond(j)">
                    <app-icon name="send" [size]="15" class="rtl-flip" /> {{ (replying ? 'Envoi…' : 'Envoyer et ouvrir la discussion') | t }}
                  </button>
                </div>
              </div>
            } @else {
              <div class="jb-actions">
                <button class="btn btn-primary btn-sm" (click)="startReply(j)"><app-icon name="chat" [size]="15" /> {{ 'Répondre' | t }}</button>
              </div>
            }
          }
        }
      </article>
    }

    @if (!loading && !visible.length && !focus) {
      <div class="card empty-state">
        <div class="empty-ic"><app-icon name="jobs" [size]="36" /></div>
        @if (tab === 'forYou') {
          <h3>{{ 'Aucune demande ouverte pour vos métiers' | t }}</h3>
          <p>{{ 'Vous serez notifié dès qu’un client publie une demande de travaux dans votre métier.' | t }}</p>
        } @else {
          <h3>{{ 'Vous n’avez pas encore publié de demande' | t }}</h3>
          <p>{{ 'Décrivez vos travaux en quelques lignes : les artisans du métier vous répondront.' | t }}</p>
        }
      </div>
    }
    @if (loading && !visible.length) { <p class="muted jb-loading">{{ 'Chargement…' | t }}</p> }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .jb { max-width: 680px; margin: 20px auto 40px; padding: 0 12px; }
    .jb-head h1 { display: flex; align-items: center; gap: 10px; font-size: 24px; margin: 0 0 4px; }
    .jb-head p { margin: 0 0 16px; }
    .jb-ic { width: 40px; height: 40px; border-radius: 50%; background: #0B9488; color: #fff; display: inline-flex; align-items: center; justify-content: center; }
    .jb-back { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; margin-bottom: 12px; }
    .jb-compose-cta { display: flex; align-items: center; gap: 10px; width: 100%; border: none; cursor: pointer; text-align: start; margin-bottom: 16px; font: inherit; }
    .jb-cta-input { flex: 1; background: var(--bg); border-radius: 20px; padding: 10px 14px; color: var(--muted); font-size: 16px; }
    .jb-compose-cta:hover .jb-cta-input { background: var(--hover-bg); }
    .jb-tabs { display: flex; gap: 8px; margin: 4px 0 12px; }
    .jb-tabs .chip { display: inline-flex; align-items: center; gap: 6px; }
    .jb-count { background: var(--red); color: #fff; border-radius: 10px; font-size: 12px; padding: 0 6px; line-height: 18px; }
    .jb-filters { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
    .jb-filters select { width: auto; min-width: 180px; }
    .jb-check { display: inline-flex; align-items: center; gap: 6px; margin: 0; font-weight: 600; cursor: pointer; }
    .jb-card { margin-bottom: 16px; padding: 14px 16px; }
    .jb-card.urgent { box-shadow: var(--shadow), inset 4px 0 0 #E41E3F; }
    :host-context([dir=rtl]) .jb-card.urgent { box-shadow: var(--shadow), inset -4px 0 0 #E41E3F; }
    .jb-card-head { display: flex; align-items: center; gap: 10px; }
    .jb-who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .jb-badge { font-size: 12px; font-weight: 700; padding: 3px 8px; border-radius: 10px; background: var(--btn-gray); color: var(--muted); display: inline-flex; align-items: center; gap: 3px; white-space: nowrap; }
    .jb-badge.open { background: #E3F4E8; color: #1E7B34; }
    .jb-badge.assigned { background: #E7F0FF; color: #0753D1; }
    .jb-badge.urgent { background: #FDE7EA; color: #C4122F; }
    .jb-title { font-size: 17px; margin: 10px 0 4px; }
    .jb-desc { margin: 0; white-space: pre-line; display: -webkit-box; -webkit-line-clamp: 4; -webkit-box-orient: vertical; overflow: hidden; }
    .jb-desc.open { display: block; }
    .jb-more { border: none; background: none; padding: 2px 0; color: var(--muted); font-weight: 600; cursor: pointer; }
    .jb-facts { display: flex; flex-wrap: wrap; gap: 14px; margin: 10px 0 0; font-size: 14px; color: var(--muted); }
    .jb-facts span { display: inline-flex; align-items: center; gap: 4px; }
    .jb-gallery { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; margin: 10px -16px 0; }
    .jb-gallery.one { grid-template-columns: 1fr; }
    .jb-gallery img { width: 100%; height: 160px; object-fit: cover; display: block; }
    .jb-gallery.one img { height: 280px; }
    .jb-responses { border-top: 1px solid var(--line-soft); margin-top: 12px; padding-top: 10px; }
    .jb-responses h4 { margin: 0 0 6px; font-size: 15px; }
    .jb-resp { display: flex; align-items: center; gap: 10px; padding: 6px 0; }
    .jb-resp-who { flex: 1; min-width: 0; display: flex; flex-direction: column; }
    .jb-resp-who a { color: var(--ink); font-weight: 600; display: inline-flex; align-items: center; }
    .jb-chosen { color: #1E7B34; }
    .jb-wait { display: flex; align-items: center; gap: 6px; margin: 12px 0 0; }
    .jb-actions { display: flex; align-items: center; justify-content: flex-end; gap: 8px; margin-top: 12px; flex-wrap: wrap; }
    .jb-done { display: inline-flex; align-items: center; gap: 4px; color: #1E7B34; font-weight: 600; margin-inline-end: auto; }
    .jb-reply { margin-top: 12px; }
    .jb-loading { text-align: center; }
    @media (max-width: 560px) { .jb-gallery img { height: 110px; } }
    @media (max-width: 768px) {
      .jb { margin: 0; padding: 0; }
      .jb-head p { display: none; }
      .jb-back { padding: 12px; margin: 0; }
      .jb-compose-cta { padding: 10px 12px; margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .jb-cta-input { background: #fff; border: 1px solid var(--line); color: var(--ink); font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
      .jb-compose-cta .btn { padding: 0 10px; }
      .jb-tabs { background: #fff; margin: 0; padding: 10px 12px; }
      .jb-filters { background: #fff; margin: 0; padding: 0 12px 12px; flex-wrap: wrap; border-bottom: 6px solid var(--gap); }
      .jb-card { padding: 12px; margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .jb-card.urgent { box-shadow: inset 4px 0 0 #E41E3F; }
      .jb-gallery { margin-inline: -12px; }
      .empty-state { margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
    }
  `]
})
export class JobsComponent implements OnInit {
  auth = inject(AuthService);
  private api = inject(ApiService);
  private ref = inject(ReferenceService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private toast = inject(ToastService);

  trades: Trade[] = [];
  cities: City[] = [];
  tab: Tab = 'mine';
  openJobs: JobRequest[] = [];
  myJobs: JobRequest[] = [];
  loading = true;
  expanded: Record<string, boolean> = {};

  focus: string | null = null;
  focusJob: JobRequest | null = null;
  focusError = false;

  filterArea: Area = ANYWHERE;
  filterUrgent = false;

  composing = false;

  replyFor: string | null = null;
  replyText = '';
  replying = false;
  replyError = '';

  get visible(): JobRequest[] {
    if (this.focus) return this.focusJob ? [this.focusJob] : [];
    return this.tab === 'forYou' ? this.openJobs : this.myJobs;
  }

  ngOnInit() {
    this.ref.trades$.subscribe(t => this.trades = t);
    this.ref.cities$.subscribe(c => this.cities = c);
    this.tab = this.auth.isArtisan ? 'forYou' : 'mine';
    this.route.paramMap.pipe(switchMap(p => {
      this.focus = p.get('id');
      this.focusJob = null;
      this.focusError = false;
      return this.focus ? this.api.getJobRequest(this.focus) : of(null);
    })).subscribe({
      next: j => {
        this.focusJob = j;
        if (!this.focus) { this.loadLists(); return; }
        this.loading = false;
        // « Répondre » depuis le fil : le message est prêt à être envoyé.
        if (j && this.route.snapshot.queryParamMap.has('reponse') && this.auth.isArtisan && !j.isMine && !j.respondedByMe && j.status === 0)
          this.startReply(j);
      },
      error: () => { this.focusError = true; this.loading = false; }
    });
    if (this.route.snapshot.queryParamMap.get('nouvelle')) this.composing = true;
  }

  setTab(t: Tab) { this.tab = t; }

  private loadLists() {
    this.loading = true;
    this.api.myJobRequests().subscribe({ next: l => { this.myJobs = l; this.loading = false; }, error: () => this.loading = false });
    if (this.auth.isArtisan) this.loadOpen();
  }

  loadOpen() {
    this.api.openJobRequests({ ...this.filterArea, urgent: this.filterUrgent }).subscribe(l => this.openJobs = l);
  }

  statusLabel(j: JobRequest) { return j.status === 0 ? t('Ouverte') : j.status === 1 ? t('Attribuée') : t('Clôturée'); }
  /** Montant en dinars (« 900 DT »), chiffres et séparateurs selon la langue. */
  money(n: number) {
    const amount = num(Math.round(n * 100) / 100, { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ');
    return t('{amount} DT', { amount });
  }

  /** La liste peut déjà contenir la demande si son chargement s'est terminé après la création. */
  onPublished(j: JobRequest) {
    this.myJobs = [j, ...this.myJobs.filter(x => x.id !== j.id)];
    this.tab = 'mine';
    this.composing = false;
    this.toast.show(j.city
      ? t('Demande publiée. Les artisans « {trade} » de {city} sont prévenus.', { trade: t(j.trade), city: t(j.city) })
      : t('Demande publiée. Les artisans « {trade} » sont prévenus.', { trade: t(j.trade) }));
  }

  close(j: JobRequest) {
    this.api.closeJobRequest(j.id).subscribe(() => { j.status = 2; this.toast.show(t('Demande clôturée.')); });
  }
  reopen(j: JobRequest) {
    this.api.reopenJobRequest(j.id).subscribe(() => { j.status = 0; this.toast.show(t('Demande rouverte.')); });
  }

  // ---------- Réponse de l'artisan ----------
  startReply(j: JobRequest) {
    this.replyFor = j.id;
    this.replyError = '';
    const first = j.clientName.split(' ')[0];
    this.replyText = t('Bonjour {name}, je suis disponible pour ces travaux. Je peux passer voir sur place pour vous faire un devis.', { name: first });
  }

  respond(j: JobRequest) {
    this.replying = true;
    this.replyError = '';
    this.api.respondJobRequest(j.id, this.replyText.trim()).subscribe({
      next: r => {
        this.replying = false;
        j.respondedByMe = true;
        j.myConversationId = r.conversationId;
        j.responsesCount += r.already ? 0 : 1;
        this.router.navigate(['/messages', r.conversationId]);
      },
      error: (e: HttpErrorResponse) => {
        this.replying = false;
        this.replyError = apiError(e, t('Réponse impossible. Réessayez.'));
      }
    });
  }
}
