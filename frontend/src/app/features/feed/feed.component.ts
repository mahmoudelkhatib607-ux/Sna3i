import { Component, OnDestroy, OnInit, ViewChild, inject, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { ReferenceService } from '../../core/services/reference.service';
import { AuthService } from '../../core/services/auth.service';
import { apiError } from '../../core/http/api-error';
import { City, Post, Trade } from '../../core/models/models';
import { ANYWHERE, Area, areaName } from '../../shared/place-picker.component';
import { ChatDockService } from '../messages/chat-dock.component';
import { PostCardComponent } from './post-card.component';
import { PostComposerComponent } from './post-composer.component';
import { FeedSidebarComponent } from './feed-sidebar.component';
import { StoriesComponent } from './stories.component';
import { ArtisanSuggestionsComponent } from './artisan-suggestions.component';
import { NearbyJobsComponent } from './nearby-jobs.component';
import { ReachEndDirective } from '../../shared/reach-end.directive';
import { ToastService } from '../../shared/toast.service';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { ColorIconComponent } from '../../shared/color-icon.component';
import { ViewportService } from '../../core/services/viewport.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { shortNameOf } from '../../shared/names';

/** Fil d'actualité : assemble la colonne de filtres, les stories, les suggestions et les publications. */
@Component({
  selector: 'app-feed',
  imports: [RouterLink, PostCardComponent, PostComposerComponent, FeedSidebarComponent, StoriesComponent,
    ArtisanSuggestionsComponent, NearbyJobsComponent, ReachEndDirective, IconComponent, AvatarComponent, ColorIconComponent, I18N],
  template: `
  <div class="home">
    <app-feed-sidebar [trades]="trades" [cities]="cities" [tradeId]="tradeId" [area]="area"
                      (tradeChange)="setTrade($event)" (areaChange)="setArea($event)" />

    <!-- ============ Colonne centrale : fil ============ -->
    <section class="home-center">
      <div class="feed">

        @if (tradeId !== null || areaLabel) {
          <div class="filter-bar">
            <span class="muted">{{ 'Filtré par' | t }}</span>
            @if (tradeId !== null) {
              <button class="chip active" (click)="setTrade(null)">{{ tradeName | t }} <app-icon name="close" [size]="14" /></button>
            }
            @if (areaLabel) {
              <button class="chip active" (click)="setArea(anywhere)">{{ areaLabel | t }} <app-icon name="close" [size]="14" /></button>
            }
            <button class="btn btn-flat btn-sm" (click)="clearFilters()">{{ 'Tout effacer' | t }}</button>
          </div>
        }

        <!-- Composer sur une ligne (artisans) / raccourci recherche (clients) -->
        @if (auth.isArtisan) {
          <div class="card composer">
            <a [routerLink]="['/artisans', auth.userId]" class="composer-me"><app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" /></a>
            <button class="composer-input" (click)="composer.open()">
              {{ (auth.fullName() ? 'Quoi de neuf, {name} ?' : 'Quoi de neuf ?') | t: { name: firstName(auth.fullName()) } }}
            </button>
            <button class="composer-ic first" (click)="composer.open()" [attr.data-tip]="'Photo/vidéo' | t" [attr.aria-label]="'Photo ou vidéo' | t">
              <app-color-icon name="gallery" [size]="28" />
            </button>
            <button class="composer-ic" (click)="composer.open()" [attr.data-tip]="'Réalisation' | t" [attr.aria-label]="'Réalisation' | t">
              <app-color-icon name="pro" [size]="28" />
            </button>
            <button class="composer-ic" (click)="composer.open('bg1')" [attr.data-tip]="'Texte coloré' | t" [attr.aria-label]="'Texte coloré' | t">
              <app-color-icon name="textbg" [size]="28" />
            </button>
          </div>
        } @else if (auth.isLoggedIn()) {
          <div class="card composer">
            <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" />
            <a class="composer-input" routerLink="/demandes" [queryParams]="{ nouvelle: 1 }">
              {{ (auth.fullName() && !view.mobile() ? 'De quels travaux avez-vous besoin, {name} ?' : 'De quels travaux avez-vous besoin ?') | t: { name: firstName(auth.fullName()) } }}
            </a>
            <a class="composer-ic first" routerLink="/search" [attr.data-tip]="'Rechercher' | t" [attr.aria-label]="'Rechercher' | t">
              <app-color-icon name="search" [size]="28" />
            </a>
            <a class="composer-ic" routerLink="/demandes" [queryParams]="{ nouvelle: 1 }" [attr.data-tip]="'Demande de travaux' | t" [attr.aria-label]="'Publier une demande de travaux' | t">
              <app-color-icon name="jobs" [size]="28" />
            </a>
            <a class="composer-ic" routerLink="/agenda" [attr.data-tip]="'Agenda' | t" [attr.aria-label]="'Agenda' | t">
              <app-color-icon name="agenda" [size]="28" />
            </a>
          </div>
        } @else {
          <div class="card welcome">
            <div>
              <h3>{{ 'Bienvenue sur YedPro' | t }}</h3>
              <p class="muted">{{ 'Connectez-vous pour suivre des artisans, commenter leurs réalisations et demander des devis.' | t }}</p>
            </div>
            <div class="welcome-actions">
              <a routerLink="/login" class="btn btn-primary">{{ 'Se connecter' | t }}</a>
              <a routerLink="/register" class="btn btn-green">{{ 'Créer un compte' | t }}</a>
            </div>
          </div>
        }

        <app-stories />

        <!-- Artisan : demandes de clients de ses métiers, près de chez lui -->
        @if (auth.isArtisan && tradeId === null && !areaLabel) { <app-nearby-jobs /> }

        @if (auth.isLoggedIn() && !view.mobile()) { <app-artisan-suggestions #sugg /> }

        <!-- Publications -->
        @if (loading) {
          @for (i of [1, 2]; track i) {
            <div class="post skeleton">
              <div class="post-header">
                <div class="sk sk-circle"></div>
                <div class="post-meta"><div class="sk sk-line w40"></div><div class="sk sk-line w25"></div></div>
              </div>
              <div class="sk sk-block"></div>
            </div>
          }
        }

        @for (p of visiblePosts; track p.id) {
          <app-post-card [post]="p" [hideable]="true" [showQuote]="true" (hidden)="hidePost($event)" (removed)="removePost($event)" />
          <!-- Téléphone : suggestions glissées entre les publications, comme sur Facebook -->
          @if ($index === 1 && view.mobile() && auth.isLoggedIn()) { <app-artisan-suggestions #sugg /> }
        }
        @if (hiddenCount) {
          <div class="card hidden-note">
            <app-icon name="close" [size]="18" />
            <span>{{ hiddenCount | tn: '{n} publication masquée.' : '{n} publications masquées.' }}</span>
            <button class="btn btn-flat btn-sm" (click)="unhideAll()">{{ 'Annuler' | t }}</button>
          </div>
        }
        @if (loadError) {
          <div class="card feed-retry" role="alert">
            <span>{{ loadError }}</span>
            <button class="btn btn-secondary btn-sm" (click)="posts.length ? more() : load()">{{ 'Réessayer' | t }}</button>
          </div>
        }
        @if (loadingMore) { <div class="feed-more"><span class="feed-spinner" role="status" [attr.aria-label]="'Chargement…' | t"></span></div> }
        @if (hasMore && !loading && !loadingMore && !loadError) { <div (appReachEnd)="more()"></div> }
        @if (!hasMore && !loading && !loadError && posts.length > PAGE) { <p class="feed-end">{{ 'Vous avez tout vu.' | t }}</p> }
        @if (!loading && !loadError && !posts.length) {
          <div class="card empty-state">
            <div class="empty-ic"><app-icon name="photo" [size]="36" /></div>
            <h3>{{ 'Aucune publication' | t }}</h3>
            <p>{{ 'Aucune réalisation ne correspond à ces filtres pour le moment.' | t }}</p>
            @if (tradeId !== null || areaLabel) {
              <button class="btn btn-secondary" (click)="clearFilters()">{{ 'Effacer les filtres' | t }}</button>
            }
          </div>
        }
      </div>
    </section>

    <!-- Colonne droite vide : garde le fil centré (les contacts sont en bulles flottantes) -->
    <div class="home-spacer" aria-hidden="true"></div>
  </div>

  <app-post-composer #composer [trades]="trades" [cities]="cities" (published)="load()" />
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    /* ---------- Mise en page 3 colonnes pleine largeur ---------- */
    .home {
      display: grid; grid-template-columns: 360px minmax(0, 1fr) 360px;
      min-height: calc(100vh - var(--topbar-h));
    }
    .home-center { padding: 16px 32px 32px; min-width: 0; }
    .feed { max-width: 680px; margin: 0 auto; }

    /* ---------- Barre de filtres actifs ---------- */
    .filter-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; font-size: 15px; }
    .filter-bar .chip { height: 32px; font-size: 14px; }

    /* ---------- Composer ---------- */
    .composer { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; padding: 12px 16px; }
    .composer > a { display: flex; text-decoration: none !important; }
    .composer-input {
      flex: 1; min-width: 0; height: 40px; display: flex; align-items: center; text-align: start;
      background: var(--bg); border: none; border-radius: 20px; padding: 0 12px; margin-inline-end: 4px;
      color: var(--muted); font-size: 17px; cursor: pointer; text-decoration: none !important;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .composer-input:hover { background: var(--hover-bg); }
    .composer-ic {
      position: relative; width: 40px; height: 40px; border-radius: 50%; border: none; background: none;
      cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      text-decoration: none !important;
    }
    .composer-ic:hover { background: var(--hover); }
    .composer-ic[data-tip]:hover::after {
      content: attr(data-tip); position: absolute; bottom: calc(100% + 6px); left: 50%; transform: translateX(-50%);
      background: rgba(0,0,0,.8); color: #fff; font-size: 12px; white-space: nowrap; padding: 6px 10px;
      border-radius: 8px; pointer-events: none; z-index: 10;
    }

    .hidden-note { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; color: var(--muted); }
    .hidden-note span { flex: 1; color: var(--ink); }

    .welcome { display: flex; align-items: center; gap: 16px; margin-bottom: 16px; padding: 16px; }
    .welcome h3 { margin: 0 0 4px; font-size: 20px; }
    .welcome p { margin: 0; }
    .welcome-actions { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; }

    /* ---------- Squelettes de chargement ---------- */
    .skeleton { padding-bottom: 16px; }
    .sk { background: linear-gradient(90deg, #E4E6EB 25%, #F0F2F5 50%, #E4E6EB 75%); background-size: 200% 100%; animation: sk 1.2s infinite; }
    @keyframes sk { from { background-position: 200% 0; } to { background-position: -200% 0; } }
    .sk-circle { width: 40px; height: 40px; border-radius: 50%; }
    .sk-line { height: 10px; border-radius: 5px; margin: 6px 0; }
    .w40 { width: 40%; } .w25 { width: 25%; }
    .sk-block { height: 240px; margin: 12px 16px 0; border-radius: 8px; }

    /* ---------- Suite du fil ---------- */
    .feed-more { display: flex; justify-content: center; padding: 8px 0 24px; }
    .feed-spinner { width: 28px; height: 28px; border-radius: 50%; border: 3px solid var(--line); border-top-color: var(--blue); animation: feed-spin .8s linear infinite; }
    @keyframes feed-spin { to { transform: rotate(360deg); } }
    .feed-end { text-align: center; color: var(--muted); padding: 4px 0 16px; margin: 0; }
    .feed-retry { display: flex; align-items: center; gap: 12px; margin-bottom: 16px; padding: 16px; }
    .feed-retry span { flex: 1; }

    /* ---------- Responsive ---------- */
    @media (max-width: 1260px) {
      .home { grid-template-columns: 300px minmax(0, 1fr) 300px; }
      .home-center { padding: 16px 16px 32px; }
    }
    @media (max-width: 1100px) {
      .home { grid-template-columns: 280px minmax(0, 1fr); }
      .home-spacer { display: none; }
      .home-center { padding-inline-end: 88px; }   /* place pour les bulles de contacts */
    }
    @media (max-width: 900px) {
      .home { grid-template-columns: minmax(0, 1fr); }
      .home-center { padding: 12px 8px 24px; }
    }
    @media (max-width: 640px) {
      .composer-ic { width: 36px; height: 36px; }
      .welcome { flex-direction: column; align-items: stretch; }
    }
    /* ---------- Téléphone : tout sur la largeur, blocs séparés par une bande grise ---------- */
    @media (max-width: 768px) {
      .home { min-height: 0; }
      .home-center { padding: 0; }
      .feed { max-width: none; }
      .filter-bar { background: #fff; margin: 0; padding: 10px 12px; }
      .composer { margin: 0; padding: 8px 12px 12px; border-radius: 0; box-shadow: none; }
      .composer-input { height: 42px; background: #fff; border: 1px solid var(--line); border-radius: 21px; color: var(--ink); font-size: 16px; padding: 0 16px; }
      .composer > .composer-ic:not(.first) { display: none; }
      .welcome, .hidden-note, .feed-retry { margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .feed-more { padding: 20px 0; }
      .feed-end { padding: 20px 0; }
    }
  `]
})
export class FeedComponent implements OnInit, OnDestroy {
  auth = inject(AuthService);
  view = inject(ViewportService);
  private api = inject(ApiService);
  private ref = inject(ReferenceService);
  private dock = inject(ChatDockService);
  private toast = inject(ToastService);

