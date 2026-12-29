import { Injectable, effect, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { background } from '../http/api-error';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { LANG, Lang, switchLanguage } from './i18n';

const SYNC_KEY = 'yedpro_lang_synced';

/**
 * Langue de l'utilisateur côté serveur : elle sert aux textes produits par l'API quand l'appli
 * n'est pas ouverte (notifications push, e-mails). On envoie la langue de l'appareil utilisé
 * en dernier, une fois par compte et par langue.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);

  constructor() {
    effect(() => {
      const id = this.auth.current()?.userId;
      if (id && localStorage.getItem(SYNC_KEY) !== `${id}:${LANG}`) void this.save(LANG, id);
    });
  }

  /** Change la langue de l'interface (et du compte connecté), puis recharge la page. */
  async change(lang: Lang) {
    if (lang === LANG) return;
    const id = this.auth.userId;
    if (id) await this.save(lang, id);
    switchLanguage(lang);
  }

  private async save(lang: Lang, userId: string) {
    try {
      await firstValueFrom(this.http.put(`${environment.apiUrl}/users/me/language`, { language: lang }, { context: background() }));
      localStorage.setItem(SYNC_KEY, `${userId}:${lang}`);
    } catch { /* hors ligne : nouvel essai au prochain chargement */ }
  }
}
