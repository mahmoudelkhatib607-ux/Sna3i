import { DatePipe } from '@angular/common';
import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { AdminListing, AdminUserReport, AdminUserSheet } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { ToastService } from '../../shared/toast.service';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { num, t } from '../../core/i18n/i18n';
import { priceText } from '../marketplace/catalog';
import { AdminBadgesService } from './admin-badges.service';
import { actionKind, listingState, suspendReasons, warnReasons, withdrawReasons } from './admin-action-text';
import { AuthService } from '../../core/services/auth.service';
import { Decision, Duration, ReasonDialogComponent, suspensionDurations } from './reason-dialog.component';

type Tab = 'reports' | 'posts' | 'listings' | 'reviews' | 'quotes';
type Ask = { kind: 'warn' | 'suspend' | 'feature' } | { kind: 'withdraw'; listingId: string; title: string };

/** Fiche complète d'un compte : ce qu'il publie, ce qu'on lui reproche, ce que l'administration a déjà fait. */
@Component({
  selector: 'app-admin-user-sheet',
  imports: [DatePipe, RouterLink, AvatarComponent, IconComponent, ReasonDialogComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <a class="back" [routerLink]="auth.isAdmin ? '/admin/utilisateurs' : '/admin/signalements'"><app-icon name="chevronLeft" [size]="16" class="rtl-flip" /> {{ (auth.isAdmin ? 'Utilisateurs' : 'Signalements') | t }}</a>
  @if (failed) { <div class="card empty-state"><p>{{ failed }}</p></div> }
  @if (s; as s) {
    <section class="card top">
      <app-avatar [name]="s.user.fullName" [src]="s.user.avatarUrl" [size]="84" />
      <div class="who">
        <h1 dir="auto">{{ s.user.fullName }}</h1>
        <div>{{ about }}</div>
        <div class="muted small"><bdi>{{ s.user.email }}</bdi>@if (s.user.phoneNumber) { · <bdi dir="ltr">{{ s.user.phoneNumber }}</bdi> }
          @if (s.user.lastSeenAt) { · {{ 'vu le {date}' | t: { date: (s.user.lastSeenAt | date:'d MMM y') } }} }</div>
        <div class="tags">
          @if (s.user.isSuspended) { <span class="a-st red">{{ s.user.suspendedUntil ? ('Suspendu jusqu’au {date}' | t: { date: (s.user.suspendedUntil | date:'d MMM, HH:mm') }) : ('Suspendu' | t) }}</span> }
          @if (s.user.featuredUntil) { <span class="a-st warm">{{ 'Mis en avant jusqu’au {date}' | t: { date: (s.user.featuredUntil | date:'d MMM') } }}</span> }
          @if (s.isVerified) { <span class="a-st">{{ 'Vérifié' | t }}</span> }
          @if (s.openReportsCount) { <span class="a-st warm">{{ s.openReportsCount | tn: '{n} signalement à traiter' : '{n} signalements à traiter' }}</span> }
        </div>
        @if (s.user.isSuspended && s.user.suspensionReason) { <div class="small">{{ 'Motif :' | t }} <span dir="auto">{{ s.user.suspensionReason }}</span></div> }
      </div>
      <div class="a-acts a-end">
        @if (artisan) { <a class="btn btn-ghost" [routerLink]="['/artisans', s.user.id]"><app-icon name="eye" [size]="18" /> {{ 'Voir le profil' | t }}</a> }
        @if (artisan && auth.isAdmin && !s.user.isSuspended) {
          @if (s.user.featuredUntil) { <button class="btn btn-ghost" [disabled]="busy" (click)="stopFeaturing()"><app-icon name="trophy" [size]="18" /> {{ 'Ne plus mettre en avant' | t }}</button> }
          @else { <button class="btn btn-ghost" [disabled]="busy" (click)="open({ kind: 'feature' })"><app-icon name="trophy" [size]="18" /> {{ 'Mettre en avant' | t }}</button> }
        }
        @if (!staff) {
          <button class="btn btn-ghost" [disabled]="busy" (click)="open({ kind: 'warn' })"><app-icon name="campaign" [size]="18" /> {{ 'Avertir' | t }}</button>
          @if (!auth.isAdmin) {}
          @else if (s.user.isSuspended) { <button class="btn btn-secondary" [disabled]="busy" (click)="reactivate()"><app-icon name="checkCircle" [size]="18" /> {{ 'Réactiver' | t }}</button> }
          @else { <button class="btn a-danger" [disabled]="busy" (click)="open({ kind: 'suspend' })"><app-icon name="block" [size]="18" /> {{ 'Suspendre' | t }}</button> }
        }
      </div>
    </section>

    <div class="mini">@for (m of minis; track m.label) { <div class="card"><strong>{{ m.value }}</strong><span class="muted small">{{ m.label }}</span></div> }</div>

    <div class="cols">
      <section class="card">
        <div class="tabs" role="tablist">
          @for (x of tabs; track x.id) { <button role="tab" [attr.aria-selected]="tab === x.id" [class.on]="tab === x.id" (click)="show(x.id)">{{ x.label }}</button> }
        </div>
        @switch (tab) {
          @case ('reports') {
            @for (r of s.reports; track r.id) {
              <div class="a-log">
                <span class="a-ic" [class.red]="r.status === 0"><app-icon name="flag" [size]="20" /></span>
                <div>
                  <strong>{{ r.reason | t }}</strong> <span class="a-st gray">{{ target(r) }}</span> @if (r.status) { <span class="a-st gray">{{ (r.status === 1 ? 'Traité' : 'Rejeté') | t }}</span> }
                  @if (r.excerpt) { <p dir="auto">« {{ r.excerpt }} »</p> }
                  <p>{{ r.reporterName ? ('signalé par {name}' | t: { name: r.reporterName }) : ('Repéré automatiquement' | t) }}@if (r.details) { — <span dir="auto">{{ r.details }}</span> }</p>
                  @if (r.status === 0) {
                    <div class="a-acts acts">
                      <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="dismiss(r)">{{ 'Rejeter' | t }}</button>
                      @if (r.targetType === 3) { <button class="btn btn-sm a-danger" [disabled]="busy" (click)="open({ kind: 'withdraw', listingId: r.targetId, title: r.excerpt || '' })">{{ 'Retirer l’annonce' | t }}</button> }
                      @else if (r.targetType !== 1) { <button class="btn btn-sm a-danger" [disabled]="busy" (click)="remove(r)">{{ 'Supprimer le contenu' | t }}</button> }
                    </div>
                  }
                </div>
                <time>{{ r.createdAt | date:'d MMM' }}</time>
              </div>
            } @empty { <p class="muted">{{ 'Aucun signalement reçu.' | t }}</p> }
          }
          @case ('posts') {
            @for (p of s.posts; track p.id) {
              <a class="a-log line" [routerLink]="['/publications', p.id]">
                @if (p.photo && !video(p.photo)) { <img [src]="p.photo" alt="" loading="lazy" /> } @else { <span class="a-ic"><app-icon [name]="p.photo ? 'video' : 'edit'" [size]="20" /></span> }
                <div><span dir="auto">{{ p.text || ('(sans texte)' | t) }}</span><p>{{ p.likes | tn: '{n} réaction' : '{n} réactions' }} · {{ p.comments | tn: '{n} commentaire' : '{n} commentaires' }}</p></div>
                <time>{{ p.createdAt | date:'d MMM y' }}</time>
              </a>
            } @empty { <p class="muted">{{ 'Aucune publication.' | t }}</p> }
          }
          @case ('listings') {
            @for (l of s.listings; track l.id) {
              @let st = stateOf(l);
              <div class="a-log line">
                <img [src]="l.photo" alt="" loading="lazy" />
                <div><a [routerLink]="['/marketplace', l.id]" dir="auto"><strong>{{ l.title }}</strong></a><p>{{ price(l.price) }} · {{ l.city | t }}</p>
                  <div class="a-acts acts"><span class="a-st {{ st.tone }}">{{ st.text }}</span>
                    @if (l.withdrawnAt) { <button class="btn btn-secondary btn-sm" [disabled]="busy" (click)="restore(l)">{{ 'Remettre' | t }}</button> }
                    @else { <button class="btn btn-sm a-danger" [disabled]="busy" (click)="open({ kind: 'withdraw', listingId: l.id, title: l.title })">{{ 'Retirer' | t }}</button> }</div></div>
                <time>{{ l.createdAt | date:'d MMM y' }}</time>
              </div>
            } @empty { <p class="muted">{{ 'Aucune annonce.' | t }}</p> }
          }
          @case ('reviews') {
            @for (r of s.reviews; track r.id) {
              <div class="a-log">
                <span class="a-ic" [class.red]="r.isReported && !r.isHidden"><app-icon name="star" [size]="20" /></span>
                <div><strong>{{ r.client }}</strong> — {{ r.rating }}/5 @if (r.isHidden) { <span class="a-st gray">{{ 'Masqué' | t }}</span> } @else if (r.isReported) { <span class="a-st red">{{ 'Signalé' | t }}</span> }
                  @if (r.comment) { <p dir="auto">{{ r.comment }}</p> }
                  @if (!r.isHidden) { <div class="a-acts acts"><button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="hide(r.id)">{{ 'Masquer' | t }}</button></div> }</div>
                <time>{{ r.createdAt | date:'d MMM y' }}</time>
              </div>
            } @empty { <p class="muted">{{ 'Aucun avis reçu.' | t }}</p> }
          }
          @case ('quotes') {
            @for (q of s.quotes; track q.id) {
              <div class="a-log"><span class="a-ic"><app-icon name="quote" [size]="20" /></span>
                <div><strong dir="auto">{{ q.title }}</strong><p>{{ q.other }} · {{ price(q.total) }}</p><span class="a-st {{ quoteTone(q.status) }}">{{ quoteStatus(q.status) }}</span></div>
                <time>{{ q.createdAt | date:'d MMM y' }}</time></div>
            } @empty { <p class="muted">{{ 'Aucun devis.' | t }}</p> }
          }
        }
      </section>
      <section class="card">
        <h2>{{ 'Ce que l’administration a déjà fait' | t }}</h2>
        @for (a of s.actions; track a.id) {
          @let k = kind(a);
          <div class="a-log"><span class="a-ic" [class.red]="k.red"><app-icon [name]="k.icon" [size]="20" /></span>
            <div><strong>{{ k.short }}</strong>@if (a.subject) { <p dir="auto">« {{ a.subject | t }} »</p> } @if (a.reason) { <p dir="auto">{{ a.reason | t }}</p> }<p>{{ 'par {name}' | t: { name: a.adminName } }}</p></div>
            <time>{{ a.createdAt | date:'d MMM' }}</time></div>
        } @empty { <p class="muted">{{ 'Rien pour le moment.' | t }}</p> }
      </section>
    </div>

    @if (ask; as a) {
      @switch (a.kind) {
        @case ('warn') { <app-reason-dialog [heading]="'Avertir {name}' | t: { name: s.user.fullName }" [hint]="'La personne reçoit ce texte en notification. Son compte reste ouvert.' | t" [confirmLabel]="'Envoyer l’avertissement' | t" [suggestions]="warns" [busy]="busy" (confirmed)="warn($event)" (cancel)="close()" /> }
        @case ('suspend') { <app-reason-dialog [heading]="'Suspendre {name}' | t: { name: s.user.fullName }" [hint]="'La personne ne pourra plus se connecter. Son profil et ses publications sont cachés.' | t" [confirmLabel]="'Suspendre le compte' | t" [suggestions]="suspends" [durations]="durations" [days]="7" [danger]="true" [busy]="busy" (confirmed)="suspend($event)" (cancel)="close()" /> }
        @case ('feature') { <app-reason-dialog [heading]="'Mettre en avant {name}' | t: { name: s.user.fullName }" [hint]="'Cet artisan apparaît en premier dans la recherche, avec la mention « Mis en avant ».' | t" [confirmLabel]="'Mettre en avant' | t" [askReason]="false" [durations]="featureDurations" [days]="30" [busy]="busy" (confirmed)="feature($event)" (cancel)="close()" /> }
        @case ('withdraw') { <app-reason-dialog [heading]="'Retirer cette annonce ?' | t" [hint]="'« {title} » ne sera plus visible. Le vendeur reçoit le motif.' | t: { title: a.title }" [confirmLabel]="'Retirer l’annonce' | t" [suggestions]="withdraws" [danger]="true" [busy]="busy" (confirmed)="withdraw(a.listingId, $event)" (cancel)="close()" /> }
      }
    }
  } @else if (!failed) { <p class="muted">{{ 'Chargement…' | t }}</p> }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    h2 { font-size: 17px; margin: 0; }
    .back { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; margin-bottom: 10px; }
    .top { display: flex; align-items: center; gap: 16px; flex-wrap: wrap; padding: 16px; }
    .who { flex: 1 1 260px; min-width: 0; overflow-wrap: anywhere; }
    .who h1 { margin: 0 0 2px; font-size: 24px; }
    .tags { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
    .mini { display: grid; grid-template-columns: repeat(auto-fit, minmax(110px, 1fr)); gap: 12px; margin: 14px 0; }
    .mini .card { padding: 12px; text-align: center; }
    .mini strong { display: block; font-size: 22px; }
    .cols { display: grid; grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr); gap: 14px; align-items: start; }
    .cols .card { padding: 14px 16px; }
    .tabs { display: flex; gap: 4px; overflow-x: auto; border-bottom: 1px solid var(--line-soft); margin: -6px 0 6px; scrollbar-width: none; }
    .tabs button { border: none; background: none; cursor: pointer; padding: 12px; font-weight: 600; font-size: 15px; color: var(--muted); border-bottom: 3px solid transparent; white-space: nowrap; }
    .tabs button.on { color: var(--blue-text); border-color: var(--blue); }
    .line img { width: 56px; height: 56px; border-radius: 6px; object-fit: cover; flex: none; }
    a.line { color: inherit; text-decoration: none; }
    .line a { color: var(--ink); }
    .acts { margin-top: 6px; align-items: center; }
    @media (max-width: 1000px) { .cols { grid-template-columns: minmax(0, 1fr); } }
    @media (max-width: 768px) {
      .back { margin: 0 12px 10px; }
      .mini { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1px; margin: 8px 0; }
      .cols { gap: 8px; }
      .top .a-acts { width: 100%; }
      .top .a-acts .btn { flex: 1 1 auto; }
    }
  `]
})
export class AdminUserSheetComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private badges = inject(AdminBadgesService);
  readonly auth = inject(AuthService);
  readonly durations = suspensionDurations();
  readonly featureDurations: Duration[] = [{ days: 7, label: t('7 jours') }, { days: 30, label: t('30 jours') }, { days: 90, label: t('90 jours') }];
  readonly kind = actionKind;
  readonly stateOf = listingState;
  readonly price = priceText;
  readonly warns = warnReasons();
  readonly suspends = suspendReasons();
  readonly withdraws = withdrawReasons();

  id = '';
  s: AdminUserSheet | null = null;
  failed = '';
  busy = false;
  tab: Tab = 'reports';
  tabs: { id: Tab; label: string }[] = [];
  minis: { label: string; value: string }[] = [];
  about = '';
  ask: Ask | null = null;

  constructor() {
    // D'une fiche à l'autre (historique, annonces), Angular garde ce composant : on suit l'adresse.
    inject(ActivatedRoute).paramMap.subscribe(p => { this.id = p.get('id')!; this.s = null; this.tab = 'reports'; this.close(); this.load(); });
  }

  get artisan() { return !!this.s?.user.roles.includes('Artisan'); }
  get admin() { return !!this.s?.user.roles.includes('Admin'); }
  /** Un membre de l'équipe n'est ni averti ni suspendu : on lui retire d'abord son accès. */
  get staff() { return this.admin || !!this.s?.user.roles.includes('Moderator'); }

  load() {
    const id = this.id;
    this.failed = '';
    this.api.adminUserSheet(id).subscribe({
      next: s => { if (id === this.id) this.fill(s); },
      error: e => this.failed = e.status === 404 ? t('Ce compte n’existe plus.') : apiError(e, t('La fiche n’a pas pu être chargée.'))
    });
  }

  private fill(s: AdminUserSheet) {
    const first = !this.s;
    this.s = s;
    const artisan = this.artisan;
    const role = this.admin ? t('Administrateur') : this.staff ? t('Modérateur') : artisan ? s.trades.map(x => t(x)).join(', ') || t('Artisan') : t('Client');
    const date = new DatePipe(this.locale).transform(s.user.createdAt, 'MMMM y');
    this.about = [role, s.user.cityName ? t(s.user.cityName) : '', t('inscrit en {date}', { date })].filter(Boolean).join(' · ');
    this.minis = [
      { label: t('Publications'), value: num(s.postsCount) }, { label: t('Annonces'), value: num(s.listingsCount) },
      ...(artisan ? [{ label: t('Note ({n} avis)', { n: s.reviewsCount }), value: s.reviewsCount ? num(s.rating, { maximumFractionDigits: 1 }) : '—' }]
        : [{ label: t('Demandes de travaux'), value: num(s.jobRequestsCount) }]),
      { label: artisan ? t('Devis envoyés') : t('Devis reçus'), value: num(s.quotesCount) }, { label: t('Devis acceptés'), value: num(s.acceptedQuotesCount) },
      { label: t('Signalements à traiter'), value: num(s.openReportsCount) }
    ];
    this.tabs = [
      { id: 'reports', label: t('Signalements') }, { id: 'posts', label: t('Publications') }, { id: 'listings', label: t('Annonces') },
      ...(artisan ? [{ id: 'reviews' as const, label: t('Avis reçus') }] : []), { id: 'quotes', label: t('Devis') }
    ];
    // Sans signalement, on ouvre sur ce que la personne publie.
    if (first && !s.reports.length) this.tab = s.postsCount ? 'posts' : s.listingsCount ? 'listings' : s.quotesCount ? 'quotes' : 'reports';
  }
  private get locale() { return document.documentElement.lang === 'fr' ? 'fr' : 'ar-TN'; }

  show(tab: Tab) { this.tab = tab; }
  open(ask: Ask) { this.ask = ask; }
  close() { this.ask = null; }
  target(r: AdminUserReport) { return [t('Publication'), t('Profil'), t('Commentaire'), t('Annonce'), t('Demande de travaux'), t('Story')][r.targetType]; }
  video(url: string) { return /\.(mp4|webm|mov)$/i.test(url); }
  quoteStatus(s: number) { return [t('En attente'), t('Accepté'), t('Refusé'), t('Travaux en cours'), t('Terminé'), t('Annulé')][s]; }
  quoteTone(s: number) { return s === 1 || s === 3 || s === 4 ? '' : s === 0 ? 'warm' : 'gray'; }

  warn(d: Decision) { this.act(this.api.adminWarnUser(this.id, d.reason), t('Avertissement envoyé.')); }
  feature(d: Decision) { this.act(this.api.adminFeature(this.id, d.days ?? 30), t('Artisan mis en avant.')); }
  stopFeaturing() { this.act(this.api.adminStopFeaturing(this.id), t('Mise en avant arrêtée.')); }
  suspend(d: Decision) { this.act(this.api.adminSuspendUser(this.id, d.reason, d.days), t('Compte suspendu.')); }
  reactivate() { this.act(this.api.adminReactivateUser(this.id), t('Compte réactivé.')); }
  withdraw(id: string, d: Decision) { this.act(this.api.adminWithdrawListing(id, d.reason), t('Annonce retirée.')); }
  restore(l: AdminListing) { this.act(this.api.adminRestoreListing(l.id), t('Annonce remise en ligne.')); }
  hide(id: string) { this.act(this.api.adminHideReview(id), t('Avis masqué.')); }
  dismiss(r: AdminUserReport) { this.act(this.api.adminResolveReport(r.id, 'dismiss'), t('Signalement rejeté.')); }
  remove(r: AdminUserReport) {
    if (confirm(t('Supprimer définitivement ce contenu ?'))) this.act(this.api.adminResolveReport(r.id, 'delete'), t('Contenu supprimé.'));
  }

  private act(call: ReturnType<ApiService['adminWarnUser']>, done: string) {
    this.busy = true;
    call.subscribe({
      next: () => { this.busy = false; this.close(); this.toast.show(done); this.load(); this.badges.refresh(); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