  /** Publications chargées à la fois ; la suite arrive en approchant du bas. */
  readonly PAGE = 10;
  posts: Post[] = [];
  trades: Trade[] = [];
  cities: City[] = [];
  tradeId: number | null = null;
  readonly anywhere = ANYWHERE;
  area: Area = ANYWHERE;
  loading = false;
  loadingMore = false;
  hasMore = false;
  loadError = '';
  /** Requête en cours : ignorée si les filtres ont changé entre-temps. */
  private request?: Subscription;

  @ViewChild(StoriesComponent) private stories?: StoriesComponent;
  @ViewChild('sugg') private suggestions?: ArtisanSuggestionsComponent;

  /** « + » de la barre du haut du téléphone : /feed?creer=1 ouvre la création de publication. */
  @ViewChild(PostComposerComponent) set composerRef(c: PostComposerComponent) {
    if (!c || this.createSub) return;
    this.createSub = this.route.queryParamMap.subscribe(p => {
      if (!p.has('creer')) return;
      this.router.navigate(['/feed'], { replaceUrl: true }).then(() => { if (this.auth.isArtisan) c.open(); });
    });
  }
  private createSub?: Subscription;
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  ngOnDestroy() { this.createSub?.unsubscribe(); this.request?.unsubscribe(); }

