import { ChangeDetectionStrategy, Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';

const MENTION_RE = /@\[([^\]\[]{1,80})\]\(([0-9a-fA-F-]{36})\)/g;

/** Texte lisible : « @[Nom](id) » → « @Nom » (aperçus, notifications). */
export function plainMentions(text: string | null | undefined): string {
  return (text || '').replace(MENTION_RE, (_m, name) => '@' + name);
}

interface Seg { text: string; id?: string; }

/** Affiche un texte en transformant les @mentions en liens vers le profil. */
@Component({
  selector: 'app-rich-text',
  standalone: true,
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `@for (s of segs; track $index) {@if (s.id) {<a class="mention" [routerLink]="['/artisans', s.id]" (click)="$event.stopPropagation()">{{ s.text }}</a>} @else {<ng-container>{{ s.text }}</ng-container>}}`,
  styles: [`.mention { color: var(--blue-text, #0064D1); font-weight: 600; } .mention:hover { text-decoration: underline; }`]
})
export class RichTextComponent {
  segs: Seg[] = [];
  @Input() set text(v: string | null | undefined) {
    const s = v || '';
    const out: Seg[] = [];
    let last = 0;
    for (const m of s.matchAll(MENTION_RE)) {
      if (m.index! > last) out.push({ text: s.slice(last, m.index) });
      out.push({ text: m[1], id: m[2] });
      last = m.index! + m[0].length;
    }
    if (last < s.length) out.push({ text: s.slice(last) });
    this.segs = out;
  }
}
