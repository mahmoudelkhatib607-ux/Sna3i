import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Observable } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { loadCatalog } from '../../core/services/catalog';
import { ReferenceService } from '../../core/services/reference.service';
import { AdminCatalogItem, CatalogKind } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

/** Dessins acceptés par le serveur (ListingCategory.Icons). */
const ICONS = ['box', 'toolbox', 'layers', 'grid', 'brush', 'drop', 'bulb', 'tree', 'window', 'fire', 'couch', 'truck', 'tag', 'wrench'];

/** Métiers des artisans et catégories d'annonces : ajouter, renommer, masquer, supprimer. */
@Component({
  selector: 'app-admin-catalog',
  imports: [FormsModule, IconComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head">
    <div><h1 class="m-hide">{{ 'Métiers et catégories' | t }}</h1><p>{{ 'Masquer : plus proposé, mais ceux qui l’utilisent déjà le gardent.' | t }}</p></div>
    <div class="a-seg a-end" role="group">
      <button [class.on]="kind === 'trades'" [attr.aria-pressed]="kind === 'trades'" (click)="show('trades')">{{ 'Métiers' | t }}</button>
      <button [class.on]="kind === 'categories'" [attr.aria-pressed]="kind === 'categories'" (click)="show('categories')">{{ 'Catégories d’annonces' | t }}</button>
    </div>
  </header>

  <form class="card a-form" (ngSubmit)="save()">
    <h2>{{ heading }}</h2>
    <div class="a-grid">
      <label><span>{{ 'Nom en français' | t }}</span><input name="name" [(ngModel)]="f.name" maxlength="60" dir="ltr" /></label>
      <label><span>{{ 'Nom en arabe (facultatif)' | t }}</span><input name="nameAr" [(ngModel)]="f.nameAr" maxlength="60" dir="rtl" /></label>
    </div>
    @if (kind === 'categories') {
      <div class="icons" role="group" [attr.aria-label]="'Dessin' | t">
        @for (i of icons; track i; let n = $index) { <button type="button" [class.on]="f.icon === i" [attr.aria-pressed]="f.icon === i" [attr.aria-label]="'Dessin {n}' | t: { n: n + 1 }" (click)="draw(i)"><app-icon [name]="i" [size]="22" /></button> }
      </div>
    }
    <div class="a-acts">
      @if (editing) { <button type="button" class="btn btn-ghost" (click)="reset()">{{ 'Annuler' | t }}</button> }
      <button type="submit" class="btn btn-primary a-end" [disabled]="busy || f.name.trim().length < 3">{{ (editing ? 'Enregistrer' : 'Ajouter') | t }}</button>
    </div>
  </form>

  <section class="card a-form">
    @for (x of items; track x.id) {
      <div class="a-log row" [class.off]="x.isArchived">
        <span class="a-ic"><app-icon [name]="x.icon || 'wrench'" [size]="20" /></span>
        <div><strong>{{ x.name | t }}</strong> @if (x.isArchived) { <span class="a-st gray">{{ 'Masqué' | t }}</span> }
          <p>@if (other(x); as o) { <bdi>{{ o }}</bdi> · }{{ uses(x) }}</p></div>
        <div class="a-acts">
          <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="edit(x)">{{ 'Modifier' | t }}</button>
          <button class="btn btn-ghost btn-sm" [disabled]="busy" (click)="hide(x)">{{ (x.isArchived ? 'Afficher' : 'Masquer') | t }}</button>
          @if (!x.uses) { <button class="btn btn-sm a-danger" [disabled]="busy" (click)="remove(x)">{{ 'Supprimer' | t }}</button> }
        </div>
      </div>
    } @empty { <p class="muted">{{ 'Chargement…' | t }}</p> }
  </section>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .icons { display: flex; flex-wrap: wrap; gap: 6px; }
    .icons button { width: 44px; height: 44px; display: grid; place-items: center; border: 2px solid transparent; border-radius: 8px; background: var(--btn-gray); color: var(--ink); cursor: pointer; }
    .icons button.on { border-color: var(--blue); background: var(--blue-soft); color: var(--blue-text); }
    .row { align-items: center; flex-wrap: wrap; }
    .row > div:nth-child(2) { flex: 1 1 180px; }
    .row > .a-acts { flex: none; }
    .off .a-ic { background: var(--btn-gray); color: var(--muted); }
  `]
})
export class AdminCatalogComponent {
  private api = inject(ApiService);
  private ref = inject(ReferenceService);
  private toast = inject(ToastService);
  readonly icons = ICONS;
  kind: CatalogKind = 'trades';
  items: AdminCatalogItem[] = [];
  editing: AdminCatalogItem | null = null;
  f = { name: '', nameAr: '', icon: 'box' };
  busy = false;

  constructor() { this.load(); }

  get heading() {
    if (this.editing) return t('Modifier « {name} »', { name: t(this.editing.name) });
    return this.kind === 'trades' ? t('Ajouter un métier') : t('Ajouter une catégorie');
  }
  /** L'autre langue, sous le nom affiché. */
  other(x: AdminCatalogItem) { return t(x.name) === x.name ? x.nameAr : x.name; }
  uses(x: AdminCatalogItem) {
    return !x.uses ? t('jamais utilisé') : this.kind === 'trades' ? t('utilisé {n} fois', { n: x.uses }) : t('Annonces : {n}', { n: x.uses });
  }

  show(kind: CatalogKind) { this.kind = kind; this.items = []; this.reset(); this.load(); }
  reset() { this.editing = null; this.f = { name: '', nameAr: '', icon: 'box' }; }
  draw(icon: string) { this.f.icon = icon; }
  edit(x: AdminCatalogItem) {
    this.editing = x;
    this.f = { name: x.name, nameAr: x.nameAr ?? '', icon: x.icon ?? 'box' };
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  save() {
    const x = this.editing, item = { ...this.f, isArchived: x?.isArchived ?? false };
    this.act(x ? this.api.adminChangeCatalog(this.kind, x.id, item) : this.api.adminAddCatalog(this.kind, item), x ? t('Enregistré.') : t('Ajouté.'));
  }
  hide(x: AdminCatalogItem) {
    this.act(this.api.adminChangeCatalog(this.kind, x.id, { name: x.name, nameAr: x.nameAr ?? '', icon: x.icon ?? '', isArchived: !x.isArchived }), x.isArchived ? t('De nouveau proposé.') : t('Masqué.'));
  }
  remove(x: AdminCatalogItem) {
    if (confirm(t('Supprimer « {name} » ?', { name: t(x.name) }))) this.act(this.api.adminRemoveCatalog(this.kind, x.id), t('Supprimé.'));
  }

  private load() {
    const kind = this.kind;
    this.api.adminCatalog(kind).subscribe({ next: x => { if (kind === this.kind) this.items = x; }, error: e => this.toast.show(apiError(e, t('La liste n’a pas pu être chargée.'))) });
  }
  private act(call: Observable<unknown>, done: string) {
    this.busy = true;
    call.subscribe({
      // Les listes de tout le site suivent aussitôt.
      next: async () => { this.busy = false; this.toast.show(done); this.reset(); this.ref.refreshTrades(); await loadCatalog(); this.load(); },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Action impossible. Réessayez.'))); }
    });
  }
}
