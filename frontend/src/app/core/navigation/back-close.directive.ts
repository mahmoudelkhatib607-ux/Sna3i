import { Directive, ElementRef, EventEmitter, NgZone, OnDestroy, OnInit, Output, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ViewportService } from '../services/viewport.service';

let seq = 0;
/** Une fenêtre qui se ferme retire son étape de l'historique (différé par le navigateur) : la suivante attend son tour. */
let leaving = 0;
const waiting: (() => void)[] = [];

/**
 * Sur téléphone, le bouton « retour » ferme la fenêtre ouverte (commentaires, menu, story…) au lieu de quitter la page.
 * À poser sur l'élément qui n'existe que lorsque la fenêtre est ouverte.
 */
@Directive({ selector: '[appBackClose]', standalone: true })
export class BackCloseDirective implements OnInit, OnDestroy {
  @Output('appBackClose') closed = new EventEmitter<void>();
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);
  private router = inject(Router);
  private phone = inject(ViewportService).mobile();
  private id = `overlay-${Date.now()}-${++seq}`;

  private onPop = () => {
    // Page gardée en mémoire mais plus affichée, ou retour vers cette fenêtre : rien à fermer.
    if (this.onTop || !this.host.nativeElement.isConnected) return;
    this.zone.run(() => this.closed.emit());
  };
  private get onTop() { return history.state?.overlay === this.id; }

  private pushed = false;
  private gone = false;

  ngOnInit() {
    if (!this.phone) return;
    if (leaving) waiting.push(() => this.push());
    else this.push();
  }

  private push() {
    if (this.gone) return;
    this.pushed = true;
    history.pushState({ ...history.state, overlay: this.id }, '');
    window.addEventListener('popstate', this.onPop);
  }

  ngOnDestroy() {
    this.gone = true;
    if (!this.pushed) return;
    window.removeEventListener('popstate', this.onPop);
    // Fermée par un bouton de la page : on retire l'étape ajoutée. Après (ou pendant) un changement de page, on n'y touche pas.
    if (!this.onTop || this.router.getCurrentNavigation()) return;
    leaving++;
    window.addEventListener('popstate', () => { if (!--leaving) waiting.splice(0).forEach(push => push()); }, { once: true });
    history.back();
  }
}
