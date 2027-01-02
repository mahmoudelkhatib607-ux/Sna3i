import { Component, DestroyRef, ElementRef, OnInit, ViewChild, inject, ChangeDetectionStrategy } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { switchMap, tap } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { PageMeta } from '../../core/services/page-meta.service';
import { Listing, ListingCard, ListingStatus } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { AvatarComponent } from '../../shared/avatar.component';
import { DialogService } from '../../shared/dialogs.component';
import { IconComponent } from '../../shared/icon.component';
import { MediaViewerComponent } from '../../shared/media-viewer.component';
import { StaticMapComponent } from '../../shared/static-map.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { IS_RTL, t } from '../../core/i18n/i18n';
import { categoryName, conditionName, priceText, publishedText } from './catalog';
import { ListingCardComponent } from './listing-card.component';

/** Page d'une annonce : photos, prix, message au vendeur, détails, lieu approximatif et vendeur. */
@Component({
  selector: 'app-listing-page',
  imports: [DatePipe, FormsModule, RouterLink, AvatarComponent, IconComponent, MediaViewerComponent, StaticMapComponent, ListingCardComponent, I18N],
  host: { '(document:click)': 'closeMenu()' },
  template: `
  @if (l; as l) {
    <div class="lp">
      <section class="lp-photos">
        <div class="lp-blur" [style.background-image]="'url(' + l.photos[index] + ')'"></div>
        <a class="lp-round lp-close m-hide" routerLink="/marketplace" [attr.aria-label]="'Retour à Marketplace' | t"><app-icon name="close" [size]="22" /></a>
        <div class="lp-track" #track (scroll)="onScroll()">
          @for (p of l.photos; track $index; let i = $index) {
            <button class="lp-slide" (click)="zoom(i)" [attr.aria-label]="'Agrandir la photo' | t"><img [src]="p" alt="" [attr.loading]="i ? 'lazy' : null" /></button>
          }
        </div>
        @if (l.photos.length > 1) {
          @if (index > 0) { <button class="lp-round lp-prev" (click)="go(index - 1)" [attr.aria-label]="'Précédent' | t"><app-icon name="chevronLeft" [size]="24" class="rtl-flip" /></button> }
          @if (index < l.photos.length - 1) { <button class="lp-round lp-next" (click)="go(index + 1)" [attr.aria-label]="'Suivant' | t"><app-icon name="chevronRight" [size]="24" class="rtl-flip" /></button> }
          <div class="lp-thumbs">
            @for (p of l.photos; track $index; let i = $index) {
              <button [class.on]="i === index" (click)="go(i)" [attr.aria-label]="'Photo {n}' | t: { n: i + 1 }"><img [src]="p" alt="" loading="lazy" /></button>
            }
          </div>
        }
      </section>

      <section class="lp-panel">
        <div class="lp-block">
          <h1 dir="auto">{{ l.title }}</h1>
          <p class="lp-price">
            <strong>{{ price(l.price) }}</strong>
            @if (l.previousPrice) { <s>{{ price(l.previousPrice) }}</s> }
            <span>· {{ (l.status === 2 ? 'Vendu' : l.status === 1 ? 'Réservé' : 'Disponible') | t }}</span>
          </p>
          <p class="muted lp-when">{{ published(l.createdAt) }} · {{ l.city | t }}</p>
          @if (l.isWithdrawn) {
            <p class="lp-off"><strong>{{ 'Retirée par YedPro' | t }}</strong><br />{{ 'Motif :' | t }} <span dir="auto">{{ l.withdrawalReason }}</span></p>
          }

          @if (l.isMine) {
            <div class="lp-mine">
              @if (l.isWithdrawn) {} @else if (l.status !== 2) {
                <button class="btn btn-primary" [disabled]="busy" (click)="mark(2)"><app-icon name="check" [size]="18" /> {{ 'Marquer comme vendu' | t }}</button>
                <button class="btn btn-ghost" [disabled]="busy" (click)="mark(l.status === 1 ? 0 : 1)">{{ (l.status === 1 ? 'Rendre disponible' : 'Marquer comme réservé') | t }}</button>
              } @else {
                <button class="btn btn-primary" [disabled]="busy" (click)="mark(0)">{{ 'Remettre en vente' | t }}</button>
              }
              <a class="btn btn-ghost" [routerLink]="['/marketplace', l.id, 'modifier']"><app-icon name="edit" [size]="18" /> {{ 'Modifier' | t }}</a>
              <button class="btn btn-ghost" (click)="share()"><app-icon name="share" [size]="18" /> {{ 'Partager' | t }}</button>
              <button class="btn btn-ghost" [disabled]="busy" (click)="remove()"><app-icon name="trash" [size]="18" /> {{ 'Supprimer' | t }}</button>
            </div>
          } @else {
            @if (l.myConversationId) {
              <div class="lp-sent">
                <span><app-icon name="checkCircle" [size]="20" /> {{ 'Message envoyé à {name}' | t: { name: l.seller.name } }}</span>
                <a class="btn btn-primary btn-block" [routerLink]="['/messages', l.myConversationId]"><app-icon name="chat" [size]="18" /> {{ 'Voir la discussion' | t }}</a>
              </div>
            } @else if (l.status !== 2 && !l.isWithdrawn) {
              @if (auth.isLoggedIn()) {
                <form class="lp-msg" (ngSubmit)="send()">
                  <label for="lp-text"><app-icon name="chat" [size]="18" /> {{ 'Envoyer un message au vendeur' | t }}</label>
                  <textarea id="lp-text" name="text" rows="2" maxlength="2000" [(ngModel)]="text" dir="auto"></textarea>
                  @if (error) { <p class="error" role="alert">{{ error }}</p> }
                  <button class="btn btn-primary btn-block" [disabled]="busy || !text.trim()">{{ (busy ? 'Envoi…' : 'Envoyer un message') | t }}</button>
                </form>
              } @else {
                <a class="btn btn-primary btn-block" routerLink="/login"><app-icon name="chat" [size]="18" /> {{ 'Se connecter pour écrire au vendeur' | t }}</a>
              }
            }
            <div class="lp-acts">
              <button (click)="save()"><span><app-icon [name]="l.saved ? 'bookmark' : 'bookmarkOutline'" [size]="22" /></span>{{ (l.saved ? 'Enregistrée' : 'Enregistrer') | t }}</button>
              <button (click)="share()"><span><app-icon name="share" [size]="22" /></span>{{ 'Partager' | t }}</button>
              <div class="lp-more" (click)="$event.stopPropagation()">
                <button (click)="menu = !menu"><span><app-icon name="more" [size]="22" /></span>{{ 'Plus' | t }}</button>
                @if (menu) {
                  <div class="menu-pop">
                    <button class="menu-item" (click)="report()"><app-icon name="flag" [size]="20" /> {{ 'Signaler l’annonce' | t }}</button>
                    <button class="menu-item" (click)="block()"><app-icon name="block" [size]="20" /> {{ 'Bloquer {name}' | t: { name: l.seller.name } }}</button>
                  </div>
                }
              </div>
            </div>
          }
        </div>

        <div class="lp-block">
          <h2>{{ 'Détails' | t }}</h2>
          <dl>
            <dt>{{ 'État' | t }}</dt><dd>{{ condition(l.condition) }}</dd>
            <dt>{{ 'Catégorie' | t }}</dt><dd><a routerLink="/marketplace" [queryParams]="{ categorie: l.category }">{{ category(l.category) }}</a></dd>
          </dl>
          @if (l.description) { <p class="lp-desc" dir="auto">{{ l.description }}</p> }
        </div>

        <div class="lp-block">
          <div class="lp-map"><app-static-map [coords]="l.latitude + ',' + l.longitude" [zoom]="12" [around]="true" /></div>
          <strong>{{ l.city | t }}, {{ l.governorate | t }}</strong>
          <p class="muted small">{{ 'Le lieu est approximatif' | t }}</p>
        </div>

        <div class="lp-block">
          <h2>{{ 'Informations sur le vendeur' | t }}</h2>
          <div class="lp-seller">
            <app-avatar [name]="l.seller.name" [src]="l.seller.avatarUrl" [size]="52" />
            <div>
              @if (l.seller.isArtisan) { <a [routerLink]="['/artisans', l.seller.id]"><strong>{{ l.seller.name }}</strong></a> } @else { <strong>{{ l.seller.name }}</strong> }
              @if (l.seller.isVerified) { <span class="verified-badge" [title]="'Artisan vérifié' | t"><app-icon name="check" [size]="10" /></span> }
              @if (l.seller.reviewsCount) { <span class="lp-rate"><app-icon name="star" [size]="14" /> {{ l.seller.rating.toFixed(1) }} ({{ l.seller.reviewsCount }})</span> }
              <small class="muted">{{ 'Sur YedPro depuis {date}' | t: { date: (l.seller.memberSince | date:'MMMM y')! } }}</small>
            </div>
          </div>
          @if (l.seller.isArtisan) { <a class="btn btn-ghost btn-block" [routerLink]="['/artisans', l.seller.id]">{{ 'Voir le profil de l’artisan' | t }}</a> }
        </div>

        <div class="lp-block">
          <h2>{{ 'Achetez et vendez en sécurité' | t }}</h2>
          <ul class="lp-tips">
            <li>{{ 'Rencontrez-vous dans un lieu public ou sur le chantier, jamais seul.' | t }}</li>
            <li>{{ 'Vérifiez et essayez l’article avant de payer.' | t }}</li>
            <li>{{ 'N’envoyez jamais d’argent ni de code à l’avance.' | t }}</li>
          </ul>
        </div>

        @for (g of groups; track g.title) {
          @if (g.items.length) {
            <div class="lp-block">
              <h2>{{ g.title }}</h2>
              <div class="lp-grid">@for (o of g.items; track o.id) { <app-listing-card [item]="o" /> }</div>
            </div>
          }
        }
      </section>
    </div>
    @if (viewer >= 0) { <app-media-viewer [media]="l.photos" [index]="viewer" (closed)="closeViewer()" /> }
  } @else if (missing) {
    <div class="card empty-state lp-missing">
      <div class="empty-ic"><app-icon name="market" [size]="36" /></div>
      <h3>{{ 'Cette annonce n’est plus disponible' | t }}</h3>
      <a class="btn btn-primary" routerLink="/marketplace">{{ 'Voir les annonces' | t }}</a>
    </div>
  } @else { <p class="muted lp-missing">{{ 'Chargement…' | t }}</p> }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .lp { display: flex; height: calc(100vh - var(--topbar-h)); }
    .lp-photos { position: relative; flex: 1; min-width: 0; background: #1C1E21; overflow: hidden; display: flex; flex-direction: column; }
    .lp-blur { position: absolute; inset: -40px; background: center / cover; filter: blur(28px) brightness(.55); }
    .lp-track { position: relative; flex: 1; min-height: 0; display: flex; overflow-x: auto; scroll-snap-type: x mandatory; scrollbar-width: none; }
    .lp-track::-webkit-scrollbar { display: none; }
    .lp-slide { flex: 0 0 100%; height: 100%; min-width: 0; scroll-snap-align: center; scroll-snap-stop: always; border: none; background: none; padding: 0; cursor: zoom-in; display: flex; align-items: center; justify-content: center; }
    .lp-slide img { max-width: 100%; max-height: 100%; width: 100%; height: 100%; object-fit: contain; }
    .lp-round { position: absolute; z-index: 2; width: 44px; height: 44px; border: none; border-radius: 50%; padding: 0; background: rgba(255,255,255,.9); color: #1C1E21; display: flex; align-items: center; justify-content: center; cursor: pointer; }
    .lp-round:hover { background: #fff; }
    .lp-close { top: 14px; inset-inline-start: 14px; }
    .lp-prev { top: calc(50% - 40px); inset-inline-start: 14px; }
    .lp-next { top: calc(50% - 40px); inset-inline-end: 14px; }
    .lp-thumbs { position: relative; display: flex; justify-content: safe center; gap: 8px; padding: 12px; overflow-x: auto; }
    .lp-thumbs button { flex: 0 0 52px; height: 52px; border: 2px solid transparent; border-radius: 8px; padding: 0; overflow: hidden; background: none; opacity: .6; cursor: pointer; }
    .lp-thumbs button.on { border-color: #fff; opacity: 1; }
    .lp-thumbs img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .lp-panel { width: 380px; flex-shrink: 0; overflow-y: auto; background: #fff; }
    .lp-block { padding: 16px; border-bottom: 1px solid var(--line-soft); }
    h1 { font-size: 24px; margin: 0 0 6px; overflow-wrap: anywhere; }
    h2 { font-size: 17px; margin: 0 0 10px; }
    .lp-off { background: #FDE8EB; color: #B3122A; border-radius: 8px; padding: 10px 12px; margin: 8px 0 0; overflow-wrap: anywhere; }
    .lp-price { font-size: 17px; margin: 0; }
    .lp-price s { color: var(--muted); margin-inline: 6px; }
    .lp-when { margin: 4px 0 14px; }
    .lp-mine { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
    .lp-mine .btn { min-width: 0; padding: 0 6px; font-size: 14px; }
    .lp-mine .btn-primary { grid-column: 1 / -1; }
    .lp-msg { border: 1px solid var(--line-soft); box-shadow: var(--shadow); border-radius: 10px; padding: 12px; }
    .lp-msg label { display: flex; align-items: center; gap: 6px; font-size: 15px; margin-bottom: 8px; }
    .lp-msg textarea { min-height: 58px; margin-bottom: 8px; }
    .lp-sent > span { display: flex; align-items: center; gap: 6px; color: #1E7B34; font-weight: 600; margin-bottom: 10px; }
    .lp-acts { display: flex; gap: 8px; margin-top: 14px; }
    .lp-acts > * { flex: 1; }
    .lp-acts button:not(.menu-item) { width: 100%; border: none; background: none; padding: 0; color: var(--ink); font-size: 13px; font-weight: 600; display: flex; flex-direction: column; align-items: center; gap: 6px; cursor: pointer; }
    .lp-acts button > span { width: 40px; height: 40px; border-radius: 50%; background: var(--btn-gray); display: flex; align-items: center; justify-content: center; }
    .lp-acts button:hover > span { background: var(--btn-gray-hover); }
    .lp-more { position: relative; }
    .lp-more .menu-pop { inset-inline-end: 0; top: calc(100% + 4px); min-width: 250px; }
    dl { display: grid; grid-template-columns: auto 1fr; gap: 8px 24px; margin: 0; }
    dt { font-weight: 600; } dd { margin: 0; }
    .lp-desc { white-space: pre-wrap; overflow-wrap: anywhere; margin: 14px 0 0; }
    .lp-map { height: 170px; border-radius: 10px; overflow: hidden; margin-bottom: 10px; }
    .lp-block p.small { margin: 2px 0 0; }
    .lp-seller { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
    .lp-seller a { color: var(--ink); }
    .lp-seller small { display: block; margin-top: 2px; }
    .lp-rate { display: inline-flex; align-items: center; gap: 3px; margin-inline-start: 8px; font-size: 13px; }
    .lp-rate app-icon { color: #F7B928; }
    .lp-tips { margin: 0; padding-inline-start: 20px; line-height: 1.6; }
    .lp-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 16px 10px; }
    .lp-missing { max-width: 500px; margin: 24px auto; }
    @media (max-width: 1000px) and (min-width: 769px) { .lp-panel { width: 330px; } }
    @media (max-width: 768px) {
      .lp { display: block; height: auto; }
      .lp-track { height: min(78vw, 60vh); }
      .lp-prev, .lp-next { display: none; }
      .lp-thumbs { padding: 8px; background: #fff; justify-content: flex-start; }
      .lp-thumbs button.on { border-color: var(--blue); }
      .lp-panel { width: 100%; overflow: visible; }
      .lp-block { border-bottom: 6px solid var(--gap); }
      .lp-block:last-child { border-bottom: none; }
      h1 { font-size: 22px; }
      .lp-msg .btn, .lp-sent .btn { height: 44px; }
      .lp-missing { margin: 0 auto; padding: 24px; }
    }
  `]
})
export class ListingPageComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private alive = inject(DestroyRef);
  private dialogs = inject(DialogService);
  private toast = inject(ToastService);
  private meta = inject(PageMeta);
  auth = inject(AuthService);
  @ViewChild('track') track?: ElementRef<HTMLElement>;

  price = priceText;
  published = publishedText;
  condition = conditionName;
  category = categoryName;

  l: Listing | null = null;
  missing = false;
  index = 0;
  viewer = -1;
  menu = false;
  busy = false;
  error = '';
  text = t('Bonjour, est-ce toujours disponible ?');
  groups: { title: string; items: ListingCard[] }[] = [];

  ngOnInit() {
    this.route.paramMap.pipe(
      tap(() => { this.l = null; this.missing = false; this.index = 0; this.viewer = -1; this.error = ''; this.groups = []; }),
      switchMap(p => this.api.listing(p.get('id')!)),
      takeUntilDestroyed(this.alive)
    ).subscribe({
      next: l => {
        this.l = l;
        this.meta.set({ title: l.title, description: `${priceText(l.price)} · ${t(l.city)}. ${l.description ?? ''}`, image: l.photos[0] });
        this.loadOthers(l);
      },
      error: () => this.missing = true
    });
  }

  private loadOthers(l: Listing) {
    const of = { title: t('Autres annonces de ce vendeur'), items: [] as ListingCard[] };
    const like = { title: t('Annonces similaires'), items: [] as ListingCard[] };
    this.groups = [of, like];
    if (l.seller.activeListings > 1) this.api.listings({ sellerId: l.seller.id, size: 7 }).subscribe(x => of.items = x.filter(o => o.id !== l.id).slice(0, 6));
    this.api.listings({ category: l.category, size: 14 }).subscribe(x => like.items = x.filter(o => o.id !== l.id && !o.isMine).slice(0, 6));
  }

  // ---------- Photos ----------
  go(i: number) { const el = this.track!.nativeElement; el.scrollTo({ left: i * el.clientWidth * (IS_RTL ? -1 : 1), behavior: 'smooth' }); }
  onScroll() { const el = this.track!.nativeElement; this.index = Math.min(this.l!.photos.length - 1, Math.round(Math.abs(el.scrollLeft) / el.clientWidth)); }
  zoom(i: number) { this.viewer = i; }
  closeViewer() { this.viewer = -1; }
  closeMenu() { this.menu = false; }

  // ---------- Acheteur ----------
  send() {
    const l = this.l!;
    if (this.busy || !this.text.trim()) return;
    this.busy = true;
    this.error = '';
    this.api.contactSeller(l.id, this.text.trim()).subscribe({
      next: r => { this.busy = false; l.myConversationId = r.conversationId; },
      error: e => { this.busy = false; this.error = apiError(e, t('Le message n’est pas parti. Réessayez.')); }
    });
  }

  save() {
    const l = this.l!;
    if (!this.auth.isLoggedIn()) { this.router.navigateByUrl('/login'); return; }
    l.saved = !l.saved;
    (l.saved ? this.api.saveListing(l.id) : this.api.unsaveListing(l.id)).subscribe({
      next: () => this.toast.show(l.saved ? t('Annonce enregistrée.') : t('Annonce retirée des enregistrements.')),
      error: e => { l.saved = !l.saved; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }

  share() {
    const l = this.l!;
    this.dialogs.shareLink({ title: l.title, text: t('{title} : {price} à {city}, sur YedPro', { title: l.title, price: priceText(l.price), city: t(l.city) }), url: `${location.origin}/marketplace/${l.id}` });
  }

  report() {
    this.menu = false;
    if (!this.auth.isLoggedIn()) { this.router.navigateByUrl('/login'); return; }
    this.dialogs.openReport({ type: 3, id: this.l!.id, user: { id: this.l!.seller.id, name: this.l!.seller.name } });
  }
  block() {
    this.menu = false;
    if (!this.auth.isLoggedIn()) { this.router.navigateByUrl('/login'); return; }
    this.dialogs.confirmBlock({ id: this.l!.seller.id, name: this.l!.seller.name, onDone: () => this.router.navigateByUrl('/marketplace') });
  }

  // ---------- Vendeur ----------
  mark(status: ListingStatus) {
    this.busy = true;
    this.api.setListingStatus(this.l!.id, status).subscribe({
      next: () => { this.busy = false; this.l!.status = status; this.toast.show(t('Annonce mise à jour.')); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
  remove() {
    if (!confirm(t('Supprimer définitivement cette annonce ?'))) return;
    this.busy = true;
    this.api.deleteListing(this.l!.id).subscribe({
      next: () => { this.toast.show(t('Annonce supprimée.')); this.router.navigateByUrl('/marketplace/mes-annonces'); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