  ngOnInit() {
    this.ref.trades$.subscribe(t => this.trades = t);
    this.ref.cities$.subscribe(c => this.cities = c);
    this.load();
  }

  load() {
    this.posts = [];
    this.hasMore = false;
    this.loadingMore = false;
    this.loading = true;
    this.fetch(1);
  }

  /** Suite du fil. */
  more() {
    if (this.loading || this.loadingMore) return;
    this.loadingMore = true;
    // Les publications masquées ne sont plus comptées par le serveur : la page part de celles encore
    // visibles, quitte à en redemander quelques-unes (les doublons sont écartés).
    this.fetch(Math.floor(this.visiblePosts.length / this.PAGE) + 1);
  }

  private fetch(page: number) {
    this.loadError = '';
    this.request?.unsubscribe();
    this.request = this.api.feed({
      tradeId: this.tradeId ?? undefined, cityId: this.area.cityId ?? undefined,
      governorate: this.area.governorate ?? undefined, page, size: this.PAGE
    }).subscribe({
      next: list => {
        const known = new Set(this.posts.map(p => p.id));
        const fresh = list.filter(p => !known.has(p.id));
        const full = list.length === this.PAGE;
        // Des publications arrivées depuis ont décalé la liste : cette page est déjà affichée, voir la suivante.
        if (!fresh.length && full) { this.fetch(page + 1); return; }
        this.posts = [...this.posts, ...fresh];
        this.hasMore = full;
        this.loading = this.loadingMore = false;
      },
      error: e => {
        this.loadError = apiError(e, t('Le fil n’a pas pu être chargé.'));
        this.loading = this.loadingMore = false;
      }
    });
  }

