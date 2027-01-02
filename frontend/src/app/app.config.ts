import { ApplicationConfig, LOCALE_ID, inject, provideZoneChangeDetection } from '@angular/core';
import { DATE_PIPE_DEFAULT_OPTIONS, registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import localeArTN from '@angular/common/locales/ar-TN';
import { RouteReuseStrategy, TitleStrategy, provideRouter, withNavigationErrorHandler } from '@angular/router';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';
import { YedProTitleStrategy } from './core/services/page-meta.service';
import { FeedReuseStrategy } from './core/navigation/feed-reuse.strategy';
import { ToastService } from './shared/toast.service';
import { LANG_INFO, t } from './core/i18n/i18n';

// Dates et nombres au format de la langue choisie : français (« 22 oct. ») ou arabe de Tunisie
// (mois « أكتوبر », « جانفي »…, chiffres latins).
registerLocaleData(localeFr);
registerLocaleData(localeArTN);

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    // Page chargée à la demande introuvable (réseau coupé) : sans message, le clic semblerait sans effet.
    provideRouter(routes, withNavigationErrorHandler(e => {
      console.error(e.error);
      inject(ToastService).showOnce(t('La page n’a pas pu s’ouvrir. Vérifiez votre connexion et réessayez.'));
    })),
    provideHttpClient(withXhr(), withInterceptors([errorInterceptor, authInterceptor])),
    { provide: TitleStrategy, useExisting: YedProTitleStrategy },
    { provide: RouteReuseStrategy, useExisting: FeedReuseStrategy },
    { provide: LOCALE_ID, useValue: LANG_INFO.locale },
    // Toutes les heures affichées en heure de Tunisie (UTC+1, sans heure d'été),
    // quel que soit le fuseau de l'appareil (ex. PC réglé sur l'heure de Paris).
    { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: { timezone: '+0100' } }
  ]
};
