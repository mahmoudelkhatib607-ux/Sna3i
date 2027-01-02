import { Component, ElementRef, OnDestroy, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { firstValueFrom, lastValueFrom, tap } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ReferenceService } from '../../core/services/reference.service';
import { MediaRefused, prepareMedia } from '../../core/services/media-file';
import { City, ListingCondition } from '../../core/models/models';
import { apiError } from '../../core/http/api-error';
import { FieldErrorComponent, checkForm, minTrimmed } from '../../shared/forms';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { PlacePickerComponent } from '../../shared/place-picker.component';
import { ToastService } from '../../shared/toast.service';
import { CameraComponent } from '../messages/camera.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { CONDITIONS, categoriesFor } from './catalog';

interface Picture { preview: string; /** Photo choisie, pas encore envoyée. */ file?: File; /** Adresse en ligne. */ url?: string; }

const MAX_PHOTOS = 10;

/** Mettre un article en vente, ou modifier son annonce. */
@Component({
  selector: 'app-listing-form',
  imports: [ReactiveFormsModule, RouterLink, FieldErrorComponent, AvatarComponent, IconComponent, PlacePickerComponent, CameraComponent, I18N],
  template: `
  <div class="lf">
    <a class="lf-back m-hide" routerLink="/marketplace"><app-icon name="chevronLeft" [size]="16" class="rtl-flip" /> {{ 'Marketplace' | t }}</a>
    @if (loading) { <p class="muted">{{ 'Chargement…' | t }}</p> }
    @else if (missing) { <div class="card empty-state"><h3>{{ 'Cette annonce n’est plus disponible' | t }}</h3></div> }
    @else {
      <form class="card lf-card" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <h1 class="m-hide">{{ (id ? 'Modifier l’annonce' : 'Détails de l’annonce') | t }}</h1>
        <div class="lf-me">
          <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="44" />
          <div><strong>{{ auth.fullName() }}</strong><small class="muted">{{ 'Annonce visible par tous sur YedPro' | t }}</small></div>
        </div>

        <div class="lf-photos">
          @for (p of photos; track p.preview; let i = $index) {
            <div class="lf-cell">
              <img [src]="p.preview" alt="" />
              @if (i === 0) { <b>{{ 'Couverture' | t }}</b> }
              @else if (!busy) { <button type="button" class="lf-first" (click)="cover(i)" [attr.aria-label]="'Choisir comme couverture' | t"><app-icon name="star" [size]="15" /></button> }
              @if (!busy) { <button type="button" class="lf-x" (click)="drop(i)" [attr.aria-label]="'Retirer la photo' | t"><app-icon name="close" [size]="16" /></button> }
            </div>
          }
          @if (photos.length < max) {
            <label class="lf-cell lf-add" [class.off]="busy || !!reading">
              <app-icon name="photo" [size]="26" /><span>{{ 'Ajouter des photos' | t }}</span>
              <input type="file" accept="image/*" multiple hidden [disabled]="busy || !!reading" (change)="pick($event)" />
            </label>
            <button type="button" class="lf-cell lf-add" [disabled]="busy || !!reading" (click)="openCamera()"><app-icon name="camera" [size]="26" /><span>{{ 'Prendre une photo' | t }}</span></button>
            <input #native type="file" accept="image/*" capture="environment" hidden (change)="pick($event)" />
          }
        </div>
        <p class="small muted">{{ (reading ? 'Préparation…' : 'Photos : {n} / {max}. La première sert de couverture.') | t: { n: photos.length, max } }}</p>
        @if (photoError) { <p class="error" role="alert">{{ photoError }}</p> }

        <label>{{ 'Titre' | t }}
          <input formControlName="title" maxlength="100" [placeholder]="'Ex. : Perceuse à percussion Bosch' | t" dir="auto" />
          <app-field-error [control]="form.controls.title" [text]="'Donnez un titre d’au moins 3 caractères.' | t" />
        </label>
        <label>{{ 'Prix (DT)' | t }} <span class="muted lf-hint">{{ '(0 = gratuit)' | t }}</span>
          <input type="number" inputmode="decimal" min="0" formControlName="price" [placeholder]="'Ex. : 180' | t" />
          <app-field-error [control]="form.controls.price" [text]="'Le prix doit être un nombre positif.' | t" />
        </label>
        <div class="lf-row">
          <label>{{ 'Catégorie' | t }}
            <select formControlName="category">
              <option [ngValue]="null" disabled>{{ 'Choisir…' | t }}</option>
              @for (c of cats; track c.id) { <option [ngValue]="c.id">{{ c.label }}</option> }
            </select>
            <app-field-error [control]="form.controls.category" [text]="'Choisissez une catégorie.' | t" />
          </label>
          <label>{{ 'État' | t }}
            <select formControlName="condition">
              <option [ngValue]="null" disabled>{{ 'Choisir…' | t }}</option>
              @for (c of conditions; track c.id) { <option [ngValue]="c.id">{{ c.label }}</option> }
            </select>
            <app-field-error [control]="form.controls.condition" [text]="'Indiquez l’état de l’article.' | t" />
          </label>
        </div>
        <div class="lf-place"><span>{{ 'Ville' | t }}</span>
          <app-place-picker formControlName="cityId" [cities]="cities" [placeholder]="'Choisir…' | t" />
          <app-field-error [control]="form.controls.cityId" [text]="'Choisissez le gouvernorat et la délégation.' | t" />
        </div>
        <label>{{ 'Description' | t }} <span class="muted lf-hint">{{ '(facultatif)' | t }}</span>
          <textarea formControlName="description" rows="4" maxlength="3000" [placeholder]="'Marque, dimensions, quantité, défauts…' | t" dir="auto"></textarea>
        </label>
        <p class="lf-tip"><app-icon name="info" [size]="18" /> {{ 'Des photos nettes et un prix juste font vendre plus vite. Ne mettez pas votre adresse : seule la ville est affichée.' | t }}</p>
        @if (error) { <p class="error" role="alert">{{ error }}</p> }
        @if (busy) { <div class="lf-bar" role="progressbar" [attr.aria-valuenow]="percent"><i [style.width.%]="percent"></i></div> }
        <div class="lf-actions">
          <button type="button" class="btn btn-ghost" [disabled]="busy" (click)="cancel()">{{ 'Annuler' | t }}</button>
          <button class="btn btn-primary" [disabled]="busy || !!reading">{{ (busy ? 'Envoi…' : id ? 'Enregistrer' : 'Publier') | t }}</button>
        </div>
      </form>
    }
  </div>
  @if (camera) { <app-camera (closed)="closeCamera()" (taken)="taken($event)" (native)="nativeCamera()" /> }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .lf { max-width: 640px; margin: 20px auto; padding: 0 12px; }
    .lf-back { display: inline-flex; align-items: center; gap: 4px; font-weight: 600; margin-bottom: 8px; }
    .lf-card { padding: 16px; }
    h1 { font-size: 22px; margin: 0 0 14px; }
    .lf-me { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
    .lf-me small { display: block; }
    .lf-photos { display: grid; grid-template-columns: repeat(auto-fill, minmax(104px, 1fr)); gap: 8px; }
    .lf-cell { position: relative; aspect-ratio: 1; border-radius: 8px; overflow: hidden; background: var(--btn-gray); margin: 0; }
    .lf-cell img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .lf-cell b { position: absolute; bottom: 4px; inset-inline-start: 4px; background: rgba(0,0,0,.65); color: #fff; border-radius: 5px; padding: 2px 6px; font-size: 11px; }
    .lf-add { border: 1px dashed var(--line); background: none; color: var(--ink); cursor: pointer; padding: 6px; text-align: center; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; font: 600 12px/1.25 inherit; font-family: inherit; }
    .lf-add:hover { background: var(--hover); }
    .lf-add.off, .lf-add:disabled { opacity: .5; cursor: default; }
    .lf-x, .lf-first { position: absolute; top: 4px; width: 28px; height: 28px; border: none; border-radius: 50%; padding: 0; background: rgba(0,0,0,.6); color: #fff; cursor: pointer; display: flex; align-items: center; justify-content: center; }
    .lf-x { inset-inline-end: 4px; }
    .lf-first { inset-inline-start: 4px; }
    .lf-card > label, .lf-row, .lf-place { margin-top: 14px; }
    label > input, label > select, label > textarea { margin-top: 4px; font-weight: 400; }
    .lf-hint { font-weight: 400; }
    .lf-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .lf-row label { min-width: 0; margin: 0; }
    .lf-place > span { display: block; font-weight: 600; font-size: 13px; margin-bottom: 4px; }
    .lf-tip { display: flex; gap: 8px; background: var(--bg); border-radius: 8px; padding: 10px 12px; font-size: 14px; }
    .lf-tip app-icon { color: var(--blue); }
    .lf-bar { height: 6px; border-radius: 3px; background: var(--btn-gray); overflow: hidden; margin: 10px 0; }
    .lf-bar i { display: block; height: 100%; background: var(--blue); transition: width .2s; }
    .lf-actions { display: flex; justify-content: flex-end; gap: 8px; }
    @media (max-width: 768px) {
      .lf { margin: 0; padding: 0; }
      .lf-card { border-radius: 0; box-shadow: none; }
      .lf-actions .btn { flex: 1; height: 42px; }
    }
  `]
})
export class ListingFormComponent implements OnInit, OnDestroy {
  private api = inject(ApiService);
  private ref = inject(ReferenceService);
  private router = inject(Router);
  private fb = inject(NonNullableFormBuilder);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private toast = inject(ToastService);
  auth = inject(AuthService);
  /** Annonce à modifier (absente : nouvelle annonce). */
  readonly id = inject(ActivatedRoute).snapshot.paramMap.get('id');

