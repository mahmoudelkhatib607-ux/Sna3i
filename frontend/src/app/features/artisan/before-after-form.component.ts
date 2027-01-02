import { Component, EventEmitter, OnDestroy, Output, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, lastValueFrom, tap } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { MediaRefused, prepareMedia } from '../../core/services/media-file';
import { PortfolioItem } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { ToastService } from '../../shared/toast.service';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

type Side = 'before' | 'after';
interface Picked { file: File; preview: string; video: boolean; /** Adresse en ligne, une fois envoyée. */ url?: string; }

/** Nombre maximal de photos ou vidéos de chaque côté (même limite que le serveur). */
const MAX_PER_SIDE = 10;

/** L'artisan ajoute une réalisation : photos et vidéos avant, photos et vidéos après, titre. */
@Component({
  selector: 'app-before-after-form',
  imports: [FormsModule, IconComponent, I18N],
  template: `
  <div class="card bf">
    <h2 class="card-title">{{ 'Ajouter une réalisation avant / après' | t }}</h2>
    @for (side of sides; track side) {
      <section>
        <div class="bf-head"><strong>{{ (side === 'before' ? 'Avant' : 'Après') | t }}</strong> <span class="small muted" dir="ltr">{{ media[side].length }} / {{ max }}</span></div>
        <div class="bf-grid">
          @for (m of media[side]; track m.preview; let i = $index) {
            <div class="bf-cell">
              @if (m.video) { <video [src]="m.preview" muted playsinline preload="metadata"></video><span class="bf-play"><app-icon name="play" [size]="18" /></span> }
              @else { <img [src]="m.preview" alt="" /> }
              @if (!busy) { <button type="button" class="bf-x" (click)="remove(side, i)" [attr.aria-label]="'Retirer' | t"><app-icon name="close" [size]="16" /></button> }
            </div>
          }
          @if (media[side].length < max) {
            <label class="bf-cell bf-add" [class.off]="busy || reading">
              <app-icon name="photo" [size]="26" />
              <span>{{ 'Photos ou vidéos' | t }}</span>
              <input type="file" accept="image/*,video/*" multiple hidden [disabled]="busy || !!reading" (change)="pick($event, side)" />
            </label>
          }
        </div>
      </section>
    }
    @if (reading) { <p class="small muted">{{ 'Préparation…' | t }}</p> }
    <input [(ngModel)]="title" maxlength="120" [disabled]="busy" [placeholder]="'Titre (ex. : Rénovation d’une façade à La Marsa)' | t" dir="auto" />
    <textarea [(ngModel)]="description" maxlength="1000" rows="2" [disabled]="busy" [placeholder]="'Description (facultatif)' | t" dir="auto"></textarea>
    @if (error) { <div class="error" role="alert">{{ error }}</div> }
    @if (busy) {
      <div class="bf-bar" role="progressbar" [attr.aria-valuenow]="percent"><i [style.width.%]="percent"></i></div>
    }
    <div class="bf-actions">
      <button class="btn btn-primary" [disabled]="busy || !!reading" (click)="save()">{{ busy ? ('Envoi…' | t) + ' ' + percent + ' %' : ('Publier la réalisation' | t) }}</button>
    </div>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .bf { padding: 16px; }
    section { margin-bottom: 14px; }
    .bf-head { display: flex; align-items: baseline; gap: 8px; margin-bottom: 6px; }
    .bf-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(96px, 1fr)); gap: 8px; }
    .bf-cell { position: relative; aspect-ratio: 1; border-radius: 8px; overflow: hidden; background: var(--btn-gray); margin: 0; }
    .bf-cell img, .bf-cell video { width: 100%; height: 100%; object-fit: cover; display: block; }
    .bf-add {
      border: 1px dashed var(--line); background: none; color: var(--muted); cursor: pointer; padding: 6px; text-align: center;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; font-size: 12px; font-weight: 600;
    }
    .bf-add:hover { background: var(--hover); }
    .bf-add.off { opacity: .5; cursor: default; }
    .bf-play { position: absolute; inset: 0; margin: auto; width: 34px; height: 34px; border-radius: 50%; background: rgba(0,0,0,.55); color: #fff; display: flex; align-items: center; justify-content: center; pointer-events: none; }
    .bf-x { position: absolute; top: 4px; inset-inline-end: 4px; width: 28px; height: 28px; border: none; border-radius: 50%; padding: 0; background: rgba(0,0,0,.6); color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    textarea { margin-top: 8px; }
    .bf-bar { height: 6px; border-radius: 3px; background: var(--btn-gray); overflow: hidden; margin-top: 10px; }
    .bf-bar i { display: block; height: 100%; background: var(--blue); transition: width .2s; }
    .bf-actions { display: flex; justify-content: flex-end; margin-top: 10px; }
    @media (max-width: 768px) { .bf-actions .btn { width: 100%; } }
  `]
})
export class BeforeAfterFormComponent implements OnDestroy {
  @Output() added = new EventEmitter<PortfolioItem>();
  private api = inject(ApiService);
  private toast = inject(ToastService);

