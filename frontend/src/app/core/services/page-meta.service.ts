import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';
import { Meta, Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';
import { t } from '../i18n/i18n';

export interface PageInfo { title: string; description?: string | null; image?: string | null; }

/**
 * Titre de l'onglet, description et aperçu de la page courante. Les robots qui n'exécutent pas JavaScript lisent les
 * mêmes balises, écrites par le serveur pour les pages publiques (YedPro.Api/Site).
 */
@Injectable({ providedIn: 'root' })
export class PageMeta {
  private title = inject(Title);
  private meta = inject(Meta);
  private doc = inject(DOCUMENT);
  /** Titre court de la page (barre du haut du téléphone). */
  readonly current = signal('');
  /** Page avec une grande couverture : la barre du téléphone est posée dessus. */
  readonly cover = signal(false);

  set(page: PageInfo) {
    this.current.set(page.title);
    const title = page.title ? `${page.title} | YedPro` : 'YedPro';
    const description = (page.description || t('YedPro : trouvez un artisan près de chez vous en Tunisie.')).replace(/\s+/g, ' ').trim().slice(0, 160);
    const url = location.origin + location.pathname;
    this.title.setTitle(title);
    this.meta.updateTag({ name: 'description', content: description });
    this.meta.updateTag({ property: 'og:title', content: title });
    this.meta.updateTag({ property: 'og:description', content: description });
    this.meta.updateTag({ property: 'og:url', content: url });
    this.meta.updateTag({ property: 'og:image', content: page.image || `${location.origin}/icons/share.png` });
    // Présent seulement sur les pages écrites par le serveur ; il suit la navigation.
    this.meta.removeTag('name="robots"');
    this.doc.querySelector('link[rel="canonical"]')?.setAttribute('href', url);
  }
}

/** Titre des routes (propriété `title`, traduite), suivi de « | YedPro ». Les fiches (artisan, publication) le précisent ensuite. */
@Injectable({ providedIn: 'root' })
export class YedProTitleStrategy extends TitleStrategy {
  private page = inject(PageMeta);
  override updateTitle(state: RouterStateSnapshot) {
    this.page.cover.set(false); this.page.set({ title: this.buildTitle(state) ?? '' }); }
}
