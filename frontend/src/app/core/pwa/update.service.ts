import { Injectable, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';
import { CallService } from '../services/call.service';
import { MediaOutboxService } from '../services/media-outbox.service';

const MAIN = /main-[A-Z0-9]{8}\.js/;

/**
 * Une application installée reste ouverte des jours : au retour dessus, on regarde si une nouvelle version est en ligne,
 * et on la charge au changement de page suivant (jamais pendant un appel ou un envoi).
 */
@Injectable({ providedIn: 'root' })
export class UpdateService {
  private router = inject(Router);
  private calls = inject(CallService);
  private outbox = inject(MediaOutboxService);
  private ready = false;
  private checkedAt = Date.now();

  start() {
    const current = document.documentElement.innerHTML.match(MAIN)?.[0];
    if (!current) return; // serveur de développement
    document.addEventListener('visibilitychange', async () => {
      if (document.hidden || this.ready || Date.now() - this.checkedAt < 60_000) return;
      this.checkedAt = Date.now();
      try {
        const page = await (await fetch('/', { cache: 'no-store' })).text();
        const online = page.match(MAIN)?.[0];
        this.ready = !!online && online !== current;
      } catch { /* hors connexion : au prochain retour */ }
    });
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => {
      if (this.ready && !this.calls.active() && !this.outbox.items().length) location.reload();
    });
  }
}
