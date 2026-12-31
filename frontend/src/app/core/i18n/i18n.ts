/**
 * Traduction de l'interface : français (langue source), arabe et derja tunisienne (écrites de droite à gauche).
 *
 * Principe : le texte français EST la clé. On écrit `{{ 'Rechercher' | t }}` ou `t('Rechercher')` ;
 * les dictionnaires `src/app/i18n/ar/*.ts` et `src/app/i18n/aeb/*.ts` associent ce texte à sa traduction.
 * Une clé absente d'un dictionnaire s'affiche en français : rien ne casse, la traduction manque juste.
 *
 * La langue est fixée au chargement de la page (changer de langue recharge la page) : les pipes
 * restent « purs » et les dates Angular suivent la bonne locale (LOCALE_ID) sans autre code.
 *
 * Variables : `t('Bonjour {name}', { name })`. Pluriels : `tn(n, '{n} avis', '{n} avis')` — en français
 * la 1re forme vaut pour 0 et 1 ; dans un dictionnaire, la forme plurielle peut être un objet
 * { zero, one, two, few, many, other } choisi selon les règles de pluriel de l'arabe.
 */

export type Lang = 'fr' | 'ar' | 'aeb';
export type PluralForms = { zero?: string; one?: string; two?: string; few?: string; many?: string; other: string };
export type Dict = Record<string, string | PluralForms>;

export interface LangInfo {
  code: Lang;
  /** Nom de la langue, écrit dans cette langue. */
  label: string;
  dir: 'ltr' | 'rtl';
  /** Attribut lang de la page. */
  htmlLang: string;
  /** Locale Angular (dates, nombres). */
  locale: string;
}

export const LANGS: readonly LangInfo[] = [
  { code: 'fr', label: 'Français', dir: 'ltr', htmlLang: 'fr', locale: 'fr' },
  { code: 'ar', label: 'العربية', dir: 'rtl', htmlLang: 'ar', locale: 'ar-TN' },
  { code: 'aeb', label: 'الدارجة التونسية', dir: 'rtl', htmlLang: 'ar-TN', locale: 'ar-TN' }
];

const STORAGE_KEY = 'yedpro_lang';

/** Langue choisie (stockée), sinon arabe si l'appareil est réglé en arabe, sinon français. */
function detect(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === 'fr' || saved === 'ar' || saved === 'aeb') return saved;
  } catch { /* stockage indisponible */ }
  return typeof navigator !== 'undefined' && /^ar\b/i.test(navigator.language) ? 'ar' : 'fr';
}

/** Langue de la page, fixée pour toute la durée de vie de la page. */
export const LANG: Lang = detect();
export const LANG_INFO: LangInfo = LANGS.find(l => l.code === LANG)!;
export const IS_RTL = LANG_INFO.dir === 'rtl';

let dict: Dict = {};
const pluralRules = new Intl.PluralRules(LANG === 'fr' ? 'fr' : 'ar');

/** Charge le dictionnaire de la langue courante (appelé une fois, avant le démarrage d'Angular). */
export async function loadDictionary(): Promise<void> {
  if (LANG === 'ar') dict = (await import('../../i18n/ar')).default;
  else if (LANG === 'aeb') dict = (await import('../../i18n/aeb')).default;
  const html = document.documentElement;
  html.lang = LANG_INFO.htmlLang;
  html.dir = LANG_INFO.dir;
}

/** Noms arabes donnés par l'administrateur (métiers, catégories) : ils passent avant le dictionnaire. */
export function addNames(names: [string, string][]): void {
  if (LANG !== 'fr') dict = { ...dict, ...Object.fromEntries(names) };
}

/** Enregistre la langue choisie et recharge la page dans cette langue. */
export function switchLanguage(lang: Lang): void {
  try { localStorage.setItem(STORAGE_KEY, lang); } catch { /* stockage indisponible */ }
  location.reload();
}

function fill(s: string, params?: Record<string, unknown>): string {
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? String(params[k] ?? '') : m));
}

/** Traduit un texte français (avec variables facultatives `{nom}`). */
export function t(fr: string | null | undefined, params?: Record<string, unknown>): string {
  if (fr == null) return '';
  const e = dict[fr];
  const s = e == null ? fr : typeof e === 'string' ? e : e.other;
  return fill(s, params);
}

/**
 * Pluriel : `tn(3, '{n} commentaire', '{n} commentaires')`.
 * Français : 1re forme pour 0 et 1, 2e forme sinon. Arabe / derja : l'entrée du dictionnaire
 * (clé = forme plurielle française) est une chaîne ou un objet de formes selon le nombre.
 */
export function tn(n: number, one: string, other: string, params?: Record<string, unknown>): string {
  const p = { n, ...params };
  if (LANG === 'fr') return fill(Math.abs(n) <= 1 ? one : other, p);
  const e = dict[other] ?? (Math.abs(n) === 1 ? dict[one] : undefined);
  if (e == null) return fill(Math.abs(n) <= 1 ? one : other, p);
  if (typeof e === 'string') return fill(e, p);
  const cat = pluralRules.select(n) as keyof PluralForms;
  return fill(e[cat] ?? e.other, p);
}

const ESC: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const escape = (v: unknown) => String(v ?? '').replace(/[&<>"']/g, c => ESC[c]);

/**
 * Comme t(), pour un texte contenant de la mise en forme (<strong>, <b>, <em>) : les variables sont
 * échappées, le résultat s'affiche avec [innerHTML]. Ex. : 'Note de <strong>{note}</strong> sur 5'.
 */
export function thtml(fr: string, params?: Record<string, unknown>): string {
  const e = dict[fr];
  const s = e == null ? fr : typeof e === 'string' ? e : e.other;
  if (!params) return s;
  return s.replace(/\{(\w+)\}/g, (m, k: string) => (k in params ? escape(params[k]) : m));
}

/** Nombre formaté selon la langue (chiffres latins, séparateurs de la locale). */
/** Énumération courte : « Peintre, Maçon » / « دهّان، بنّاء » (virgule arabe). */
export function list(items: string[]): string {
  return items.join(LANG === 'fr' ? ', ' : '، ');
}

export function num(n: number, opts?: Intl.NumberFormatOptions): string {
  return n.toLocaleString(LANG === 'fr' ? 'fr-FR' : 'ar-TN-u-nu-latn', opts);
}
