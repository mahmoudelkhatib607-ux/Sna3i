import { Component, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';

/** « Mot de passe oublié » : envoie un lien de réinitialisation par e-mail. */
@Component({
  selector: 'app-forgot-password',
  imports: [FormsModule, RouterLink, I18N],
  template: `
  <div class="pw-page">
    <a routerLink="/login" class="pw-logo"><img src="icons/logo.png" alt="" class="brand-mark small" />YedPro</a>
    <form class="pw-card" (ngSubmit)="submit()">
      <h2>{{ 'Mot de passe oublié' | t }}</h2>
      <div class="pw-body">
        @if (!sent) {
          <p>{{ 'Saisissez l’adresse e-mail de votre compte. Nous vous enverrons un lien pour choisir un nouveau mot de passe.' | t }}</p>
          <input type="email" name="email" [(ngModel)]="email" [placeholder]="'Adresse e-mail' | t" autocomplete="email" required autofocus />
          @if (error) { <div class="error">{{ error }}</div> }
        } @else {
          <p><strong>{{ 'Vérifiez votre boîte de réception.' | t }}</strong></p>
          <p [innerHTML]="'Si un compte YedPro est associé à <strong>{email}</strong>, vous allez recevoir un e-mail avec un lien de réinitialisation. Ce lien est valable 2 heures.' | thtml: { email }"></p>
          <p class="muted small">{{ 'Pensez à regarder dans les courriers indésirables.' | t }}</p>
        }
      </div>
      <div class="pw-foot">
        <a routerLink="/login" class="btn btn-secondary-gray">{{ (sent ? 'Retour à la connexion' : 'Annuler') | t }}</a>
        @if (!sent) {
          <button type="submit" class="btn btn-primary" [disabled]="loading">{{ (loading ? 'Envoi…' : 'Envoyer le lien') | t }}</button>
        } @else {
          <button type="button" class="btn btn-primary" (click)="sent = false">{{ 'Renvoyer' | t }}</button>
        }
      </div>
    </form>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .pw-page { min-height: 100vh; background: var(--bg); display: flex; flex-direction: column; align-items: center; padding: 24px 16px; }
    .pw-logo { color: var(--blue); font-size: 44px; font-weight: 800; letter-spacing: -1.5px; margin: 16px 0 28px; }
    .pw-logo:hover { text-decoration: none; }
    .pw-card { width: 100%; max-width: 500px; background: #fff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,.1), 0 8px 16px rgba(0,0,0,.1); }
    .pw-card h2 { margin: 0; padding: 18px 16px; font-size: 20px; border-bottom: 1px solid var(--line-soft); }
    .pw-body { padding: 16px; font-size: 17px; }
    .pw-body p { margin: 0 0 12px; }
    .pw-body input { height: 52px; font-size: 17px; width: 100%; }
    .pw-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 16px; border-top: 1px solid var(--line-soft); }
    .btn-secondary-gray { background: var(--btn-gray); color: var(--ink); }
    .btn-secondary-gray:hover { background: var(--btn-gray-hover); text-decoration: none; }
  `]
})
export class ForgotPasswordComponent {
  private api = inject(ApiService);
  email = '';
  sent = false;
  loading = false;
  error = '';

  submit() {
    const email = this.email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { this.error = t('Saisissez une adresse e-mail valide.'); return; }
    this.error = '';
    this.loading = true;
    this.api.forgotPassword(email).subscribe({
      next: () => { this.loading = false; this.sent = true; },
      error: e => { this.loading = false; this.error = apiError(e, t('Le service est momentanément indisponible. Réessayez.')); }
    });
  }
}
