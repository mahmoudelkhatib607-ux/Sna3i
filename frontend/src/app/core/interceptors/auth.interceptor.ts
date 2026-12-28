import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../services/auth.service';

/**
 * Ajoute le jeton JWT à chaque requête sortante vers l'API et, sur une réponse
 * 401 (jeton expiré ou invalide), déconnecte l'utilisateur et le redirige vers /login.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService);
  const router = inject(Router);
  const token = auth.token;

  if (token) {
    req = req.clone({ setHeaders: { Authorization: `Bearer ${token}` } });
  }

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      // On ne déconnecte que si l'utilisateur se croyait connecté : un 401 sur
      // /auth/login (mauvais identifiants) ne doit pas déclencher de redirection.
      if (err.status === 401 && auth.isLoggedIn() && !req.url.includes('/auth/')) {
        auth.logout();
        router.navigate(['/login']);
      }
      return throwError(() => err);
    })
  );
};
