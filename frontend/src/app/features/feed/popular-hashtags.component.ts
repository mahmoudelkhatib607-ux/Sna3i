import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { HashtagInfo } from '../../core/models/models';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Hashtags les plus utilisés en ce moment (rien tant qu'il n'y en a pas). */
@Component({
  selector: 'app-popular-hashtags',
  imports: [RouterLink, I18N],
  template: `
  @if (tags.length) {
    <div class="side-divider"></div>
    <h3 class="side-title">{{ 'Hashtags populaires' | t }}</h3>
    <div class="ph">
      @for (h of tags; track h.tag) {
        <a class="ph-tag" [routerLink]="['/hashtag', h.label]" [title]="h.postsCount | tn: '{n} publication' : '{n} publications'"><bdi>#{{ h.label }}</bdi></a>
      }
    </div>
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .ph { display: flex; flex-wrap: wrap; gap: 8px; padding: 4px 8px 12px; }
    .ph-tag {
      max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; padding: 6px 12px; border-radius: 16px;
      background: #fff; color: var(--blue-text, #0064D1); font-size: 14px; font-weight: 600; text-decoration: none;
    }
    .ph-tag:hover { background: var(--hover-bg); }
  `]
})
export class PopularHashtagsComponent implements OnInit {
  private api = inject(ApiService);
  tags: HashtagInfo[] = [];

  ngOnInit() { this.api.hashtags().subscribe({ next: list => this.tags = list, error: () => {} }); }
}
