import { Component, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/services/auth.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { LangSwitchComponent } from '../../shared/lang-switch.component';
import { apiError } from '../../core/http/api-error';

@Component({
  selector: 'app-login',
  imports: [FormsModule, RouterLink, I18N, LangSwitchComponent],
  template: `
  <div class="landing">
    <div class="landing-inner">
      <section class="brand">
        <img src="icons/logo.png" alt="" class="brand-mark" />
        <h1 class="wordmark">YedPro</h1>
        <p class="tagline">{{ 'Avec YedPro, trouvez les meilleurs artisans de Tunisie, découvrez leurs réalisations et demandez un devis en quelques clics.' | t }}</p>
      </section>

      <section class="auth">
        <form class="auth-card" (ngSubmit)="submit()">
          <input type="email" name="email" [(ngModel)]="email" [placeholder]="'Adresse e-mail' | t" autocomplete="email" required autofocus />
          <input type="password" name="password" [(ngModel)]="password" [placeholder]="'Mot de passe' | t" autocomplete="current-password" required />
          @if (error) { <div class="error">{{ error }}</div> }
          <button type="submit" class="btn btn-primary btn-lg btn-block" [disabled]="loading">
            {{ (loading ? 'Connexion…' : 'Se connecter') | t }}
          </button>
          <a class="forgot-link" routerLink="/mot-de-passe-oublie">{{ 'Mot de passe oublié ?' | t }}</a>
          <a class="demo-link" (click)="fillDemo()">{{ 'Utiliser un compte de démonstration' | t }}</a>
          <div class="sep"></div>
          <a routerLink="/register" class="btn btn-green create">{{ 'Créer nouveau compte' | t }}</a>
        </form>
        <p class="below" [innerHTML]="'<strong>Vous êtes artisan ?</strong> Créez votre vitrine et recevez des demandes de devis.' | thtml"></p>
        <a class="help-link" routerLink="/aide">{{ 'Un problème pour vous connecter ? Contactez YedPro' | t }}</a>
        <app-lang-switch class="langs" />
      </section>
    </div>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .landing { min-height: 100vh; background: var(--bg); display: flex; align-items: center; padding: 40px 16px 80px; }
    .landing-inner {
      width: 100%; max-width: 980px; margin: 0 auto;
      display: flex; align-items: center; justify-content: space-between; gap: 32px;
    }
    .brand { flex: 1; max-width: 520px; padding-bottom: 80px; }
    .wordmark {
      margin: 0; margin-inline-start: -4px; color: var(--blue); font-size: 64px; font-weight: 800; letter-spacing: -2px; line-height: 1;
    }
    .tagline { font-size: 26px; line-height: 32px; margin: 16px 0 0; color: var(--ink); font-weight: 400; }

    .auth { width: 396px; flex-shrink: 0; text-align: center; }
    .auth-card {
      background: #fff; border-radius: 8px; padding: 16px 16px 24px;
      box-shadow: 0 2px 4px rgba(0,0,0,.1), 0 8px 16px rgba(0,0,0,.1);
      display: flex; flex-direction: column; gap: 12px;
    }
    .auth-card input { height: 52px; font-size: 17px; padding: 14px 16px; border-color: #DDDFE2; }
    .auth-card .btn-lg { margin-top: 4px; }
    .forgot-link { color: var(--blue); font-size: 14px; font-weight: 500; margin-top: 4px; }
    .demo-link { color: var(--blue); font-size: 14px; cursor: pointer; margin-top: 4px; }
    .sep { height: 1px; background: #DADDE1; margin: 8px 0 12px; }
    .create { align-self: center; height: 48px; padding: 0 16px; font-size: 17px; }
    .below { font-size: 14px; margin-top: 28px; color: var(--ink); }
    .help-link { display: inline-block; font-size: 14px; font-weight: 500; }
    .langs { display: block; margin-top: 20px; }

    @media (max-width: 900px) {
      .landing { align-items: flex-start; padding-top: 32px; }
      .landing-inner { flex-direction: column; text-align: center; gap: 24px; }
      .brand { padding: 0; }
      .wordmark { font-size: 52px; margin: 0; }
      .tagline { font-size: 20px; line-height: 26px; }
      .auth { width: 100%; max-width: 396px; }
    }
  `]
})
export class LoginComponent {
  email = ''; password = ''; error = ''; loading = false;
  constructor(private auth: AuthService, private router: Router, route: ActivatedRoute) {
    // Retour de « mot de passe réinitialisé » : e-mail pré-rempli.
    this.email = route.snapshot.queryParamMap.get('email') ?? '';
  }

  /** Pré-remplit un compte artisan de démonstration (base de démo). */
  fillDemo() {
    this.email = 'artisan1@demo.yedpro.tn';
    this.password = 'Test#2026';
  }

  submit() {
    if (!this.email || !this.password) { this.error = t('Saisissez votre e-mail et votre mot de passe.'); return; }
    this.error = ''; this.loading = true;
    this.auth.login(this.email, this.password).subscribe({
      next: () => this.router.navigate(['/feed']),
      error: (e) => {
        this.error = apiError(e, t('E-mail ou mot de passe incorrect.'));
        this.loading = false;
      }
    });
  }
}
