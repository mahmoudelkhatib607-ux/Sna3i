import { LANG, t } from './i18n';

/** Nom écrit pour une adresse web : « Staffeur/Plâtrier » → « staffeur-platrier » (même règle que Slug.Of côté serveur). */
export function slug(name: string): string {
  return name.normalize('NFD').replace(/\p{Mn}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

/** « Plombier à Sfax » (et « au Kef »), ou « Plombier en Tunisie » sans lieu. Noms donnés en français, texte traduit. */
export function tradeAt(trade: string, place?: string | null): string {
  if (!place) return t('{trade} en Tunisie', { trade });
  const text = t('{trade} à {place}', { trade, place: t(place) });
  return LANG === 'fr' ? text.replace(` à ${place}`, ' ' + atPlace(place)) : text;
}

function atPlace(place: string): string {
  if (place.startsWith('Le ')) return 'au ' + place.slice(3);
  if (place.startsWith('Les ')) return 'aux ' + place.slice(4);
  return 'à ' + place;
}