  firstName(name: string) { return shortNameOf(name); }

  // --- Filtres ---
  get tradeName() { return this.trades.find(t => t.id === this.tradeId)?.name ?? ''; }
  get areaLabel() { return areaName(this.area, this.cities); }
  setTrade(id: number | null) {
    if (this.tradeId === id) return;
    this.tradeId = id;
    this.load();
  }
  setArea(a: Area) {
    this.area = a;
    this.load();
  }
  clearFilters() {
    this.tradeId = null;
    this.area = ANYWHERE;
    this.load();
  }

  // --- Masquage des publications (enregistré côté serveur) ---
  private hiddenPosts = new Set<string>();
  get visiblePosts(): Post[] { return this.posts.filter(p => !this.hiddenPosts.has(p.id)); }
  get hiddenCount() { return this.posts.filter(p => this.hiddenPosts.has(p.id)).length; }
  hidePost(p: Post) {
    this.hiddenPosts.add(p.id);
    this.toast.show(t('Publication masquée. Vous verrez moins de publications de ce type.'), {
      label: t('Annuler'), run: () => this.unhide([p.id])
    });
  }
  unhideAll() { this.unhide([...this.hiddenPosts]); }
  private unhide(ids: string[]) {
    ids.forEach(id => this.api.unhidePost(id).subscribe({ next: () => this.hiddenPosts.delete(id) }));
  }
  /** Publication supprimée ou auteur bloqué : on retire ses publications du fil. */
  removePost(p: Post) {
    const blocked = p.authorId !== this.auth.userId;
    this.posts = this.posts.filter(x => x.id !== p.id && !(blocked && (x.authorId === p.authorId || x.sharedPost?.authorId === p.authorId)));
    if (blocked) { this.stories?.load(); this.suggestions?.load(); this.dock.loadContacts(); }
  }
}
