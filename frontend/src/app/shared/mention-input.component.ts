import { Component, ElementRef, EventEmitter, Input, OnDestroy, Output, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subject, Subscription, debounceTime, distinctUntilChanged, switchMap, of, catchError } from 'rxjs';
import { ApiService } from '../core/services/api.service';
import { UserLite } from '../core/models/models';
import { AvatarComponent } from './avatar.component';
import { I18N } from '../core/i18n/i18n.pipes';

/**
 * Zone de saisie avec @mentions : taper « @Ra » propose des personnes ; le choix
 * insère « @Rania Mejri » (affiché en clair) et le texte envoyé contient le jeton
 * « @[Rania Mejri](id) » que le serveur utilise pour notifier la personne.
 */
@Component({
  selector: 'app-mention-input',
  standalone: true,
  imports: [FormsModule, AvatarComponent, I18N],
  template: `
    <div class="mi">
      <textarea #ta rows="1" dir="auto" [placeholder]="placeholder" [(ngModel)]="text" [disabled]="disabled"
                [attr.aria-label]="placeholder" (input)="onInput()" (keydown)="onKey($event)"
                (click)="onInput()" (blur)="closeSoon()" [class.big]="big"></textarea>
      @if (open && results.length) {
        <div class="mi-pop" [class.up]="dropUp" role="listbox">
          @for (u of results; track u.id; let i = $index) {
            <button type="button" class="mi-item" role="option" [class.active]="i === active"
                    (mousedown)="$event.preventDefault(); pick(u)" (mouseenter)="active = i">
              <app-avatar [name]="u.fullName" [src]="u.avatarUrl" [size]="32" />
              <span class="mi-name">{{ u.fullName }}</span>
              @if (u.isArtisan) { <small>{{ 'Artisan' | t }}</small> }
            </button>
          }
        </div>
      }
    </div>
  `,
  styles: [`
    :host { display: block; flex: 1; min-width: 0; }
    .mi { position: relative; }
    textarea {
      width: 100%; resize: none; border: none; outline: none; background: var(--btn-gray, #F0F2F5);
      border-radius: 18px; padding: 8px 44px 8px 12px; font: inherit; font-size: 15px; line-height: 20px;
      max-height: 160px; overflow-y: auto; display: block; box-shadow: none;
    }
    :host-context(html[dir=rtl]) textarea:not(.big) { padding: 8px 12px 8px 44px; }
    textarea.big { background: transparent; padding: 4px 0; font-size: 18px; line-height: 24px; border-radius: 0; max-height: 280px; }
    textarea:focus { box-shadow: none; }
    .mi-pop {
      position: absolute; inset-inline-start: 0; top: calc(100% + 4px); z-index: 30; width: min(320px, 100%);
      background: #fff; border-radius: 8px; padding: 6px; box-shadow: 0 12px 28px rgba(0,0,0,.2), 0 2px 4px rgba(0,0,0,.1);
    }
    .mi-pop.up { top: auto; bottom: calc(100% + 4px); }
    .mi-item {
      display: flex; align-items: center; gap: 10px; width: 100%; border: none; background: none;
      padding: 6px 8px; border-radius: 6px; cursor: pointer; text-align: start; font: inherit; color: var(--ink);
    }
    .mi-item.active { background: var(--hover); }
    .mi-name { flex: 1; font-weight: 600; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mi-item small { color: var(--muted); font-size: 12px; }
  `]
})
export class MentionInputComponent implements OnDestroy {
  @Input() placeholder = '';
  @Input() disabled = false;
  /** Liste de suggestions au-dessus du champ (champ en bas d'une fenêtre). */
  @Input() dropUp = false;
  /** Grand champ (rédaction de publication) : Entrée = retour à la ligne. */
  @Input() big = false;
  /** Texte final (jetons de mention inclus) quand on valide avec Entrée. */
  @Output() submitted = new EventEmitter<string>();
  @Output() changed = new EventEmitter<string>();
  @ViewChild('ta', { static: true }) ta!: ElementRef<HTMLTextAreaElement>;

  text = '';
  results: UserLite[] = [];
  open = false;
  active = 0;
  private mentions: { name: string; id: string }[] = [];
  private query$ = new Subject<string>();
  private sub: Subscription;
  private api = inject(ApiService);
  private range: [number, number] | null = null;

  constructor() {
    this.sub = this.query$.pipe(
      debounceTime(180),
      distinctUntilChanged(),
      switchMap(q => q ? this.api.searchUsers(q).pipe(catchError(() => of([]))) : of([]))
    ).subscribe(r => { this.results = r; this.active = 0; this.open = r.length > 0 && this.range !== null; });
  }

  ngOnDestroy() { this.sub.unsubscribe(); }

  focus() { this.ta.nativeElement.focus(); }

  /** Texte envoyé au serveur : « @Nom » des personnes choisies → « @[Nom](id) ». */
  serialize(): string {
    let out = this.text;
    const done = new Set<string>();
    const sorted = [...this.mentions].sort((a, b) => b.name.length - a.name.length);
    sorted.forEach((m, i) => {
      if (done.has(m.name)) return;
      done.add(m.name);
      out = out.split('@' + m.name).join(`\u0000${i}\u0000`);
    });
    sorted.forEach((m, i) => { out = out.split(`\u0000${i}\u0000`).join(`@[${m.name}](${m.id})`); });
    return out;
  }

  clear() {
    this.text = '';
    this.mentions = [];
    this.close();
    queueMicrotask(() => this.autosize());
  }

  onInput() {
    this.autosize();
    this.changed.emit(this.text);
    const el = this.ta.nativeElement;
    const caret = el.selectionStart ?? this.text.length;
    const before = this.text.slice(0, caret);
    const m = /(?:^|\s)@([^\s@][^@\n]{0,29})$/.exec(before);
    if (!m || this.mentions.some(x => m[1].startsWith(x.name))) { this.close(); return; }
    this.range = [caret - m[1].length - 1, caret];
    this.query$.next(m[1].trim());
  }

  onKey(e: KeyboardEvent) {
    if (this.open && this.results.length) {
      if (e.key === 'ArrowDown') { this.active = (this.active + 1) % this.results.length; e.preventDefault(); return; }
      if (e.key === 'ArrowUp') { this.active = (this.active - 1 + this.results.length) % this.results.length; e.preventDefault(); return; }
      if (e.key === 'Enter' || e.key === 'Tab') { this.pick(this.results[this.active]); e.preventDefault(); return; }
      if (e.key === 'Escape') { this.close(); e.preventDefault(); e.stopPropagation(); return; }
    }
    if (e.key === 'Enter' && !e.shiftKey && !this.big) {
      e.preventDefault();
      const v = this.serialize().trim();
      if (v) this.submitted.emit(v);
    }
  }

  pick(u: UserLite) {
    if (!this.range) return;
    const [a, b] = this.range;
    const insert = '@' + u.fullName + ' ';
    this.text = this.text.slice(0, a) + insert + this.text.slice(b);
    if (!this.mentions.some(m => m.id === u.id)) this.mentions.push({ name: u.fullName, id: u.id });
    this.close();
    this.changed.emit(this.text);
    const pos = a + insert.length;
    queueMicrotask(() => {
      const el = this.ta.nativeElement;
      el.focus();
      el.setSelectionRange(pos, pos);
      this.autosize();
    });
  }

  closeSoon() { setTimeout(() => this.close(), 120); }

  private close() {
    this.open = false;
    this.results = [];
    this.range = null;
    this.query$.next('');
  }

  private autosize() {
    const el = this.ta.nativeElement;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }
}
