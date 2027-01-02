import { Component, Input, OnChanges, inject, ChangeDetectionStrategy } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { Post } from '../../core/models/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { plainMentions } from '../../shared/rich-text.component';
import { POST_BACKGROUNDS } from './post-card.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Cache partagé : une publication envoyée plusieurs fois n'est chargée qu'une fois. */
const CACHE = new Map<string, Promise<Post | null>>();
const VIDEO_RE = /\.(mp4|mov|m4v|webm)(\?.*)?$/i;

/** Aperçu cliquable d'une publication partagée dans une conversation. */
@Component({
  selector: 'app-post-link-card',
  imports: [RouterLink, AvatarComponent, IconComponent, I18N],
  template: `
    <a class="plc" [routerLink]="['/publications', postId]" [class.compact]="compact">
      @if (post; as p) {
        @let media = p.photos.length ? p.photos : (p.sharedPost?.photos ?? []);
        @if (media.length) {
          @if (isVideo(media[0])) {
            <div class="plc-media"><video [src]="media[0]" muted preload="metadata"></video><span class="plc-play"><app-icon name="play" [size]="18" /></span></div>
          } @else {
            <div class="plc-media"><img [src]="media[0]" alt="" loading="lazy" /></div>
          }
        } @else if (p.background) {
          <div class="plc-bg" dir="auto" [style.background]="bg(p.background)">{{ text(p) }}</div>
        }
        <div class="plc-meta">
          <div class="plc-author"><app-avatar [name]="p.authorName" [src]="p.authorAvatarUrl" [size]="20" /> <strong>{{ p.authorName }}</strong></div>
          @if (!p.background || media.length) { <div class="plc-text" dir="auto">{{ text(p) || ('Voir la publication' | t) }}</div> }
          <div class="plc-sub">{{ p.trade | t }} · {{ p.city | t }}</div>
        </div>
      } @else if (missing) {
        <div class="plc-missing"><app-icon name="eyeOff" [size]="18" /> {{ 'Cette publication n’est plus disponible.' | t }}</div>
      } @else {
        <div class="plc-missing">{{ 'Chargement…' | t }}</div>
      }
    </a>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .plc {
      display: block; width: 260px; max-width: 100%; background: #fff; color: var(--ink); border-radius: 18px;
      overflow: hidden; border: 1px solid var(--line-soft); text-decoration: none;
    }
    .plc.compact { width: 220px; }
    .plc:hover { text-decoration: none; background: #FAFAFA; }
    .plc-media { position: relative; aspect-ratio: 16 / 10; background: #000; }
    .plc-media img, .plc-media video { width: 100%; height: 100%; object-fit: cover; display: block; }
    .plc-play { position: absolute; inset: 0; margin: auto; width: 36px; height: 36px; border-radius: 50%; background: rgba(0,0,0,.55); color: #fff; display: flex; align-items: center; justify-content: center; }
    .plc-bg { aspect-ratio: 16 / 10; color: #fff; font-weight: 700; font-size: 16px; display: flex; align-items: center; justify-content: center; text-align: center; padding: 12px; overflow: hidden; }
    .plc-meta { padding: 8px 12px 10px; display: flex; flex-direction: column; gap: 3px; }
    .plc-author { display: flex; align-items: center; gap: 6px; font-size: 13px; }
    .plc-text { font-size: 14px; line-height: 1.3; overflow: hidden; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; }
    .plc-sub { font-size: 12px; color: var(--muted); }
    .plc-missing { padding: 12px; font-size: 14px; color: var(--muted); display: flex; align-items: center; gap: 6px; }
  `]
})
export class PostLinkCardComponent implements OnChanges {
  @Input({ required: true }) postId!: string;
  @Input() compact = false;
  private api = inject(ApiService);
  post: Post | null = null;
  missing = false;

  ngOnChanges() {
    this.post = null;
    this.missing = false;
    let p = CACHE.get(this.postId);
    if (!p) {
      p = new Promise<Post | null>(resolve => this.api.getPost(this.postId).subscribe({ next: resolve, error: () => resolve(null) }));
      CACHE.set(this.postId, p);
    }
    const id = this.postId;
    p.then(post => {
      if (id !== this.postId) return;
      this.post = post;
      this.missing = !post;
      if (!post) CACHE.delete(id); // peut redevenir visible (déblocage)
    });
  }

  isVideo(u: string) { return VIDEO_RE.test(u); }
  bg(id: string) { return POST_BACKGROUNDS[id] ?? '#1877F2'; }
  text(p: Post) { return plainMentions(p.description || p.sharedPost?.description || '').slice(0, 140); }
}
