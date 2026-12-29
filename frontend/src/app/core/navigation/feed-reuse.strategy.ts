import { ComponentRef, Injectable, inject } from '@angular/core';
import { ActivatedRouteSnapshot, DetachedRouteHandle, RouteReuseStrategy } from '@angular/router';
import { AuthService } from '../services/auth.service';

/** Au-delà, le fil est rechargé plutôt que réaffiché. */
const MAX_AGE = 5 * 60_000;

/**
 * Le fil d'actualité reste en mémoire quand on ouvre un profil ou une publication : au retour, on le retrouve
 * exactement où on l'avait laissé, sans rechargement. Les autres pages sont recréées comme d'habitude.
 */
@Injectable({ providedIn: 'root' })
export class FeedReuseStrategy implements RouteReuseStrategy {
  private auth = inject(AuthService);
  private kept: { handle: DetachedRouteHandle; at: number; user: string | null; scroll: number } | null = null;
  /** Position à retrouver, lue une fois par ScrollKeeper après le retour sur le fil. */
  private restore: number | null = null;

  shouldDetach(route: ActivatedRouteSnapshot) { return route.routeConfig?.path === 'feed'; }

  store(_route: ActivatedRouteSnapshot, handle: DetachedRouteHandle | null) {
    this.kept = handle ? { handle, at: Date.now(), user: this.auth.userId ?? null, scroll: window.scrollY } : null;
  }

  shouldAttach(route: ActivatedRouteSnapshot) {
    if (route.routeConfig?.path !== 'feed' || !this.kept) return false;
    if (Date.now() - this.kept.at < MAX_AGE && this.kept.user === (this.auth.userId ?? null)) {
      this.restore = this.kept.scroll;
      return true;
    }
    (this.kept.handle as { componentRef?: ComponentRef<unknown> }).componentRef?.destroy();
    this.kept = null;
    return false;
  }

  retrieve(route: ActivatedRouteSnapshot) { return route.routeConfig?.path === 'feed' ? this.kept?.handle ?? null : null; }

  shouldReuseRoute(future: ActivatedRouteSnapshot, current: ActivatedRouteSnapshot) {
    return future.routeConfig === current.routeConfig;
  }

  takeScroll(): number | null {
    const y = this.restore;
    this.restore = null;
    return y;
  }
}
