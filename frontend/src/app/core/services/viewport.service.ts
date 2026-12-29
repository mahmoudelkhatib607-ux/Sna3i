import { Injectable, NgZone, inject, signal } from '@angular/core';

/** Même seuil que les règles CSS « téléphone » (styles.css). */
const PHONE = '(max-width: 768px)';

/** Taille de l'écran : interface « téléphone » ou « ordinateur », et zone visible quand le clavier est ouvert. */
@Injectable({ providedIn: 'root' })
export class ViewportService {
  private zone = inject(NgZone);
  private query = window.matchMedia(PHONE);
  readonly mobile = signal(this.query.matches);

  constructor() {
    this.query.addEventListener('change', e => this.zone.run(() => this.mobile.set(e.matches)));
    // iPhone : le clavier recouvre la page sans la réduire. --vvh / --vvt donnent la partie réellement visible.
    const vv = window.visualViewport;
    if (!vv) return;
    const update = () => {
      if (vv.scale > 1.01) return; // page agrandie à deux doigts : ce n'est pas le clavier
      const s = document.documentElement.style;
      s.setProperty('--vvh', `${vv.height}px`);
      s.setProperty('--vvt', `${vv.offsetTop}px`);
    };
    this.zone.runOutsideAngular(() => {
      vv.addEventListener('resize', update);
      vv.addEventListener('scroll', update);
    });
    update();
  }
}
