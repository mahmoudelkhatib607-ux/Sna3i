import { t } from '../core/i18n/i18n';

/** Lien à partager : texte court d'accompagnement et adresse de la page. */
export interface LinkToShare { title: string; text: string; url: string; }

/** Téléphone ou tablette dont le menu de partage (WhatsApp, SMS, e-mail…) peut être ouvert par la page. */
export function hasNativeShare(): boolean {
  return typeof navigator.share === 'function' && matchMedia('(pointer: coarse)').matches;
}

/** Ouvre le menu de partage de l'appareil. Faux s'il n'a pas pu s'ouvrir (la fermeture par la personne n'est pas un échec). */
export async function nativeShare(link: LinkToShare): Promise<boolean> {
  try { await navigator.share(link); return true; }
  catch (e) { return (e as DOMException)?.name === 'AbortError'; }
}

export function whatsappUrl(link: LinkToShare): string {
  return 'https://wa.me/?text=' + encodeURIComponent(`${link.text}\n${link.url}`);
}

export function artisanLink(a: { userId: string; fullName: string; trades: string[]; cityName?: string | null }): LinkToShare {
  const job = [a.trades.map(x => t(x)).join(', ') || t('Artisan'), a.cityName ? t(a.cityName) : ''].filter(Boolean).join(' · ');
  return { title: a.fullName, text: t('{name} ({job}) sur YedPro', { name: a.fullName, job }), url: `${location.origin}/artisans/${a.userId}` };
}
