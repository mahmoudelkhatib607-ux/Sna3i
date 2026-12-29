import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { BACKGROUND, isHandled, outageMessage, serverMessage } from '../http/api-error';
import { ToastService } from '../../shared/toast.service';
import { AuthService } from '../services/auth.service';
import { t } from '../i18n/i18n';

/**
 * Affiche un message clair pour toute erreur HTTP qu'aucun écran n'a prise en charge.
 * L'erreur continue son chemin : les composants remettent leur bouton ou leur chargement en état.
 */
export const errorInterceptor: HttpInterceptorFn = (req, next) => {
  const toast = inject(ToastService);
  const auth = inject(AuthService);
  const wasLoggedIn = auth.isLoggedIn();

  return next(req).pipe(
    catchError((err: HttpErrorResponse) => {
      // Après les gestionnaires des composants : ils ont pu marquer l'erreur comme traitée (apiError).
      setTimeout(() => {
        if (err.status === 401) {
          // Session fermée par authInterceptor (jeton expiré) : dire pourquoi on revient à la connexion.
          if (wasLoggedIn && !auth.isLoggedIn()) toast.showOnce(t('Votre session a expiré. Reconnectez-vous.'));
          return;
        }
        if (req.context.get(BACKGROUND) || isHandled(err)) return;
        const outage = outageMessage(err);
        if (outage) { toast.showOnce(outage); return; }
        // Lecture refusée ou introuvable : la page affiche déjà son état vide.
        if (req.method === 'GET') return;
        toast.showOnce(serverMessage(err) ?? (err.status === 403
          ? t('Vous n’avez pas le droit de faire cette action.')
          : t('Action impossible. Réessayez.')));
      });
      return throwError(() => err);
    })
  );
};