  cats = categoriesFor(null);
  readonly conditions = CONDITIONS;
  readonly max = MAX_PHOTOS;
  cities: City[] = [];
  photos: Picture[] = [];
  form = this.fb.group({
    title: ['', minTrimmed(3)],
    price: this.fb.control<number | null>(null, [Validators.required, Validators.min(0), Validators.max(10_000_000)]),
    category: this.fb.control<number | null>(null, Validators.required),
    condition: this.fb.control<ListingCondition | null>(null, Validators.required),
    cityId: this.fb.control<number | null>(null, Validators.required),
    description: ''
  });
  loading = !!this.id;
  missing = false;
  busy = false;
  percent = 0;
  reading = 0;
  camera = false;
  error = '';
  photoError = '';

  async ngOnInit() {
    try {
      this.cities = await firstValueFrom(this.ref.cities$);
      if (!this.id) {
        // La ville de la fiche de l'artisan est proposée d'office.
        if (this.auth.isArtisan) this.api.getArtisan(this.auth.userId!).subscribe({ next: a => { if (this.form.value.cityId == null && a.cityId) this.form.controls.cityId.setValue(a.cityId); }, error: () => {} });
        return;
      }
      const l = await firstValueFrom(this.api.listing(this.id));
      if (!l.isMine) { this.missing = true; return; }
      this.photos = l.photos.map(url => ({ preview: url, url }));
      this.cats = categoriesFor(l.category);
      this.form.setValue({ title: l.title, price: l.price, category: l.category, condition: l.condition, cityId: l.cityId, description: l.description ?? '' });
    } catch { this.missing = !!this.id; }
    finally { this.loading = false; }
  }
  ngOnDestroy() { this.photos.forEach(p => this.release(p)); }

