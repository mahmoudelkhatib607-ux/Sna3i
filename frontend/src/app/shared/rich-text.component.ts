import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';

const MENTION_RE = /@\[([^\]\[]{1,80})\]\(([0-9a-fA-F-]{36})\)/g;
/** Hashtags : mêmes règles que le serveur (YedPro.Domain/Social/Hashtags.cs). */
const HASHTAG_RE = /#([\p{L}\p{M}\p{N}_]+)/gu;
const BEFORE_HASHTAG = /[\p{L}\p{M}\p{N}_/&#]$/u;
const HASHTAG_MAX = 50;

/** Texte lisible : « @[Nom](id) » → « @Nom » (aperçus, notifications). */
export function plainMentions(text: string | null | undefined): string {
  return (text || '').replace(MENTION_RE, (_m, name) => '@' + name);
}

interface Seg { text: string; link?: string[]; }

/** Découpe un texte sans mention : les #hashtags deviennent des liens. */
function hashtagSegs(s: string): Seg[] {
  const out: Seg[] = [];
  let last = 0;
  for (const m of s.matchAll(HASHTAG_RE)) {
    const at = m.index!;
    if (m[1].length > HASHTAG_MAX || !/\p{L}/u.test(m[1]) || BEFORE_HASHTAG.test(s.slice(0, at))) continue;
    if (at > last) out.push({ text: s.slice(last, at) });
    out.push({ text: m[0], link: ['/hashtag', m[1]] });
    last = at + m[0].length;
  }
  if (last < s.length) out.push({ text: s.slice(last) });
  return out;
}

/** Affiche un texte en transformant les @mentions en liens vers le profil et les #hashtags en liens vers leurs publications. */
@Component({
  selector: 'app-rich-text',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (s of segs; track $index) {@if (s.link) {<a class="mention" [routerLink]="s.link" (click)="$event.stopPropagation()">{{ s.text }}</a>} @else {<ng-container>{{ s.text }}</ng-container>}}`,
  styles: [`
    .mention { color: var(--blue-text, #0064D1); font-weight: 600; }
    .mention:hover { text-decoration: underline; }
    :host-context(.post-bg) .mention { color: inherit; font-weight: inherit; text-decoration: underline; }
  `]
})
export class RichTextComponent {
  segs: Seg[] = [];
  @Input() set text(v: string | null | undefined) {
    const s = v || '';
    const out: Seg[] = [];
    let last = 0;
    for (const m of s.matchAll(MENTION_RE)) {
      out.push(...hashtagSegs(s.slice(last, m.index)));
      out.push({ text: m[1], link: ['/artisans', m[2]] });
      last = m.index! + m[0].length;
    }
    out.push(...hashtagSegs(s.slice(last)));
    this.segs = out;
  }
}
