import { ApplicationConfig, LOCALE_ID, provideZoneChangeDetection } from '@angular/core';
import { DATE_PIPE_DEFAULT_OPTIONS, registerLocaleData } from '@angular/common';
import localeFr from '@angular/common/locales/fr';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';

// Dates et nombres au format français (ex. « 22 oct. », « lundi »).
registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(withInterceptors([authInterceptor])),
    { provide: LOCALE_ID, useValue: 'fr' },
    // Toutes les heures affichées en heure de Tunisie (UTC+1, sans heure d'été),
    // quel que soit le fuseau de l'appareil (ex. PC réglé sur l'heure de Paris).
    { provide: DATE_PIPE_DEFAULT_OPTIONS, useValue: { timezone: '+0100' } }
  ]
};
