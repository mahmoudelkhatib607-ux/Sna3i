import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { LANG, LANGS, Lang } from '../core/i18n/i18n';
import { LanguageService } from '../core/i18n/language.service';

/**
 * Choix de la langue : français, العربية, الدارجة التونسية.
 * - variant="links" : liens côte à côte (bas des pages de connexion) ;
 * - variant="list" : liste verticale avec coche (menu du compte).
 */
@Component({
  selector: 'app-lang-switch',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="ls" [class.ls-list]="variant === 'list'" role="radiogroup" aria-label="Langue / اللغة">
      @for (l of langs; track l.code) {
        <button type="button" role="radio" class="ls-item" [class.on]="l.code === current"
                [attr.aria-checked]="l.code === current" (click)="pick(l.code)">
          <span [attr.lang]="l.htmlLang" [attr.dir]="l.dir">{{ l.label }}</span>
          @if (variant === 'list' && l.code === current) { <span class="ls-check" aria-hidden="true">✓</span> }
        </button>
      }
    </div>
  `,
  styles: [`
    .ls { display: flex; flex-wrap: wrap; justify-content: center; gap: 4px 14px; }
    .ls-item {
      border: none; background: none; padding: 2px 0; cursor: pointer; font: inherit; font-size: 13px;
      color: var(--muted);
    }
    .ls-item:hover { text-decoration: underline; }
    .ls-item.on { color: var(--ink); font-weight: 600; cursor: default; text-decoration: none; }
    .ls-list { flex-direction: column; gap: 2px; }
    .ls-list .ls-item {
      display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%;
      padding: 10px 12px; border-radius: 6px; font-size: 15px; color: var(--ink); text-align: start;
    }
    .ls-list .ls-item:hover { background: var(--hover); text-decoration: none; }
    .ls-check { color: var(--blue); font-weight: 700; }
  `]
})
export class LangSwitchComponent {
  @Input() variant: 'links' | 'list' = 'links';
  private language = inject(LanguageService);
  readonly langs = LANGS;
  readonly current = LANG;

  pick(code: Lang) { void this.language.change(code); }
}