  readonly sides: Side[] = ['before', 'after'];
  readonly max = MAX_PER_SIDE;
  media: Record<Side, Picked[]> = { before: [], after: [] };
  title = '';
  description = '';
  error = '';
  busy = false;
  percent = 0;
  /** Fichiers en cours de lecture. */
  reading = 0;

  ngOnDestroy() { this.clear(); }

  async pick(ev: Event, side: Side) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    if (!files.length) return;
    this.error = files.length > this.max - this.media[side].length ? t('Maximum 10 photos ou vidéos avant, et 10 après.') : '';
    this.reading++;
    try {
      for (const f of files.slice(0, this.max - this.media[side].length)) {
        try {
          const file = await prepareMedia(f);
          this.media[side].push({ file, preview: URL.createObjectURL(file), video: file.type.startsWith('video/') });
        } catch (e) { this.error = e instanceof MediaRefused ? e.message : t('Envoi impossible.'); }
      }
    } finally { this.reading--; }
  }

  remove(side: Side, i: number) { this.media[side].splice(i, 1).forEach(m => URL.revokeObjectURL(m.preview)); }

  async save() {
    if (this.busy) return;
    const title = this.title.trim();
    // Dire ce qui manque, plutôt qu'un bouton grisé sans explication.
    this.error = !this.media.before.length ? t('Ajoutez au moins une photo ou vidéo « avant ».')
      : !this.media.after.length ? t('Ajoutez au moins une photo ou vidéo « après ».')
      : title.length < 2 ? t('Donnez un titre à la réalisation.') : '';
    if (this.error) return;

    this.busy = true;
    this.percent = 0;
    try {
      const all = [...this.media.before, ...this.media.after];
      const total = all.reduce((s, m) => s + m.file.size, 0);
      let sent = 0;
      for (const m of all) {
        // Déjà envoyée lors d'un essai précédent : pas de second envoi.
        m.url ??= (await lastValueFrom(this.api.uploadMedia(m.file).pipe(
          tap(p => { if (p.progress) this.percent = Math.min(99, Math.round(100 * (sent + m.file.size * p.percent / 100) / total)); })))).url;
        sent += m.file.size;
      }
      const urls = (s: Side) => this.media[s].map(m => m.url!);
      const item = await firstValueFrom(this.api.addBeforeAfter(title, this.description.trim() || null, urls('before'), urls('after')));
      this.clear();
      this.title = this.description = '';
      this.added.emit(item);
      this.toast.show(t('Réalisation ajoutée à votre profil.'));
    } catch (e) {
      this.error = apiError(e, t('Envoi impossible.'));
    } finally { this.busy = false; }
  }

  private clear() {
    for (const s of this.sides) { this.media[s].forEach(m => URL.revokeObjectURL(m.preview)); this.media[s] = []; }
  }
}
