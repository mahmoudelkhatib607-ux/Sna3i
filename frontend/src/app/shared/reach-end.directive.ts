import { Directive, ElementRef, EventEmitter, NgZone, OnDestroy, OnInit, Output, inject } from '@angular/core';

/**
 * Prévient quand l'élément approche de l'écran (bas de liste) : `<div (appReachEnd)="more()"></div>`.
 * À placer dans un `@if (hasMore && !loading)` : l'élément est recréé après chaque page, donc une page
 * trop courte pour remplir l'écran déclenche aussitôt la suivante.
 */
@Directive({ selector: '[appReachEnd]', standalone: true })
export class ReachEndDirective implements OnInit, OnDestroy {
  @Output() appReachEnd = new EventEmitter<void>();
  private el = inject<ElementRef<HTMLElement>>(ElementRef);
  private zone = inject(NgZone);
  private observer?: IntersectionObserver;

  ngOnInit() {
    this.observer = new IntersectionObserver(entries => {
      if (entries.some(e => e.isIntersecting)) this.zone.run(() => this.appReachEnd.emit());
    }, { rootMargin: '0px 0px 900px 0px' });
    this.observer.observe(this.el.nativeElement);
  }
  ngOnDestroy() { this.observer?.disconnect(); }
}
