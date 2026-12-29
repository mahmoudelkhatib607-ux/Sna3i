import { Injectable, NgZone, inject } from '@angular/core';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';
import { FeedReuseStrategy } from './feed-reuse.strategy';

const GESTURES = ['touchstart', 'wheel', 'keydown'];

/** Nouvelle page : affichée depuis le haut. Retour en arrière : on retrouve la page où on l'avait laissée. */
@Injectable({ providedIn: 'root' })
export class ScrollKeeper {
  private zone = inject(NgZone);
  private feed = inject(FeedReuseStrategy);
  private saved = new Map<string, number>();
  private stop?: () => void;

  constructor(router: Router) {
    history.scrollRestoration = 'manual';
    const path = (u: string) => u.split(/[?#]/)[0];
    let from = '';
    let back = false;
    router.events.subscribe(e => {
      if (e instanceof NavigationStart) {
        back = e.navigationTrigger === 'popstate';
        this.saved.set(from, window.scrollY);
      } else if (e instanceof NavigationEnd) {
        const samePage = path(from) === path(e.urlAfterRedirects); // filtre ajouté à l'adresse : on ne bouge pas
        from = e.urlAfterRedirects;
        const feed = this.feed.takeScroll();
        if (!samePage) this.goTo(feed ?? (back ? this.saved.get(from) ?? 0 : 0));
      }
    });
  }

  /** La page se remplit petit à petit : on attend qu'elle soit assez haute (1,5 s au plus, ou jusqu'au premier geste). */
  private goTo(y: number) {
    this.stop?.();
    window.scrollTo(0, y);
    if (!y) return;
    this.zone.runOutsideAngular(() => {
      const until = Date.now() + 1500;
      const stop = () => {
        clearInterval(timer);
        GESTURES.forEach(n => window.removeEventListener(n, stop));
        this.stop = undefined;
      };
      const timer = setInterval(() => {
        window.scrollTo(0, y);
        if (Math.abs(window.scrollY - y) < 2 || Date.now() > until) stop();
      }, 50);
      GESTURES.forEach(n => window.addEventListener(n, stop, { passive: true }));
      this.stop = stop;
    });
  }
}
