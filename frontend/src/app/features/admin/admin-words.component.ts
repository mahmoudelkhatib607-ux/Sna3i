import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { BannedWord } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

/** Mots interdits : une insulte empêche l'envoi ; un mot d'arnaque fait arriver le contenu dans les signalements. */
@Component({
  selector: 'app-admin-words',
  imports: [FormsModule, IconComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head"><div><h1 class="m-hide">{{ 'Mots interdits' | t }}</h1><p>{{ 'Un texte avec une insulte n’est pas envoyé : la personne doit le corriger. Un contenu public avec un mot d’arnaque est publié, puis arrive dans les signalements.' | t }}</p></div></header>
  <form class="card a-form" (ngSubmit)="add()">
    <h2>{{ 'Ajouter un mot ou une expression' | t }}</h2>
    <div class="line">
      <input name="text" [(ngModel)]="text" maxlength="60" dir="auto" [placeholder]="'Mot ou expression' | t" [attr.aria-label]="'Mot ou expression' | t" />
      <select name="kind" [(ngModel)]="kind" [attr.aria-label]="'Type' | t"><option [ngValue]="0">{{ 'Insulte' | t }}</option><option [ngValue]="1">{{ 'Arnaque' | t }}</option></select>
      <button type="submit" class="btn btn-primary" [disabled]="busy || text.trim().length < 3">{{ 'Ajouter' | t }}</button>
    </div>
    <p class="a-sub">{{ 'Majuscules, accents et « s » final ne comptent pas.' | t }}</p>
  </form>
  @for (g of groups; track g.kind) {
    <section class="card a-form">
      <h2>{{ g.label }}</h2>
      <div class="chip-row">
        @for (w of of(g.kind); track w.id) {
          <span class="word"><bdi>{{ w.text }}</bdi><button type="button" [disabled]="busy" (click)="remove(w)" [attr.aria-label]="'Retirer « {name} »' | t: { name: w.text }"><app-icon name="close" [size]="14" /></button></span>
        } @empty { <p class="muted">{{ (loaded ? 'Aucun mot.' : 'Chargement…') | t }}</p> }
      </div>
    </section>
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .line { display: flex; flex-wrap: wrap; gap: 8px; }
    .line input { flex: 1 1 200px; width: auto; min-width: 0; }
    .line select { flex: 0 1 150px; width: auto; }
    .word { display: inline-flex; align-items: center; gap: 4px; padding: 4px; padding-inline-start: 12px; border-radius: 18px; background: var(--btn-gray); font-weight: 600; font-size: 14px; }
    .word button { width: 28px; height: 28px; display: grid; place-items: center; border: none; border-radius: 50%; background: none; color: var(--muted); cursor: pointer; }
    .word button:hover { background: var(--btn-gray-hover); color: var(--ink); }
  `]
})
export class AdminWordsComponent {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  readonly groups = [{ kind: 0, label: t('Insultes') }, { kind: 1, label: t('Arnaques') }];
  words: BannedWord[] = [];
  text = '';
  kind = 0;
  busy = false;
  loaded = false;

  constructor() { this.load(); }
  of(kind: number) { return this.words.filter(w => w.kind === kind); }
  add() { this.act(this.api.adminAddWord(this.text.trim(), this.kind), t('Ajouté.'), true); }
  remove(w: BannedWord) { this.act(this.api.adminRemoveWord(w.id), t('Mot retiré.')); }

  private load() { this.api.adminWords().subscribe({ next: w => { this.words = w; this.loaded = true; }, error: e => { this.loaded = true; this.toast.show(apiError(e, t('La liste n’a pas pu être chargée.'))); } }); }
  private act(call: Observable<unknown>, done: string, clear = false) {
    this.busy = true;
    call.subscribe({
      next: () => { this.busy = false; if (clear) this.text = ''; this.toast.show(done); this.load(); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
