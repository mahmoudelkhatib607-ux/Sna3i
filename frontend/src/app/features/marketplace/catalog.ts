import { formatDate } from '@angular/common';
import { LANG_INFO, num, t, tn } from '../../core/i18n/i18n';
import { ListingCondition } from '../../core/models/models';

export { CATEGORIES, categoriesFor, categoryName } from '../../core/services/catalog';

export const CONDITIONS: readonly { id: ListingCondition; label: string }[] = [
  { id: 0, get label() { return t('Neuf'); } }, { id: 1, get label() { return t('Comme neuf'); } }, { id: 2, get label() { return t('Bon état'); } }, { id: 3, get label() { return t('Usé, fonctionne'); } }
];
export const conditionName = (id: number) => CONDITIONS[id]?.label ?? '';

/** « 1 250 DT », ou « Gratuit ». */
export function priceText(n: number): string {
  if (!n) return t('Gratuit');
  return t('{amount} DT', { amount: num(n, { maximumFractionDigits: 2 }).replace(/[\u202f\u00a0]/g, ' ') });
}

/** « Publiée il y a 3 jours ». */
export function publishedText(at: string): string {
  const min = Math.max(0, Math.floor((Date.now() - new Date(at).getTime()) / 60_000));
  if (min < 60) return t('Publiée il y a moins d’une heure');
  const h = Math.floor(min / 60), d = Math.floor(h / 24);
  if (d < 1) return tn(h, 'Publiée il y a {n} heure', 'Publiée il y a {n} heures');
  if (d < 7) return tn(d, 'Publiée il y a {n} jour', 'Publiée il y a {n} jours');
  if (d < 60) return tn(Math.floor(d / 7), 'Publiée il y a {n} semaine', 'Publiée il y a {n} semaines');
  return t('Publiée le {date}', { date: formatDate(at, 'd MMMM y', LANG_INFO.locale, '+0100') });
}
