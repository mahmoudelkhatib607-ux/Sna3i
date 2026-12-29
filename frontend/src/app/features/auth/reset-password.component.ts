import { Component, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

/** Page ouverte depuis le lien reçu par e-mail : choix d'un nouveau mot de passe. */
@Component({
  selector: 'app-reset-password',
  standalone: true,
  imports: [FormsModule, RouterLink, IconComponent, I18N],
  template: `
  <div class="pw-page">
    <a routerLink="/login" class="pw-logo"><img src="icons/logo.png" alt="" class="brand-mark small" />YedPro</a>
    <form class="pw-card" (ngSubmit)="submit()">
      <h2>{{ (done ? 'Mot de passe modifié' : 'Choisissez un nouveau mot de passe') | t }}</h2>
      <div class="pw-body">
        @if (!token || !email) {
          <p>{{ 'Ce lien de réinitialisation est incomplet. Ouvrez à nouveau le lien reçu par e-mail ou refaites une demande.' | t }}</p>
        } @else if (!done) {
          <p [innerHTML]="'Compte : <strong>{email}</strong>' | thtml: { email }"></p>
          <!-- Mot de passe : toujours de gauche à droite, même affiché en clair (classe globale .ltr, active en arabe). -->
          <div class="pw-field">
            <input class="ltr" [type]="show ? 'text' : 'password'" name="pw" [(ngModel)]="password" [placeholder]="'Nouveau mot de passe' | t"
                   autocomplete="new-password" minlength="6" required autofocus />
            <button type="button" class="pw-eye" (click)="show = !show" [attr.aria-label]="(show ? 'Masquer' : 'Afficher') | t">
              {{ (show ? 'Masquer' : 'Afficher') | t }}
            </button>
          </div>
          <input class="ltr" [type]="show ? 'text' : 'password'" name="pw2" [(ngModel)]="confirm" [placeholder]="'Confirmez le mot de passe' | t" autocomplete="new-password" required />
          <p class="muted small">{{ '6 caractères minimum, avec au moins un chiffre, une minuscule et une majuscule.' | t }}</p>
          @for (e of errors; track e) { <div class="error">{{ e }}</div> }
        } @else {
          <p class="pw-ok"><span class="pw-ok-ic"><app-icon name="check" [size]="22" /></span> {{ 'Votre mot de passe a été modifié. Vous pouvez maintenant vous connecter.' | t }}</p>
        }
      </div>
      <div class="pw-foot">
        @if (!token || !email) {
          <a routerLink="/mot-de-passe-oublie" class="btn btn-primary">{{ 'Nouvelle demande' | t }}</a>
        } @else if (!done) {
          <button type="submit" class="btn btn-primary" [disabled]="loading">{{ (loading ? 'Enregistrement…' : 'Enregistrer') | t }}</button>
        } @else {
          <button type="button" class="btn btn-primary" (click)="goLogin()">{{ 'Se connecter' | t }}</button>
        }
      </div>
    </form>
  </div>
  `,
  styles: [`
    :host { display: block; }
    .pw-page { min-height: 100vh; background: var(--bg); display: flex; flex-direction: column; align-items: center; padding: 24px 16px; }
    .pw-logo { color: var(--blue); font-size: 44px; font-weight: 800; letter-spacing: -1.5px; margin: 16px 0 28px; }
    .pw-logo:hover { text-decoration: none; }
    .pw-card { width: 100%; max-width: 500px; background: #fff; border-radius: 8px; box-shadow: 0 2px 4px rgba(0,0,0,.1), 0 8px 16px rgba(0,0,0,.1); }
    .pw-card h2 { margin: 0; padding: 18px 16px; font-size: 20px; border-bottom: 1px solid var(--line-soft); }
    .pw-body { padding: 16px; font-size: 17px; display: flex; flex-direction: column; gap: 10px; }
    .pw-body p { margin: 0; }
    .pw-body input { height: 52px; font-size: 17px; width: 100%; }
    .pw-field { position: relative; }
    .pw-field input { padding-right: 90px; }
    .pw-eye { position: absolute; inset-inline-end: 8px; top: 50%; transform: translateY(-50%); border: none; background: none; color: var(--blue); font-weight: 600; cursor: pointer; }
    /* En arabe, le champ reste écrit de gauche à droite mais le bouton Afficher passe à gauche : la place libre suit. */
    :host-context([dir=rtl]) .pw-field input { padding-right: 12px; padding-left: 90px; }
    .pw-foot { display: flex; justify-content: flex-end; gap: 8px; padding: 14px 16px; border-top: 1px solid var(--line-soft); }
    .pw-ok { display: flex; gap: 10px; align-items: center; }
    .pw-ok-ic { width: 36px; height: 36px; border-radius: 50%; background: #E7F3E8; color: #31A24C; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
  `]
})
export class ResetPasswordComponent implements OnInit {
  private api = inject(ApiService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  email = '';
  token = '';
  password = '';
  confirm = '';
  show = false;
  loading = false;
  done = false;
  errors: string[] = [];

  ngOnInit() {
    const q = this.route.snapshot.queryParamMap;
    this.email = q.get('email') ?? '';
    this.token = q.get('token') ?? '';
  }

  submit() {
    this.errors = [];
    if (this.password.length < 6) { this.errors = [t('Le mot de passe doit contenir au moins 6 caractères.')]; return; }
    if (this.password !== this.confirm) { this.errors = [t('Les deux mots de passe ne correspondent pas.')]; return; }
    this.loading = true;
    this.api.resetPassword(this.email, this.token, this.password).subscribe({
      next: () => { this.loading = false; this.done = true; },
      error: e => {
        this.loading = false;
        const body = e?.error;
        // Messages de l'API (en français) traduits s'ils figurent dans le dictionnaire (i18n/*/api.ts).
        this.errors = Array.isArray(body) ? body.map((m: string) => t(m)) : typeof body === 'string' ? [t(body)] : [t('La réinitialisation a échoué. Réessayez.')];
      }
    });
  }

  goLogin() { this.router.navigate(['/login'], { queryParams: { email: this.email } }); }
}
