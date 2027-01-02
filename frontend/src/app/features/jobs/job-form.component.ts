import { Component, ElementRef, EventEmitter, Input, OnDestroy, Output, inject, ChangeDetectionStrategy } from '@angular/core';
import { AbstractControl, NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { of, switchMap } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { identify, shrinkImage } from '../../core/services/image-resize';
import { apiError } from '../../core/http/api-error';
import { City, JobRequest, Trade } from '../../core/models/models';
import { FieldErrorComponent, checkForm, minTrimmed } from '../../shared/forms';
import { IconComponent } from '../../shared/icon.component';
import { PlacePickerComponent } from '../../shared/place-picker.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

const MAX_PHOTOS = 6;
/** Limite du serveur pour une image. */
const MAX_BYTES = 5 * 1024 * 1024;
const today = () => new Date().toISOString().slice(0, 10);

/** Formulaire « Nouvelle demande » : besoin du client, photos, urgence. */
@Component({
  selector: 'app-job-form',
  imports: [ReactiveFormsModule, FieldErrorComponent, PlacePickerComponent, IconComponent, I18N],
  template: `
    <form class="card jb-form" [formGroup]="form" (ngSubmit)="publish()" novalidate [attr.aria-label]="'Publier une demande de travaux' | t">
      <h2>{{ 'Nouvelle demande' | t }}</h2>
      <div class="jb-row">
        <label>{{ 'Métier' | t }}
          <select formControlName="tradeId" required>
            <option [ngValue]="null" disabled>{{ 'Choisir…' | t }}</option>
            @for (t of trades; track t.id) { <option [ngValue]="t.id">{{ t.name | t }}</option> }
          </select>
          <app-field-error [control]="form.controls.tradeId" [text]="'Choisissez un métier.' | t" />
        </label>
        <div class="jb-place"><span class="jb-place-label">{{ 'Ville' | t }}</span>
          <app-place-picker formControlName="cityId" [cities]="cities" />
          <app-field-error [control]="form.controls.cityId" [text]="'Choisissez aussi la délégation.' | t" />
        </div>
      </div>
      <label>{{ 'Titre' | t }}
        <input formControlName="title" maxlength="120" [placeholder]="'Ex. : Repeindre un salon de 30 m²' | t" required dir="auto" />
        <app-field-error [control]="form.controls.title" [text]="'Donnez un titre d’au moins 5 caractères.' | t" />
      </label>
      <label>{{ 'Description' | t }}
        <textarea formControlName="description" maxlength="3000" rows="4"
                  [placeholder]="'Surface, état actuel, matériaux souhaités, accès, contraintes…' | t" required dir="auto"></textarea>
        <app-field-error [control]="form.controls.description" [text]="'Décrivez vos travaux en 10 caractères au moins.' | t" />
      </label>
      <div class="jb-row">
        <label>{{ 'Budget indicatif' | t }} <span class="muted">{{ '(DT, facultatif)' | t }}</span>
          <input type="number" min="0" formControlName="budget" [placeholder]="'Ex. : 900' | t" />
          <app-field-error [control]="form.controls.budget" [text]="'Le budget doit être un nombre positif.' | t" />
        </label>
        <label>{{ 'Date souhaitée' | t }} <span class="muted">{{ '(facultatif)' | t }}</span>
          <input type="date" [min]="today" formControlName="preferredDate" />
          <app-field-error [control]="form.controls.preferredDate" [text]="'Choisissez une date à partir d’aujourd’hui.' | t" />
        </label>
      </div>
      <label class="jb-urgent-toggle">
        <input type="checkbox" formControlName="isUrgent" />
        <span><app-icon name="flash" [size]="16" /> <span [innerHTML]="'<strong>Urgent</strong> — intervention souhaitée sous 24–48 h' | thtml"></span></span>
      </label>
      <div class="jb-photos">
        @for (f of previews; track f.url; let i = $index) {
          <span class="jb-thumb"><img [src]="f.url" alt="" /><button type="button" (click)="removePhoto(i)" [attr.aria-label]="'Retirer la photo' | t"><app-icon name="close" [size]="14" /></button></span>
        }
        @if (previews.length < 6) {
          <label class="jb-add-photo" [title]="'Ajouter des photos' | t">
            <app-icon name="photo" [size]="22" /><span>{{ 'Photos' | t }}</span>
            <input type="file" accept="image/*" multiple hidden (change)="addPhotos($event)" />
          </label>
        }
      </div>
      @if (formError) { <p class="error" role="alert">{{ formError }}</p> }
      <div class="jb-form-actions">
        <button type="button" class="btn btn-ghost" (click)="cancel.emit()">{{ 'Annuler' | t }}</button>
        <button type="submit" class="btn btn-primary" [disabled]="publishing">{{ (publishing ? 'Publication…' : 'Publier la demande') | t }}</button>
      </div>
    </form>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .jb-form { margin-bottom: 16px; padding: 16px; }
    .jb-form h2 { font-size: 18px; margin: 0 0 12px; }
    .jb-form label, .jb-place { margin-bottom: 10px; }
    .jb-place-label { display: block; font-weight: 600; font-size: 14px; margin-bottom: 4px; }
    .jb-form label > input, .jb-form label > select, .jb-form label > textarea { margin-top: 4px; font-weight: 400; }
    .jb-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .jb-urgent-toggle { display: flex; align-items: center; gap: 8px; font-weight: 400; cursor: pointer; background: #FFF5F5; border-radius: 8px; padding: 10px 12px; }
    .jb-urgent-toggle span { display: inline-flex; align-items: center; gap: 4px; }
    .jb-urgent-toggle app-icon { color: #C4122F; }
    .jb-photos { display: flex; flex-wrap: wrap; gap: 8px; margin: 4px 0 10px; }
    .jb-thumb { position: relative; width: 84px; height: 84px; border-radius: 8px; overflow: hidden; }
    .jb-thumb img { width: 100%; height: 100%; object-fit: cover; }
    .jb-thumb button { position: absolute; top: 4px; inset-inline-end: 4px; width: 24px; height: 24px; border-radius: 50%; border: none; background: rgba(0,0,0,.6); color: #fff; display: flex; align-items: center; justify-content: center; cursor: pointer; padding: 0; }
    .jb-add-photo { width: 84px; height: 84px; border-radius: 8px; border: 1px dashed var(--line); display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; color: var(--muted); cursor: pointer; font-weight: 600; font-size: 12px; margin: 0; }
    .jb-add-photo:hover { background: var(--hover); }
    .jb-add-photo app-icon { color: #45BD62; }
    .jb-form-actions { display: flex; justify-content: flex-end; gap: 8px; }
    @media (max-width: 560px) { .jb-row { grid-template-columns: 1fr; gap: 0; } }
  `]
})
export class JobFormComponent implements OnDestroy {
  @Input() trades: Trade[] = [];
  @Input() cities: City[] = [];
  @Output() published = new EventEmitter<JobRequest>();
  @Output() cancel = new EventEmitter<void>();

