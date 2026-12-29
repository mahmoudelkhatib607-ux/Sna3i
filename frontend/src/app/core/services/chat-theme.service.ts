import { Injectable, signal } from '@angular/core';

const KEY = 'yedpro_chat_theme';

/** Messagerie sombre ou claire sur téléphone (sombre par défaut) ; choix gardé sur l'appareil. */
@Injectable({ providedIn: 'root' })
export class ChatThemeService {
  readonly dark = signal(localStorage.getItem(KEY) !== 'light');

  toggle() {
    this.dark.update(d => !d);
    localStorage.setItem(KEY, this.dark() ? 'dark' : 'light');
  }
}
