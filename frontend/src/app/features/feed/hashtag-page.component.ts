import { Component, OnDestroy, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { PageMeta } from '../../core/services/page-meta.service';
import { Post } from '../../core/models/models';
import { PostCardComponent } from './post-card.component';
import { IconComponent } from '../../shared/icon.component';
import { ReachEndDirective } from '../../shared/reach-end.directive';
import { AuthService } from '../../core/services/auth.service';
import { apiError } from '../../core/http/api-error';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

/** Publications d'un hashtag : /hashtag/:tag. */
@Component({
  selector: 'app-hashtag-page',
  imports: [RouterLink, PostCardComponent, IconComponent, ReachEndDirective, I18N],
  template: `
  <div class="ht">
    <header class="card ht-head">
      <span class="ht-ic" aria-hidden="true">#</span>
      <div class="ht-text">
        <h1 dir="auto">#{{ label }}</h1>
        @if (count !== null) { <p class="muted">{{ count | tn: '{n} publication' : '{n} publications' }}</p> }
      </div>
    </header>

    @for (p of posts; track p.id) {
      <app-post-card [post]="p" [showQuote]="true" (removed)="drop(p)" />
    }
    @if (loading) { <p class="muted ht-center" role="status">{{ 'Chargement…' | t }}</p> }
    @if (error) {
      <div class="card ht-retry" role="alert">
        <span>{{ error }}</span>
        <button class="btn btn-secondary btn-sm" (click)="fetch()">{{ 'Réessayer' | t }}</button>
      </div>
    }
    @if (hasMore && !loading && !error) { <div (appReachEnd)="more()"></div> }
    @if (!loading && !error && !posts.length) {
      <div class="card empty-state">
        <div class="empty-ic"><app-icon name="photo" [size]="36" /></div>
        <h3>{{ 'Aucune publication' | t }}</h3>
        <p>{{ 'Personne n’a encore publié avec ce hashtag.' | t }}</p>
        <a routerLink="/feed" class="btn btn-primary">{{ 'Parcourir le fil' | t }}</a>
      </div>
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .ht { max-width: 680px; margin: 20px auto; padding: 0 12px; }
    .ht-head { display: flex; align-items: center; gap: 14px; padding: 16px; margin-bottom: 16px; }
    .ht-ic {
      width: 56px; height: 56px; border-radius: 50%; flex-shrink: 0; background: var(--blue); color: #fff;
      display: inline-flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 700;
    }
    .ht-text { min-width: 0; }
    h1 { font-size: 24px; margin: 0; overflow-wrap: anywhere; }
    .ht-text p { margin: 2px 0 0; }
    .ht-center { text-align: center; }
    .ht-retry { display: flex; align-items: center; gap: 12px; padding: 16px; margin-bottom: 16px; }
    .ht-retry span { flex: 1; }
    @media (max-width: 768px) {
      .ht { margin: 0; padding: 0; }
      .ht-head, .ht-retry, .empty-state { margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .ht-center { padding: 20px 0; }
    }
  `]
})
export class HashtagPageComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private route = inject(ActivatedRoute);
  private meta = inject(PageMeta);

  private readonly PAGE = 10;
  private tag = '';
  private page = 1;
  private request?: Subscription;
  private info?: Subscription;
  label = '';
  count: number | null = null;
  posts: Post[] = [];
  loading = true;
  hasMore = false;
  error = '';

  ngOnInit() {
    // La page reste la même quand on passe d'un hashtag à l'autre.
    this.route.paramMap.subscribe(p => {
      this.tag = this.label = p.get('tag')!;
      this.count = null;
      this.posts = [];
      this.hasMore = false;
      this.page = 1;
      this.info?.unsubscribe();
      this.info = this.api.hashtag(this.tag).subscribe({
        next: h => { this.label = h.label; this.count = h.postsCount; this.describe(); },
        error: () => {}
      });
      this.describe();
      this.fetch();
      window.scrollTo(0, 0);
    });
  }

  ngOnDestroy() { this.request?.unsubscribe(); this.info?.unsubscribe(); }

  private describe() {
    this.meta.set({ title: '#' + this.label, description: t('Publications des artisans avec le hashtag #{tag}.', { tag: this.label }) });
  }

  more() { this.page++; this.fetch(); }

  fetch() {
    this.request?.unsubscribe();
    this.loading = true;
    this.error = '';
    this.request = this.api.feed({ hashtag: this.tag, page: this.page, size: this.PAGE }).subscribe({
      next: list => {
        const known = new Set(this.posts.map(p => p.id));
        this.posts = [...this.posts, ...list.filter(p => !known.has(p.id))];
        this.hasMore = list.length === this.PAGE;
        this.loading = false;
      },
      error: e => { this.error = apiError(e, t('Le fil n’a pas pu être chargé.')); this.loading = false; }
    });
  }

  /** Publication supprimée, ou auteur bloqué : toutes ses publications partent. */
  drop(p: Post) {
    const blocked = p.authorId !== this.auth.userId;
    this.posts = this.posts.filter(x => x.id !== p.id && !(blocked && x.authorId === p.authorId));
  }
}
