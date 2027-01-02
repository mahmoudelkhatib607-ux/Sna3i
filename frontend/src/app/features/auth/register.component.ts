import { Component, ElementRef, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ReferenceService } from '../../core/services/reference.service';
import { City, Trade } from '../../core/models/models';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { FieldErrorComponent, checkForm, email, minTrimmed } from '../../shared/forms';
import { PlacePickerComponent } from '../../shared/place-picker.component';
import { apiError } from '../../core/http/api-error';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, FieldErrorComponent, PlacePickerComponent, RouterLink, I18N],
  template: `
  <div class="reg-page">
    <a routerLink="/login" class="wordmark"><img src="icons/logo.png" alt="" class="brand-mark small" />YedPro</a>

    <form class="reg-card" [formGroup]="form" (ngSubmit)="submit()" novalidate>
      <header class="reg-head">
        <h2>{{ 'Créer un compte' | t }}</h2>
        <p>{{ 'C’est rapide et facile.' | t }}</p>
      </header>

      <div class="reg-body">
        <div>
          <input formControlName="fullName" [placeholder]="'Nom complet' | t" [attr.aria-label]="'Nom complet' | t" autocomplete="name" dir="auto" />
          <app-field-error [control]="form.controls.fullName" [text]="'Indiquez votre nom.' | t" />
        </div>
        <div>
          <input formControlName="email" type="email" [placeholder]="'Adresse e-mail' | t" [attr.aria-label]="'Adresse e-mail' | t" autocomplete="email" />
          <app-field-error [control]="form.controls.email" [text]="'Saisissez une adresse e-mail valide.' | t" />
        </div>
        <!-- Numéro de téléphone : toujours de gauche à droite (classe globale .ltr, active en arabe seulement). -->
        <div>
          <input formControlName="phone" type="tel" class="ltr" [placeholder]="'Téléphone (optionnel)' | t" [attr.aria-label]="'Téléphone (optionnel)' | t" autocomplete="tel" />
          <app-field-error [control]="form.controls.phone" [text]="'Ce numéro ne semble pas valide.' | t" />
        </div>
        <div>
          <input formControlName="password" type="password" [placeholder]="'Mot de passe (8 caractères min.)' | t" [attr.aria-label]="'Mot de passe (8 caractères min.)' | t" autocomplete="new-password" />
          <app-field-error [control]="form.controls.password" [text]="'Au moins 8 caractères, avec une majuscule, une minuscule et un chiffre.' | t" />
        </div>

        <div class="reg-label">{{ 'Ville' | t }}</div>
        <div>
          <app-place-picker formControlName="cityId" [cities]="cities" [placeholder]="'Choisir votre gouvernorat' | t" />
          <app-field-error [control]="form.controls.cityId" [text]="'Choisissez aussi la délégation.' | t" />
        </div>

        <div class="reg-label">{{ 'Je suis' | t }}</div>
        <div class="role-row">
          <label class="role-box" [class.on]="form.value.isClient">
            <span>{{ 'Client' | t }}</span>
            <input type="checkbox" formControlName="isClient" />
          </label>
          <label class="role-box" [class.on]="form.value.isArtisan">
            <span>{{ 'Artisan' | t }}</span>
            <input type="checkbox" formControlName="isArtisan" />
          </label>
        </div>

        @if (form.value.isArtisan) {
          <div class="reg-label">{{ 'Mes métiers' | t }}</div>
          <div class="chip-row">
            @for (tr of trades; track tr.id) {
              <button type="button" class="chip" [class.active]="form.controls.tradeIds.value.includes(tr.id)" (click)="toggleTrade(tr.id)">{{ tr.name | t }}</button>
            }
          </div>
        }

        <p class="legal">{{ 'En cliquant sur S’inscrire, vous acceptez que vos informations de profil soient visibles par les autres membres de YedPro.' | t }}</p>

        @if (error) { <div class="error">{{ error }}</div> }
        <button type="submit" class="btn btn-green signup" [disabled]="loading">
          {{ (loading ? 'Création…' : 'S’inscrire') | t }}
        </button>
        <a routerLink="/login" class="have-account">{{ 'Vous avez déjà un compte ?' | t }}</a>
      </div>
    </form>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .reg-page { min-height: 100vh; background: var(--bg); display: flex; flex-direction: column; align-items: center; padding: 32px 16px 64px; }
    .wordmark {
      color: var(--blue); font-size: 56px; font-weight: 800; letter-spacing: -2px; line-height: 1;
      margin-bottom: 24px; text-decoration: none !important;
    }
    .reg-card {
      width: 100%; max-width: 432px; background: #fff; border-radius: 8px;
      box-shadow: 0 2px 4px rgba(0,0,0,.1), 0 8px 16px rgba(0,0,0,.1);
    }
    .reg-head { padding: 12px 16px; border-bottom: 1px solid #DADDE1; text-align: center; }
    .reg-head h2 { margin: 0; font-size: 25px; font-weight: 600; }
    .reg-head p { margin: 4px 0 0; font-size: 15px; color: #606770; }
    .reg-body { padding: 16px; display: flex; flex-direction: column; gap: 10px; }
    .reg-body input:not([type=checkbox]), .reg-body select {
      height: 40px; padding: 8px 11px; background-color: #F5F6F7; border-color: #CCD0D5; font-size: 15px;
    }
    .reg-body input.ng-invalid.ng-touched { border-color: var(--red); }
    .reg-label { font-size: 12px; color: #606770; margin: 4px 0 -4px; }
    .role-row { display: flex; gap: 12px; }
    .role-box {
      flex: 1; display: flex; align-items: center; justify-content: space-between; margin: 0;
      height: 36px; padding: 0 10px; border: 1px solid #CCD0D5; border-radius: 4px;
      font-size: 15px; font-weight: 400; cursor: pointer;
    }
    .role-box.on { border-color: var(--blue); background: var(--blue-soft); }
    .chip-row .chip { height: 32px; font-size: 14px; padding: 0 12px; }
    .legal { font-size: 11px; color: #777; margin: 6px 0 0; line-height: 1.4; }
    .signup { align-self: center; height: 36px; min-width: 194px; font-size: 18px; font-weight: 700; margin-top: 6px; }
    .have-account { text-align: center; font-size: 17px; color: var(--blue); margin-top: 6px; }
  `]
})
export class RegisterComponent implements OnInit {
  private fb = inject(NonNullableFormBuilder);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);

  form = this.fb.group({
    fullName: ['', minTrimmed(2)],
    email: ['', email],
    phone: ['', Validators.pattern(/^\s*\+?[\d\s().-]{8,20}$/)],
    // Mêmes règles que le serveur.
    password: ['', [Validators.required, Validators.pattern(/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d).{8,}$/)]],
    cityId: this.fb.control<number | null>(null),
    isClient: true,
    isArtisan: false,
    tradeIds: this.fb.control<number[]>([])
  });
  cities: City[] = []; trades: Trade[] = [];
  error = ''; loading = false;

  constructor(private auth: AuthService, private ref: ReferenceService, private router: Router) {}
  ngOnInit() {
    this.ref.cities$.subscribe(c => this.cities = c);
    this.ref.trades$.subscribe(list => this.trades = list);
  }
  toggleTrade(id: number) {
    const c = this.form.controls.tradeIds;
    c.setValue(c.value.includes(id) ? c.value.filter(x => x !== id) : [...c.value, id]);
  }
  submit() {
    this.error = '';
    if (this.loading || !checkForm(this.form, this.host.nativeElement)) return;
    const v = this.form.getRawValue();
    const roles: string[] = [];
    if (v.isClient) roles.push('Client');
    if (v.isArtisan) roles.push('Artisan');
    if (!roles.length) { this.error = t('Choisissez au moins un rôle.'); return; }
    this.loading = true;
    this.auth.register({
      email: v.email.trim(), phone: v.phone.trim() || null, password: v.password,
      fullName: v.fullName.trim(), cityId: v.cityId, roles,
      tradeIds: v.isArtisan ? v.tradeIds : null
    }).subscribe({
      next: () => this.router.navigate(['/feed']),
      error: (e) => {
        this.error = apiError(e, t('Échec de l’inscription.'));
        this.loading = false;
      }
    });
  }
}
