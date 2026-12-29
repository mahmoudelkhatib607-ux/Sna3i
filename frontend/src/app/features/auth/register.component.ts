import { Component, OnInit } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { ReferenceService } from '../../core/services/reference.service';
import { City, Trade } from '../../core/models/models';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

@Component({
  selector: 'app-register',
  standalone: true,
  imports: [FormsModule, RouterLink, I18N],
  template: `
  <div class="reg-page">
    <a routerLink="/login" class="wordmark"><img src="icons/logo.png" alt="" class="brand-mark small" />YedPro</a>

    <form class="reg-card" (ngSubmit)="submit()">
      <header class="reg-head">
        <h2>{{ 'Créer un compte' | t }}</h2>
        <p>{{ 'C’est rapide et facile.' | t }}</p>
      </header>

      <div class="reg-body">
        <input name="fullName" [(ngModel)]="fullName" [placeholder]="'Nom complet' | t" autocomplete="name" dir="auto" />
        <input name="email" type="email" [(ngModel)]="email" [placeholder]="'Adresse e-mail' | t" autocomplete="email" />
        <!-- Numéro de téléphone : toujours de gauche à droite (classe globale .ltr, active en arabe seulement). -->
        <input name="phone" class="ltr" [(ngModel)]="phone" [placeholder]="'Téléphone (optionnel)' | t" autocomplete="tel" />
        <input name="password" type="password" [(ngModel)]="password" [placeholder]="'Nouveau mot de passe (6 caractères min.)' | t" autocomplete="new-password" />

        <div class="reg-label">{{ 'Ville' | t }}</div>
        <select name="city" [(ngModel)]="cityId">
          <option [ngValue]="null">{{ 'Choisir votre ville' | t }}</option>
          @for (c of cities; track c.id) { <option [ngValue]="c.id">{{ c.name | t }}</option> }
        </select>

        <div class="reg-label">{{ 'Je suis' | t }}</div>
        <div class="role-row">
          <label class="role-box" [class.on]="isClient">
            <span>{{ 'Client' | t }}</span>
            <input type="checkbox" name="isClient" [(ngModel)]="isClient" />
          </label>
          <label class="role-box" [class.on]="isArtisan">
            <span>{{ 'Artisan' | t }}</span>
            <input type="checkbox" name="isArtisan" [(ngModel)]="isArtisan" />
          </label>
        </div>

        @if (isArtisan) {
          <div class="reg-label">{{ 'Mes métiers' | t }}</div>
          <div class="chip-row">
            @for (tr of trades; track tr.id) {
              <button type="button" class="chip" [class.active]="tradeIds.includes(tr.id)" (click)="toggleTrade(tr.id)">{{ tr.name | t }}</button>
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
  isClient = true; isArtisan = false;
  fullName = ''; email = ''; phone = ''; password = '';
  cityId: number | null = null; tradeIds: number[] = [];
  cities: City[] = []; trades: Trade[] = [];
  error = ''; loading = false;

  constructor(private auth: AuthService, private ref: ReferenceService, private router: Router) {}
  ngOnInit() {
    this.ref.cities$.subscribe(c => this.cities = c);
    this.ref.trades$.subscribe(list => this.trades = list);
  }
  toggleTrade(id: number) {
    this.tradeIds = this.tradeIds.includes(id) ? this.tradeIds.filter(x => x !== id) : [...this.tradeIds, id];
  }
  submit() {
    this.error = '';
    const roles: string[] = [];
    if (this.isClient) roles.push('Client');
    if (this.isArtisan) roles.push('Artisan');
    if (!roles.length) { this.error = t('Choisissez au moins un rôle.'); return; }
    this.loading = true;
    this.auth.register({
      email: this.email, phone: this.phone || null, password: this.password,
      fullName: this.fullName, cityId: this.cityId, roles,
      tradeIds: this.isArtisan ? this.tradeIds : null
    }).subscribe({
      next: () => this.router.navigate(['/feed']),
      error: (e) => {
        // Messages de l'API (en français) traduits s'ils figurent dans le dictionnaire (i18n/*/api.ts).
        this.error = Array.isArray(e?.error) ? e.error.map((m: string) => t(m)).join(' ')
          : (typeof e?.error === 'string' ? t(e.error) : t('Échec de l’inscription.'));
        this.loading = false;
      }
    });
  }
}
