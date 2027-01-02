import { Component, Input, ChangeDetectionStrategy } from '@angular/core';
import { AbstractControl, FormGroup, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Outils communs aux formulaires réactifs. */

/** Texte d'au moins `min` caractères, espaces de début et de fin non comptés. */
export function minTrimmed(min: number): ValidatorFn {
  return (c: AbstractControl): ValidationErrors | null => String(c.value ?? '').trim().length >= min ? null : { minTrimmed: min };
}

/** Adresse e-mail plausible (même règle que « mot de passe oublié »). */
export function email(c: AbstractControl): ValidationErrors | null {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(c.value ?? '').trim()) ? null : { email: true };
}

/** Montre toutes les erreurs et place le curseur sur le premier champ à corriger. Vrai si tout est valide. */
export function checkForm(form: FormGroup, host: HTMLElement): boolean {
  if (form.valid) return true;
  form.markAllAsTouched();
  // Après l'affichage des messages.
  setTimeout(() => host.querySelector<HTMLElement>('input.ng-invalid, select.ng-invalid, textarea.ng-invalid, .ng-invalid > .pp-city')?.focus());
  return false;
}

/** Message sous un champ, visible une fois le champ quitté ou l'envoi tenté. `text` est déjà traduit. */
@Component({
  selector: 'app-field-error',
  standalone: true,
  template: `@if (control.invalid && control.touched) { <span class="field-error" role="alert">{{ text }}</span> }`,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: contents; }
    .field-error { display: block; color: var(--red); font-size: 13px; font-weight: 400; line-height: 1.35; margin: 4px 0; }
  `]
})
export class FieldErrorComponent {
  @Input({ required: true }) control!: AbstractControl;
  @Input({ required: true }) text!: string;
}
