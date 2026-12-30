import { ChangeDetectionStrategy, Component, Input, inject } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

/**
 * Icônes illustrées multicolores (viewBox 36×36), dessinées pour YedPro.
 * « {id} » est remplacé par un identifiant unique par instance (dégradés SVG).
 */
/** Fond des vignettes métiers : carré arrondi en dégradé (style raccourcis Facebook). */
const tile = (c1: string, c2: string) => `
    <defs><linearGradient id="{id}t" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>
    <rect width="36" height="36" rx="9" fill="url(#{id}t)"/>`;

const COLOR_ICONS: Record<string, string> = {
  artisans: `
    <defs>
      <linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5AB0FF"/><stop offset="1" stop-color="#0866FF"/></linearGradient>
      <linearGradient id="{id}b" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#BDE6FF"/><stop offset="1" stop-color="#6CC4FF"/></linearGradient>
    </defs>
    <circle cx="24.5" cy="11" r="5.5" fill="url(#{id}b)"/>
    <path d="M15.5 30.5c.4-6.2 4.1-10 9-10s8.6 3.8 9 10c0 .8-.6 1.5-1.4 1.5H16.9c-.8 0-1.4-.7-1.4-1.5z" fill="url(#{id}b)"/>
    <circle cx="13" cy="12.5" r="6.5" fill="url(#{id}a)"/>
    <path d="M2 31.5c.5-7.3 4.8-11.5 11-11.5s10.5 4.2 11 11.5c.1.9-.7 1.5-1.5 1.5h-19C2.7 33 1.9 32.4 2 31.5z" fill="url(#{id}a)"/>`,

  messages: `
    <defs><linearGradient id="{id}a" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#0A7CFF"/><stop offset=".55" stop-color="#5B5BFF"/><stop offset="1" stop-color="#B44CFF"/></linearGradient></defs>
    <path d="M18 3C9.7 3 3 9 3 16.6c0 4.2 2 7.9 5.3 10.4V33l5.6-3.1c1.3.4 2.7.6 4.1.6 8.3 0 15-6 15-13.9S26.3 3 18 3z" fill="url(#{id}a)"/>
    <circle cx="11.5" cy="16.8" r="2.1" fill="#fff"/><circle cx="18" cy="16.8" r="2.1" fill="#fff"/><circle cx="24.5" cy="16.8" r="2.1" fill="#fff"/>`,

  notifications: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF6B81"/><stop offset="1" stop-color="#E41E3F"/></linearGradient></defs>
    <path d="M18 4c-5.5 0-9.5 4.3-9.5 9.8v6.4l-2.9 4.3c-.7 1 0 2.5 1.3 2.5h22.2c1.3 0 2-1.5 1.3-2.5l-2.9-4.3v-6.4C27.5 8.3 23.5 4 18 4z" fill="url(#{id}a)"/>
    <path d="M13.8 29h8.4a4.2 4.2 0 0 1-8.4 0z" fill="#FFB547"/>`,

  pro: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC24D"/><stop offset="1" stop-color="#F28C00"/></linearGradient></defs>
    <path d="M12.5 10V7.5A3.5 3.5 0 0 1 16 4h4a3.5 3.5 0 0 1 3.5 3.5V10H21V7.5c0-.6-.4-1-1-1h-4c-.6 0-1 .4-1 1V10z" fill="#A65E00"/>
    <rect x="3" y="9" width="30" height="22" rx="4.5" fill="url(#{id}a)"/>
    <path d="M3 17.5h30V20H3z" fill="#C96A00" opacity=".45"/>
    <rect x="15" y="15.5" width="6" height="7" rx="1.6" fill="#fff"/>`,

  admin: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#4CD964"/><stop offset="1" stop-color="#159447"/></linearGradient></defs>
    <path d="M18 3 5 8.5v8.2c0 7.7 5.5 14.6 13 16.3 7.5-1.7 13-8.6 13-16.3V8.5z" fill="url(#{id}a)"/>
    <path d="m12 18 4 4 8-8" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/>`,

  login: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5BD47A"/><stop offset="1" stop-color="#22A04A"/></linearGradient></defs>
    <circle cx="18" cy="11.5" r="7" fill="url(#{id}a)"/>
    <path d="M4.5 31.5C5.1 24.3 10.6 20.5 18 20.5s12.9 3.8 13.5 11c.1.8-.6 1.5-1.4 1.5H5.9c-.8 0-1.5-.7-1.4-1.5z" fill="url(#{id}a)"/>`,

  register: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#C08CFF"/><stop offset="1" stop-color="#7B3FF2"/></linearGradient></defs>
    <circle cx="14.5" cy="12" r="6.5" fill="url(#{id}a)"/>
    <path d="M2.5 31.5c.5-6.8 5.4-10.5 12-10.5s11.5 3.7 12 10.5c.1.8-.6 1.5-1.4 1.5H3.9c-.8 0-1.5-.7-1.4-1.5z" fill="url(#{id}a)"/>
    <circle cx="27.5" cy="10.5" r="6.5" fill="#1FB25A" stroke="#fff" stroke-width="1.5"/>
    <path d="M27.5 7.3v6.4M24.3 10.5h6.4" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>`,

  trades: `
    <rect x="3.5" y="3.5" width="13" height="13" rx="3.5" fill="#1877F2"/>
    <rect x="19.5" y="3.5" width="13" height="13" rx="3.5" fill="#F5A623"/>
    <rect x="3.5" y="19.5" width="13" height="13" rx="3.5" fill="#45BD62"/>
    <rect x="19.5" y="19.5" width="13" height="13" rx="3.5" fill="#E4405F"/>`,

  search: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#5AB0FF"/><stop offset="1" stop-color="#0866FF"/></linearGradient></defs>
    <circle cx="15" cy="15" r="10" fill="none" stroke="url(#{id}a)" stroke-width="4.5"/>
    <path d="m22.5 22.5 8 8" stroke="#0A5BD8" stroke-width="5" stroke-linecap="round"/>`,

  gallery: `
    <rect x="3" y="5" width="30" height="26" rx="6" fill="#45BD62"/>
    <circle cx="12" cy="13.5" r="3.2" fill="#fff"/>
    <path d="M6.5 27.5 14 19l4.5 5 4-4.5 7 8z" fill="#fff"/>`,

  textbg: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#F5A623"/><stop offset=".55" stop-color="#E4405F"/><stop offset="1" stop-color="#9360F7"/></linearGradient></defs>
    <rect x="3" y="3" width="30" height="30" rx="8" fill="url(#{id}a)"/>
    <text x="18" y="23.5" text-anchor="middle" font-size="14" font-weight="700" font-family="Arial, sans-serif" fill="#fff">Aa</text>`,

  quote: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FFC24D"/><stop offset="1" stop-color="#F28C00"/></linearGradient></defs>
    <path d="M8 3h14l8 8v19a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V6a3 3 0 0 1 3-3z" fill="url(#{id}a)"/>
    <path d="M22 3v6a2 2 0 0 0 2 2h6z" fill="#FFE2A8"/>
    <path d="M10 18h14M10 23h14M10 28h9" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,

  // Demandes de travaux : presse-papiers avec liste cochée
  jobs: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#36D1C4"/><stop offset="1" stop-color="#0B9488"/></linearGradient></defs>
    <rect x="5" y="5" width="26" height="28" rx="4.5" fill="url(#{id}a)"/>
    <rect x="12" y="2.5" width="12" height="6" rx="2.2" fill="#0A6E66"/>
    <path d="m10.2 16 2 2 3.6-3.8M10.2 24.5l2 2 3.6-3.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/>
    <path d="M19 16.5h7M19 25h7" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>`,

  // Marketplace : boutique avec son store
  market: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF9A6B"/><stop offset="1" stop-color="#F0532D"/></linearGradient></defs>
    <path d="M6 15h24v15.5c0 1.4-1.1 2.5-2.5 2.5h-19A2.5 2.5 0 0 1 6 30.5z" fill="#FFD9C2"/>
    <rect x="9.5" y="20" width="7.5" height="13" rx="1.4" fill="#C2410C"/><rect x="20" y="20" width="7" height="6.5" rx="1.4" fill="#fff"/>
    <path d="M7.4 4.2C7.7 3.5 8.4 3 9.200 3h17.600c.8 0 1.500.5 1.800 1.200L33 13c0 2.700-2 4.800-4.600 4.800-2.100 0-3.900-1.200-4.600-3-.8 1.800-2.900 3-5.800 3s-5-1.200-5.800-3c-.7 1.800-2.500 3-4.600 3C5 17.800 3 15.700 3 13z" fill="url(#{id}a)"/>
    <path d="M14 3h8l1.800 10H12.200z" fill="#fff" opacity=".85"/>`,

  // Agenda : calendrier
  agenda: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF7A7A"/><stop offset="1" stop-color="#E0245E"/></linearGradient></defs>
    <rect x="3.5" y="6" width="29" height="27" rx="5" fill="#fff" stroke="#E4E6EB" stroke-width="1"/>
    <path d="M3.5 11a5 5 0 0 1 5-5h19a5 5 0 0 1 5 5v3h-29z" fill="url(#{id}a)"/>
    <rect x="9.5" y="3" width="3" height="6.5" rx="1.5" fill="#B3123F"/><rect x="23.5" y="3" width="3" height="6.5" rx="1.5" fill="#B3123F"/>
    <text x="18" y="29" text-anchor="middle" font-size="12" font-weight="700" font-family="Arial, sans-serif" fill="#1C1E21">29</text>`,

  // Tableau de bord : histogramme
  dashboard: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#9B7BFF"/><stop offset="1" stop-color="#5B34E0"/></linearGradient></defs>
    <rect x="3" y="3" width="30" height="30" rx="8" fill="url(#{id}a)"/>
    <rect x="9" y="17" width="4" height="10" rx="1.6" fill="#fff" opacity=".75"/>
    <rect x="16" y="10" width="4" height="17" rx="1.6" fill="#fff"/>
    <rect x="23" y="14" width="4" height="13" rx="1.6" fill="#fff" opacity=".9"/>`,

  // Vérification : carte d'identité + coche
  verify: `
    <defs><linearGradient id="{id}a" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5AB0FF"/><stop offset="1" stop-color="#0866FF"/></linearGradient></defs>
    <rect x="2.5" y="7" width="28" height="21" rx="4" fill="url(#{id}a)"/>
    <circle cx="10.5" cy="15.5" r="3.2" fill="#fff"/>
    <path d="M5.8 23.5c.5-2.6 2.4-4 4.7-4s4.2 1.4 4.7 4z" fill="#fff"/>
    <path d="M18 14h8M18 18.5h6" stroke="#fff" stroke-width="2.2" stroke-linecap="round"/>
    <circle cx="27" cy="26" r="6.5" fill="#1FB25A" stroke="#fff" stroke-width="1.6"/>
    <path d="m24.2 26.1 2 2 3.6-3.8" fill="none" stroke="#fff" stroke-width="2.1" stroke-linecap="round" stroke-linejoin="round"/>`,

  // ---------- Vignettes métiers (raccourcis de la colonne de gauche) ----------
  // Carreleur : carreaux 2×2
  'trade-carreleur': tile('#34D6BF', '#0E9F8B') + `
    <rect x="8" y="8" width="9.2" height="9.2" rx="1.8" fill="#fff"/>
    <rect x="18.8" y="8" width="9.2" height="9.2" rx="1.8" fill="#fff" opacity=".72"/>
    <rect x="8" y="18.8" width="9.2" height="9.2" rx="1.8" fill="#fff" opacity=".72"/>
    <rect x="18.8" y="18.8" width="9.2" height="9.2" rx="1.8" fill="#fff"/>`,

  // Électricien : éclair
  'trade-electricien': tile('#FFCF3F', '#F39C0B') + `
    <path d="M20.6 6.5 10.4 20.3h7.1l-2.3 9.2 10.4-14.1h-7.2z" fill="#fff" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/>`,

  // Ferronnier : enclume + étincelles
  'trade-ferronnier': tile('#8193AD', '#3E4B61') + `
    <path d="M5.5 12.5h24.5v3.2c-2.4.3-4.3 1.7-5.1 3.8h-3.3v3h2.9c1.2 0 2.1.9 2.1 2.1v2.4H12.3v-2.4c0-1.2.9-2.1 2.1-2.1h2.9v-3h-2.2c-1.7 0-3.1-1.2-3.5-2.9-2.6-.5-4.7-2.1-6.1-4.1z" fill="#fff"/>
    <circle cx="25" cy="7.6" r="1.3" fill="#FFD166"/><circle cx="28.8" cy="9.2" r="1" fill="#FFD166"/><circle cx="21.6" cy="6.6" r=".9" fill="#FFD166"/>`,

  // Maçon : mur de briques
  'trade-macon': tile('#FF8360', '#D9480F') + `
    <rect x="7" y="8.5" width="10.3" height="5.6" rx="1.2" fill="#fff"/>
    <rect x="18.7" y="8.5" width="10.3" height="5.6" rx="1.2" fill="#fff" opacity=".8"/>
    <rect x="7" y="15.5" width="4.6" height="5.6" rx="1.2" fill="#fff" opacity=".8"/>
    <rect x="13" y="15.5" width="10" height="5.6" rx="1.2" fill="#fff"/>
    <rect x="24.4" y="15.5" width="4.6" height="5.6" rx="1.2" fill="#fff" opacity=".8"/>
    <rect x="7" y="22.5" width="10.3" height="5.6" rx="1.2" fill="#fff" opacity=".8"/>
    <rect x="18.7" y="22.5" width="10.3" height="5.6" rx="1.2" fill="#fff"/>`,

  // Menuisier : scie égoïne
  'trade-menuisier': tile('#D0925F', '#8A5530') + `
    <g transform="rotate(-38 18 18)">
      <path d="M4.5 15.2h17.8v8.3l-1.4-1.5-1.4 1.5-1.4-1.5-1.4 1.5-1.4-1.5-1.4 1.5-1.4-1.5-1.4 1.5-1.4-1.5-1.4 1.5-1.4-1.5-1.4 1.5-1.2-1.3c-.5-.5-.7-1.1-.7-1.8z" fill="#fff"/>
      <path fill-rule="evenodd" d="M22.3 12.3h6.2a3.5 3.5 0 0 1 3.5 3.5v4.9a3.5 3.5 0 0 1-3.5 3.5h-6.2zm2.6 3v6h3a1 1 0 0 0 1-1v-4a1 1 0 0 0-1-1z" fill="#FFE3C4"/>
    </g>`,

  // Peintre : rouleau
  'trade-peintre': tile('#F27AC0', '#B62FCB') + `
    <rect x="7" y="7.5" width="19" height="8" rx="2.6" fill="#fff"/>
    <rect x="9" y="9.6" width="15" height="3.8" rx="1.4" fill="#FFD166"/>
    <path d="M26 11.5h2.3c.7 0 1.2.5 1.2 1.2v4.6c0 .7-.5 1.2-1.2 1.2H19.2c-.7 0-1.2.5-1.2 1.2v1.8" fill="none" stroke="#fff" stroke-width="2.2" stroke-linejoin="round"/>
    <rect x="15.6" y="21" width="4.8" height="9" rx="2" fill="#fff"/>`,

  // Plombier : robinet + goutte
  'trade-plombier': tile('#55C3F7', '#1877F2') + `
    <rect x="12.2" y="6.6" width="7.6" height="2.6" rx="1.3" fill="#fff"/>
    <rect x="14.8" y="8.6" width="2.4" height="3.4" fill="#fff"/>
    <path d="M6 11.6h13.4c2.5 0 4.6 2.1 4.6 4.6v3.6h-5v-2.8c0-.4-.3-.8-.8-.8H6z" fill="#fff"/>
    <path d="M21.5 22.4s-3.3 3.7-3.3 5.8a3.3 3.3 0 0 0 6.6 0c0-2.1-3.3-5.8-3.3-5.8z" fill="#BFE6FF"/>`,

  // Staffeur / plâtrier : taloche + enduit
  'trade-staffeur': tile('#A992FB', '#6A2FD8') + `
    <rect x="13" y="8" width="10" height="4.4" rx="2.2" fill="#fff"/>
    <rect x="14.6" y="11.6" width="2.2" height="5" fill="#fff"/><rect x="19.2" y="11.6" width="2.2" height="5" fill="#fff"/>
    <rect x="6.5" y="16.2" width="23" height="5" rx="1.6" fill="#fff"/>
    <path d="M6.5 25.6c2.5-1.6 5 1.6 7.7 0s5 1.6 7.7 0 5 1.6 7.6 0v2.6c-2.5 1.6-5-1.6-7.6 0s-5.2-1.6-7.7 0-5.2-1.6-7.7 0z" fill="#fff" opacity=".7"/>`,
};

/**
 * Nom de la vignette d'un métier (« Électricien » → « trade-electricien »),
 * ou null si le métier n'a pas encore de vignette dédiée.
 */
export function tradeIcon(tradeName: string): string | null {
  const key = 'trade-' + (tradeName || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase().split(/[\s/]/)[0];
  return key in COLOR_ICONS ? key : null;
}

let seq = 0;

/** Icône illustrée en couleurs (colonne de gauche, menus, composer). */
@Component({
  selector: 'app-color-icon',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="ci" [style.width.px]="size" [style.height.px]="size" [innerHTML]="html"></span>`,
  styles: [`:host { display: inline-flex; flex-shrink: 0; line-height: 0; } .ci { display: inline-flex; }`]
})
export class ColorIconComponent {
  private sanitizer = inject(DomSanitizer);
  private uid = 'ci' + (++seq);
  html: SafeHtml = '';
  @Input() size = 36;

  @Input({ required: true }) set name(n: string) {
    const body = (COLOR_ICONS[n] ?? '').replaceAll('{id}', this.uid);
    // Contenu statique défini ci-dessus (aucune donnée utilisateur) : sûr.
    this.html = this.sanitizer.bypassSecurityTrustHtml(
      `<svg viewBox="0 0 36 36" width="100%" height="100%" aria-hidden="true" focusable="false">${body}</svg>`);
  }
}
