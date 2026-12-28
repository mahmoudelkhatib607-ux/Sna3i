import { Component, OnInit, inject } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { Post } from '../../core/models/models';
import { PostCardComponent } from './post-card.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Lien permanent d'une publication : /publications/:id (commentaires affichés dessous). */
@Component({
  selector: 'app-post-page',
  standalone: true,
  imports: [RouterLink, PostCardComponent, IconComponent, I18N],
  template: `
  <div class="pp">
    @if (loading) {
      <div class="post skeleton pp-sk"><div class="sk sk-block"></div></div>
    } @else if (post) {
      <app-post-card [post]="post" [inlineComments]="true" [showQuote]="true" (removed)="gone()" (hidden)="gone()" />
    } @else {
      <div class="card empty-state">
        <div class="empty-ic"><app-icon name="eyeOff" [size]="36" /></div>
        <h3>{{ 'Ce contenu n’est pas disponible' | t }}</h3>
        <p>{{ 'Le lien est peut-être rompu, ou la publication a été supprimée.' | t }}</p>
        <a routerLink="/feed" class="btn btn-primary">{{ 'Retour au fil d’actualité' | t }}</a>
      </div>
    }
  </div>
  `,
  styles: [`
    .pp { max-width: 680px; margin: 20px auto; padding: 0 12px; }
    .pp-sk { min-height: 320px; }
  `]
})
export class PostPageComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  post: Post | null = null;
  loading = true;

  ngOnInit() {
    this.route.paramMap.subscribe(p => {
      const id = p.get('id')!;
      this.loading = true;
      this.post = null;
      this.api.getPost(id).subscribe({
        next: post => { this.post = post; this.loading = false; },
        error: () => { this.loading = false; }
      });
    });
  }

  gone() { this.router.navigate(['/feed']); }
}
