import { formatDate } from '@angular/common';
import { LANG_INFO, num, t, tn } from '../../core/i18n/i18n';
import { ListingCondition } from '../../core/models/models';

/** Rayons de la marketplace ; `id` = valeur de ListingCategory côté serveur. */
export const CATEGORIES: readonly { id: number; label: string; icon: string }[] = [
  { id: 0, get label() { return t('Outils et machines'); }, icon: 'toolbox' },
  { id: 1, get label() { return t('Matériaux de construction'); }, icon: 'layers' },
  { id: 2, get label() { return t('Carrelage et faïence'); }, icon: 'grid' },
  { id: 3, get label() { return t('Peinture et enduits'); }, icon: 'brush' },
  { id: 4, get label() { return t('Plomberie et sanitaires'); }, icon: 'drop' },
  { id: 5, get label() { return t('Électricité et éclairage'); }, icon: 'bulb' },
  { id: 6, get label() { return t('Bois et panneaux'); }, icon: 'tree' },
  { id: 7, get label() { return t('Portes et fenêtres'); }, icon: 'window' },
  { id: 8, get label() { return t('Fer forgé et métal'); }, icon: 'fire' },
  { id: 9, get label() { return t('Meubles et créations d’artisans'); }, icon: 'couch' },
  { id: 10, get label() { return t('Matériel de chantier'); }, icon: 'truck' },
  { id: 11, get label() { return t('Autres'); }, icon: 'box' }
];
export const categoryName = (id: number) => CATEGORIES.find(c => c.id === id)?.label ?? '';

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
