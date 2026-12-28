import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { switchMap, of } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ReferenceService } from '../../core/services/reference.service';
import { City, JobRequest, Trade } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { num, t } from '../../core/i18n/i18n';

type Tab = 'forYou' | 'mine';

/**
 * Demandes de travaux : le client publie son besoin (métier, ville, photos, urgence) ; les artisans
 * du métier le voient dans « Pour vous » et répondent, ce qui ouvre la discussion pour le devis.
 */
@Component({
  selector: 'app-jobs',
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, IconComponent, AvatarComponent, I18N],
  template: `
  <div class="jb">
    <header class="jb-head">
      <h1><span class="jb-ic"><app-icon name="jobs" [size]="22" /></span> {{ 'Demandes de travaux' | t }}</h1>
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
        <form class="card jb-form" (ngSubmit)="publish()" [attr.aria-label]="'Publier une demande de travaux' | t">
          <h2>{{ 'Nouvelle demande' | t }}</h2>
          <div class="jb-row">
            <label>{{ 'Métier' | t }}
              <select name="trade" [(ngModel)]="form.tradeId" required>
                <option [ngValue]="null" disabled>{{ 'Choisir…' | t }}</option>
                @for (t of trades; track t.id) { <option [ngValue]="t.id">{{ t.name | t }}</option> }
              </select>
            </label>
            <label>{{ 'Ville' | t }}
              <select name="city" [(ngModel)]="form.cityId">
                <option [ngValue]="null">{{ 'Toute la Tunisie' | t }}</option>
                @for (c of cities; track c.id) { <option [ngValue]="c.id">{{ c.name | t }}</option> }
              </select>
            </label>
          </div>
          <label>{{ 'Titre' | t }}
            <input name="title" [(ngModel)]="form.title" maxlength="120" [placeholder]="'Ex. : Repeindre un salon de 30 m²' | t" required dir="auto" />
          </label>
          <label>{{ 'Description' | t }}
            <textarea name="desc" [(ngModel)]="form.description" maxlength="3000" rows="4"
                      [placeholder]="'Surface, état actuel, matériaux souhaités, accès, contraintes…' | t" required dir="auto"></textarea>
          </label>
          <div class="jb-row">
            <label>{{ 'Budget indicatif' | t }} <span class="muted">{{ '(DT, facultatif)' | t }}</span>
              <input name="budget" type="number" min="0" [(ngModel)]="form.budget" [placeholder]="'Ex. : 900' | t" />
            </label>
            <label>{{ 'Date souhaitée' | t }} <span class="muted">{{ '(facultatif)' | t }}</span>
              <input name="date" type="date" [min]="today" [(ngModel)]="form.preferredDate" />
            </label>
          </div>
          <label class="jb-urgent-toggle">
            <input type="checkbox" name="urgent" [(ngModel)]="form.isUrgent" />
            <span><app-icon name="flash" [size]="16" /> <span [innerHTML]="'<strong>Urgent</strong> — intervention souhaitée sous 24–48 h' | thtml"></span></span>
          </label>
          <div class="jb-photos">
            @for (f of previews; track f.url; let i = $index) {
              <span class="jb-thumb"><img [src]="f.url" alt="" /><button type="button" (click)="removePhoto(i)" [attr.aria-label]="'Retirer la photo' | t"><app-icon name="close" [size]="14" /></button></span>
            }
            @if (previews.length < 6) {
              <label class="jb-add-photo" [title]="'Ajouter des photos' | t">
                <app-icon name="photo" [size]="22" /><span>{{ 'Photos' | t }}</span>
                <input type="file" accept="image/*" multiple hidden (change)="addPhotos($event)" />
              </label>
            }
          </div>
          @if (formError) { <p class="error" role="alert">{{ formError }}</p> }
          <div class="jb-form-actions">
            <button type="button" class="btn btn-ghost" (click)="resetForm()">{{ 'Annuler' | t }}</button>
            <button type="submit" class="btn btn-primary" [disabled]="publishing || !formValid">{{ (publishing ? 'Publication…' : 'Publier la demande') | t }}</button>
          </div>
        </form>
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
          <select [(ngModel)]="filterCity" (change)="loadOpen()" [attr.aria-label]="'Ville' | t">
            <option [ngValue]="null">{{ 'Toutes les villes' | t }}</option>
            @for (c of cities; track c.id) { <option [ngValue]="c.id">{{ c.name | t }}</option> }
          </select>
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
  styles: [`
    .jb { max-width: 680px; margin: 20px auto 40px; padding: 0 12px; }
    .jb-head h1 { display: flex; align-items: center; gap: 10px; font-size: 24px; margin: 0 0 4px; }
    .jb-head p { margin: 0 0 16px; }
    .jb-ic { width: 40px; height: 40px; border-radius: 50%; background: #0B9488; color: #fff; display: inline-flex; align-items: center; justify-content: center; }
    .jb-back { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; margin-bottom: 12px; }
    .jb-compose-cta { display: flex; align-items: center; gap: 10px; width: 100%; border: none; cursor: pointer; text-align: start; margin-bottom: 16px; font: inherit; }
    .jb-cta-input { flex: 1; background: var(--bg); border-radius: 20px; padding: 10px 14px; color: var(--muted); font-size: 16px; }
    .jb-compose-cta:hover .jb-cta-input { background: var(--hover-bg); }
    .jb-form { margin-bottom: 16px; padding: 16px; }
    .jb-form h2 { font-size: 18px; margin: 0 0 12px; }
    .jb-form label { margin-bottom: 10px; }
    .jb-form label > input, .jb-form label > select, .jb-form label > textarea { margin-top: 4px; font-weight: 400; }
    .jb-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .jb-urgent-toggle { display: flex; align-items: center; gap: 8px; font-weight: 400; cursor: pointer; background: #FFF5F5; border-radius: 8px; padding: 10px 12px; }
    .jb-urgent-toggle span { display: inline-flex; align-items: center; gap: 4px; }
    .jb-urgent-toggle app-icon { color: #C4122F; }
    .jb-photos { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 10px; }
    .jb-thumb { position: relative; width: 84px; height: 84px; border-radius: 8px; overflow: hidden; }
    .jb-thumb img { width: 100%; height: 100%; object-fit: cover; }
    .jb-thumb button { position: absolute; top: 4px; inset-inline-end: 4px; width: 24px; height: 24px; border-radius: 50%; border: none; background: rgba(0,0,0,.6); color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
    .jb-add-photo { width: 84px; height: 84px; border-radius: 8px; border: 1px dashed var(--line); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; color: var(--muted); cursor: pointer; font-weight: 600; font-size: 12px; margin: 0; }
    .jb-add-photo:hover { background: var(--hover); }
    .jb-add-photo app-icon { color: #45BD62; }
    .jb-form-actions { display: flex; justify-content: flex-end; gap: 8px; }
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
    @media (max-width: 560px) { .jb-row { grid-template-columns: 1fr; } .jb-gallery img { height: 110px; } }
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

  filterCity: number | null = null;
  filterUrgent = false;

  composing = false;
  publishing = false;
  formError = '';
  form = this.emptyForm();
  previews: { file: File; url: string }[] = [];
  readonly today = new Date().toISOString().slice(0, 10);

  replyFor: string | null = null;
  replyText = '';
  replying = false;
  replyError = '';

  get visible(): JobRequest[] {
    if (this.focus) return this.focusJob ? [this.focusJob] : [];
    return this.tab === 'forYou' ? this.openJobs : this.myJobs;
  }
  get formValid() {
    return this.form.tradeId != null && this.form.title.trim().length >= 5 && this.form.description.trim().length >= 10;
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
      next: j => { this.focusJob = j; if (!this.focus) this.loadLists(); else this.loading = false; },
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
    this.api.openJobRequests({ cityId: this.filterCity, urgent: this.filterUrgent }).subscribe(l => this.openJobs = l);
  }

  statusLabel(j: JobRequest) { return j.status === 0 ? t('Ouverte') : j.status === 1 ? t('Attribuée') : t('Clôturée'); }
  /** Montant en dinars (« 900 DT »), chiffres et séparateurs selon la langue. */
  money(n: number) {
    const amount = num(Math.round(n * 100) / 100, { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ');
    return t('{amount} DT', { amount });
  }

  // ---------- Publication ----------
  private emptyForm() {
    return { tradeId: null as number | null, cityId: null as number | null, title: '', description: '', budget: null as number | null, preferredDate: '', isUrgent: false };
  }

  addPhotos(ev: Event) {
    const input = ev.target as HTMLInputElement;
    for (const f of Array.from(input.files ?? [])) {
      if (this.previews.length >= 6) break;
      if (!f.type.startsWith('image/')) continue;
      if (f.size > 5 * 1024 * 1024) { this.formError = t('« {name} » dépasse 5 Mo.', { name: f.name }); continue; }
      this.previews.push({ file: f, url: URL.createObjectURL(f) });
    }
    input.value = '';
  }
  removePhoto(i: number) { URL.revokeObjectURL(this.previews[i].url); this.previews.splice(i, 1); }

  resetForm() {
    this.previews.forEach(p => URL.revokeObjectURL(p.url));
    this.previews = [];
    this.form = this.emptyForm();
    this.formError = '';
    this.composing = false;
  }

  publish() {
    if (!this.formValid || this.publishing) return;
    this.publishing = true;
    this.formError = '';
    const files = this.previews.map(p => p.file);
    (files.length ? this.api.uploadFiles(files) : of({ urls: [] as string[] })).pipe(
      switchMap(up => this.api.createJobRequest({
        tradeId: this.form.tradeId!, cityId: this.form.cityId, title: this.form.title.trim(),
        description: this.form.description.trim(), budget: this.form.budget || null, isUrgent: this.form.isUrgent,
        preferredDate: this.form.preferredDate || null, photoUrls: up.urls
      }))
    ).subscribe({
      next: j => {
        this.publishing = false;
        // La liste peut déjà contenir la demande si son chargement s'est terminé après la création.
        this.myJobs = [j, ...this.myJobs.filter(x => x.id !== j.id)];
        this.tab = 'mine';
        this.resetForm();
        this.toast.show(j.city
          ? t('Demande publiée. Les artisans « {trade} » de {city} sont prévenus.', { trade: t(j.trade), city: t(j.city) })
          : t('Demande publiée. Les artisans « {trade} » sont prévenus.', { trade: t(j.trade) }));
      },
      error: (e: HttpErrorResponse) => {
        this.publishing = false;
        this.formError = typeof e.error === 'string' && e.error ? t(e.error) : t('La demande n’a pas pu être publiée. Vérifiez les champs.');
      }
    });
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
        this.replyError = typeof e.error === 'string' && e.error ? t(e.error) : t('Réponse impossible. Réessayez.');
      }
    });
  }
}
