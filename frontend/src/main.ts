import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';
import { loadDictionary } from './app/core/i18n/i18n';
import { loadCatalog } from './app/core/services/catalog';
import { registerServiceWorker } from './app/core/pwa/sw-register';

// Dictionnaire de la langue choisie (et sens de lecture de la page) avant le premier affichage.
loadDictionary()
  .catch(err => console.error('Traductions indisponibles', err))
  .then(() => { void loadCatalog(); return bootstrapApplication(AppComponent, appConfig); })
  .catch(err => console.error(err));

registerServiceWorker();