  // ---------- Photos ----------
  pick(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const files = Array.from(input.files ?? []);
    input.value = '';
    return this.add(files);
  }
  private async add(files: File[]) {
    if (!files.length) return;
    const free = this.max - this.photos.length;
    this.photoError = files.length > free ? t('Dix photos au maximum.') : '';
    this.reading++;
    try {
      for (const f of files.slice(0, free)) {
        try {
          const file = await prepareMedia(f);
          if (!file.type.startsWith('image/')) { this.photoError = t('Choisissez une photo, pas une vidéo.'); continue; }
          this.photos.push({ file, preview: URL.createObjectURL(file) });
        } catch (e) { this.photoError = e instanceof MediaRefused ? e.message : t('Envoi impossible.'); }
      }
    } finally { this.reading--; }
  }
  cover(i: number) { this.photos.unshift(...this.photos.splice(i, 1)); }
  drop(i: number) { this.photos.splice(i, 1).forEach(p => this.release(p)); }
  private release(p: Picture) { if (p.file) URL.revokeObjectURL(p.preview); }

  openCamera() { this.camera = true; }
  closeCamera() { this.camera = false; }
  taken(f: File) { this.camera = false; this.add([f]); }
  /** L'appareil photo intégré n'est pas disponible : celui du téléphone prend le relais. */
  nativeCamera() { this.camera = false; this.host.nativeElement.querySelector<HTMLInputElement>('input[capture]')?.click(); }

  // ---------- Envoi ----------
  cancel() { this.router.navigateByUrl(this.id ? '/marketplace/' + this.id : '/marketplace'); }

  async save() {
    if (this.busy) return;
    const ok = checkForm(this.form, this.host.nativeElement);
    this.photoError = this.photos.length ? '' : t('Ajoutez au moins une photo.');
    if (!ok || this.photoError) {
      if (this.photoError) this.host.nativeElement.querySelector('.lf-photos')?.scrollIntoView({ block: 'center' });
      return;
    }
    this.busy = true;
    this.percent = 0;
    this.error = '';
    try {
      const todo = this.photos.filter(p => !p.url);
      const total = todo.reduce((s, p) => s + p.file!.size, 0);
      let sent = 0;
      for (const p of todo) {
        const size = p.file!.size;
        p.url = (await lastValueFrom(this.api.uploadMedia(p.file!).pipe(
          tap(x => { if (x.progress) this.percent = Math.min(99, Math.round(100 * (sent + size * x.percent / 100) / total)); })))).url;
        sent += size;
      }
      const v = this.form.getRawValue();
      const dto = {
        title: v.title.trim(), price: v.price!, category: v.category!, condition: v.condition!, cityId: v.cityId!,
        description: v.description.trim() || null, photos: this.photos.map(p => p.url!)
      };
      let id = this.id;
      if (id) await firstValueFrom(this.api.editListing(id, dto));
      else id = (await firstValueFrom(this.api.createListing(dto))).id;
      this.toast.show(this.id ? t('Annonce mise à jour.') : t('Votre annonce est en ligne.'));
      this.router.navigateByUrl('/marketplace/' + id, { replaceUrl: true });
    } catch (e) {
      this.error = apiError(e, t('L’annonce n’a pas pu être publiée. Vérifiez votre connexion et réessayez.'));
    } finally { this.busy = false; }
  }
}
