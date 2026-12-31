import { HttpContext, HttpContextToken, HttpErrorResponse } from '@angular/common/http';
import { t } from '../i18n/i18n';

/**
 * Erreurs HTTP : un seul endroit décide du texte montré à l'utilisateur.
 *
 * - Par défaut, l'intercepteur (error.interceptor.ts) affiche un message en bas de l'écran.
 * - Un écran qui montre l'erreur lui-même (sous un formulaire…) appelle `apiError(e, 'texte de repli')` :
 *   l'erreur est alors considérée comme traitée et l'intercepteur ne la répète pas.
 * - Une requête de fond (présence, compteurs…) passe `background()` : son échec reste silencieux.
 */
export const BACKGROUND = new HttpContextToken<boolean>(() => false);
export const background = () => new HttpContext().set(BACKGROUND, true);

const handled = new WeakSet<object>();
export const isHandled = (e: object) => handled.has(e);
/** L'écran s'occupe de cette erreur (sans forcément afficher de texte). */
export function markHandled(e: unknown) { if (typeof e === 'object' && e) handled.add(e); }

/** Texte d'une panne qui ne dépend pas de l'action (réseau, serveur…), ou null. */
export function outageMessage(e: HttpErrorResponse): string | null {
  if (e.status === 0) {
    return navigator.onLine
      ? t('Serveur injoignable. Réessayez dans un instant.')
      : t('Pas de connexion Internet. Vérifiez votre réseau et réessayez.');
  }
  if (e.status === 413) return t('Fichier trop volumineux.');
  if (e.status === 429) return t('Trop de tentatives. Patientez un instant puis réessayez.');
  if (e.status >= 500) return t('Le service rencontre un problème. Réessayez dans un instant.');
  return null;
}

/** Texte envoyé par l'API (en français, traduit s'il figure dans i18n/*\/api.ts), ou null. */
export function serverMessage(e: HttpErrorResponse): string | null {
  const body: unknown = e.error;
  if (typeof body === 'string' && body && !body.trimStart().startsWith('<')) {
    const until = /^Ce compte est suspendu jusqu'au ([\d/]+ [\d:]+)\./.exec(body)?.[1];
    return until ? t('Ce compte est suspendu jusqu’au {date}. Contactez le support YedPro.', { date: until }) : t(body);
  }
  if (Array.isArray(body) && body.length && body.every(m => typeof m === 'string')) return body.map(m => t(m)).join(' ');
  return null;
}

/** Message à afficher par l'écran ; `fallback` est déjà traduit. Marque l'erreur comme traitée. */
export function apiError(e: unknown, fallback: string): string {
  markHandled(e);
  if (!(e instanceof HttpErrorResponse)) return fallback;
  return outageMessage(e) ?? serverMessage(e) ?? fallback;
}
