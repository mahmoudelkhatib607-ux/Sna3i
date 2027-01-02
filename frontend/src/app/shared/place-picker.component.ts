import { Component, EventEmitter, Input, Output, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule, ControlValueAccessor, NG_VALIDATORS, NG_VALUE_ACCESSOR, ValidationErrors, Validator } from '@angular/forms';
import { City } from '../core/models/models';
import { I18N } from '../core/i18n/i18n.pipes';
import { LANG, t } from '../core/i18n/i18n';

/** Zone choisie dans un filtre : toute la Tunisie, un gouvernorat, ou une délégation précise. */
export interface Area { governorate: string | null; cityId: number | null; }
export const ANYWHERE: Area = { governorate: null, cityId: null };

/** Nom à traduire de la zone (délégation, sinon gouvernorat). */
export function areaName(area: Area, cities: City[]): string {
  return cities.find(c => c.id === area.cityId)?.name ?? area.governorate ?? '';
}

/**
 * Choix d'un lieu en deux temps : gouvernorat, puis délégation.
 * - Formulaire (formControlName ou ngModel) : la valeur est l'identifiant de la délégation ; un gouvernorat sans
 *   délégation est une erreur.
 * - Filtre ([area] et (areaChange)) : un gouvernorat entier est un choix valable.
 */
@Component({
  selector: 'app-place-picker',
  imports: [FormsModule, I18N],
  template: `
    <select class="pp-gov" [ngModel]="governorate" [ngModelOptions]="{ standalone: true }" (ngModelChange)="pickGovernorate($event)"
            (blur)="touched()" [disabled]="disabled" [attr.aria-label]="'Gouvernorat' | t">
      <option [ngValue]="null">{{ placeholder }}</option>
      @for (g of governorates; track g) { <option [ngValue]="g">{{ g | t }}</option> }
    </select>
    @if (governorate) {
      <select class="pp-city" [class.missing]="!area && cityId === null && wasTouched" [ngModel]="cityId" [ngModelOptions]="{ standalone: true }"
              (ngModelChange)="pickCity($event)" (blur)="touched()" [disabled]="disabled" [attr.aria-label]="'Délégation' | t">
        <option [ngValue]="null">{{ (area ? 'Tout le gouvernorat' : 'Choisir la délégation…') | t }}</option>
        @for (c of places; track c.id) { <option [ngValue]="c.id">{{ c.name | t }}</option> }
      </select>
    }
  `,
  styles: [`
    :host { display: flex; flex-wrap: wrap; gap: 8px; min-width: 0; }
    select { flex: 1 1 205px; min-width: 0; width: auto; }
    select.missing { border-color: var(--red); }
  `],
  changeDetection: ChangeDetectionStrategy.Eager,
  providers: [
    { provide: NG_VALUE_ACCESSOR, useExisting: PlacePickerComponent, multi: true },
    { provide: NG_VALIDATORS, useExisting: PlacePickerComponent, multi: true }
  ]
})
export class PlacePickerComponent implements ControlValueAccessor, Validator {
  /** Premier choix (« Toute la Tunisie », « Choisir… »), déjà traduit. */
  @Input() placeholder = t('Toute la Tunisie');
  @Input() set cities(list: City[]) {
    this.all = list;
    const byName = (a: string, b: string) => t(a).localeCompare(t(b), LANG === 'fr' ? 'fr' : 'ar');
    this.governorates = [...new Set(list.map(c => c.governorate))].sort(byName);
    this.sorted = [...list].sort((a, b) => byName(a.name, b.name));
    this.show(this.cityId, this.governorate);
  }
  /** Présent : le composant sert de filtre. */
  @Input() set area(a: Area | undefined) { this._area = a; if (a) this.show(a.cityId, a.governorate); }
  get area() { return this._area; }
  @Output() areaChange = new EventEmitter<Area>();

  governorates: string[] = [];
  places: City[] = [];
  governorate: string | null = null;
  cityId: number | null = null;
  disabled = false;
  wasTouched = false;

  private _area?: Area;
  private all: City[] = [];
  private sorted: City[] = [];
  private changed: (v: number | null) => void = () => {};
  private onTouched: () => void = () => {};
  private revalidate: () => void = () => {};

  pickGovernorate(g: string | null) { this.show(null, g); this.emit(); }
  pickCity(id: number | null) { this.show(id, this.governorate); this.emit(); }
  touched() { if (this.governorate) this.wasTouched = true; this.onTouched(); }

  private show(cityId: number | null, governorate: string | null) {
    this.cityId = cityId;
    this.governorate = this.all.find(c => c.id === cityId)?.governorate ?? governorate;
    this.places = this.sorted.filter(c => c.governorate === this.governorate);
  }
  private emit() {
    if (this._area) this.areaChange.emit({ governorate: this.governorate, cityId: this.cityId });
    this.changed(this.cityId);
    this.revalidate();
  }

  // ---------- Formulaire ----------
  writeValue(v: number | null) { this.show(v ?? null, v == null ? null : this.governorate); }
  registerOnChange(fn: (v: number | null) => void) { this.changed = fn; }
  registerOnTouched(fn: () => void) { this.onTouched = fn; }
  registerOnValidatorChange(fn: () => void) { this.revalidate = fn; }
  setDisabledState(d: boolean) { this.disabled = d; }
  validate(): ValidationErrors | null { return this.governorate && this.cityId === null ? { place: true } : null; }
}