  private api = inject(ApiService);
  private fb = inject(NonNullableFormBuilder);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly today = today();
  form = this.fb.group({
    tradeId: this.fb.control<number | null>(null, Validators.required),
    cityId: this.fb.control<number | null>(null),
    title: ['', minTrimmed(5)],
    description: ['', minTrimmed(10)],
    budget: this.fb.control<number | null>(null, Validators.min(0)),
    preferredDate: ['', (c: AbstractControl) => !c.value || c.value >= today() ? null : { past: true }],
    isUrgent: false
  });
  previews: { file: File; url: string }[] = [];
  publishing = false;
  formError = '';

  ngOnDestroy() { this.previews.forEach(p => URL.revokeObjectURL(p.url)); }

  async addPhotos(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const picked = Array.from(input.files ?? []);
    input.value = '';
    this.formError = '';
    for (const raw of picked) {
      if (this.previews.length >= MAX_PHOTOS) break;
      const f = await identify(raw);
      if (!f.type.startsWith('image/')) continue;
      // Réduite tout de suite : une photo de téléphone dépasse souvent la limite avant réduction.
      const file = await shrinkImage(f);
      if (file.size > MAX_BYTES) { this.formError = t('« {name} » dépasse 5 Mo.', { name: f.name }); continue; }
      this.previews.push({ file, url: URL.createObjectURL(file) });
    }
  }
  removePhoto(i: number) { URL.revokeObjectURL(this.previews[i].url); this.previews.splice(i, 1); }

  publish() {
    if (this.publishing || !checkForm(this.form, this.host.nativeElement)) return;
    this.publishing = true;
    this.formError = '';
    const v = this.form.getRawValue();
    const files = this.previews.map(p => p.file);
    (files.length ? this.api.uploadFiles(files) : of({ urls: [] as string[] })).pipe(
      switchMap(up => this.api.createJobRequest({
        tradeId: v.tradeId!, cityId: v.cityId, title: v.title.trim(), description: v.description.trim(),
        budget: v.budget || null, isUrgent: v.isUrgent, preferredDate: v.preferredDate || null, photoUrls: up.urls
      }))
    ).subscribe({
      next: j => { this.publishing = false; this.published.emit(j); },
      error: e => {
        this.publishing = false;
        this.formError = apiError(e, t('La demande n’a pas pu être publiée. Vérifiez les champs.'));
      }
    });
  }
}
