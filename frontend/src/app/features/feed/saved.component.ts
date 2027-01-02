import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { Post } from '../../core/models/models';
import { PostCardComponent } from './post-card.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Publications enregistrées (« Enregistrements »). */
@Component({
  selector: 'app-saved',
  imports: [RouterLink, PostCardComponent, IconComponent, I18N],
  template: `
  <div class="sv">
    <h1 class="sv-title m-hide"><span class="sv-ic"><app-icon name="bookmark" [size]="22" /></span> {{ 'Enregistrements' | t }}</h1>
    @if (loading && !posts.length) {
      <p class="muted">{{ 'Chargement…' | t }}</p>
    }
    @for (p of posts; track p.id) {
      @if (p.savedByMe) {
        <app-post-card [post]="p" [showQuote]="true" (removed)="drop(p)" />
      } @else {
        <div class="card sv-removed">
          <span>{{ 'Publication retirée de vos enregistrements.' | t }}</span>
        </div>
      }
    }
    @if (!loading && !posts.length) {
      <div class="card empty-state">
        <div class="empty-ic"><app-icon name="bookmark" [size]="36" /></div>
        <h3>{{ 'Aucun élément enregistré' | t }}</h3>
        <p>{{ 'Enregistrez les réalisations qui vous plaisent avec le menu « ··· » d’une publication pour les retrouver ici.' | t }}</p>
        <a routerLink="/feed" class="btn btn-primary">{{ 'Parcourir le fil' | t }}</a>
      </div>
    }
    @if (hasMore) {
      <button class="btn btn-secondary btn-block" (click)="more()" [disabled]="loading">{{ (loading ? 'Chargement…' : 'Voir plus') | t }}</button>
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .sv { max-width: 680px; margin: 20px auto; padding: 0 12px; }
    .sv-title { display: flex; align-items: center; gap: 10px; font-size: 24px; margin: 0 0 16px; }
    .sv-ic { width: 40px; height: 40px; border-radius: 50%; background: #9360F7; color: #fff; display: inline-flex; align-items: center; justify-content: center; }
    .sv-removed { padding: 16px; color: var(--muted); margin-bottom: 16px; }
    @media (max-width: 768px) {
      .sv { margin: 0; padding: 0; }
      .empty-state, .sv-removed { margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .sv > .muted { padding: 12px; }
      .btn-block { width: calc(100% - 24px); margin: 12px; }
    }
  `]
})
export class SavedComponent implements OnInit {
  private api = inject(ApiService);
  posts: Post[] = [];
  loading = true;
  hasMore = false;
  private page = 1;

  ngOnInit() { this.load(); }

  private load() {
    this.loading = true;
    this.api.savedPosts(this.page).subscribe({
      next: list => {
        this.posts = [...this.posts, ...list.filter(p => !this.posts.some(x => x.id === p.id))];
        this.hasMore = list.length === 20;
        this.loading = false;
      },
      error: () => this.loading = false
    });
  }

  more() { this.page++; this.load(); }
  drop(p: Post) { this.posts = this.posts.filter(x => x.id !== p.id && x.authorId !== p.authorId); }
}
