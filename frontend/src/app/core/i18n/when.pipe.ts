import { Pipe, PipeTransform } from '@angular/core';
import { formatDate } from '@angular/common';
import { LANG_INFO } from './i18n';

const TZ = '+0100'; // heure de Tunisie, comme partout dans l'appli
const dayNumber = (ms: number) => Math.floor((ms + 3_600_000) / 86_400_000);

/**
 * Date d'un message façon Messenger : l'heure aujourd'hui, le jour cette semaine, la date ensuite.
 * « full » ajoute l'heure au jour et à la date (séparateurs dans la discussion).
 */
export function when(value: string | Date | null | undefined, full = false): string {
  if (!value) return '';
  const at = new Date(value).getTime();
  const days = dayNumber(Date.now()) - dayNumber(at);
  const day = days <= 0 ? '' : days < 7 ? 'EEE' : days < 300 ? 'd MMM' : 'd MMM y';
  return formatDate(at, day ? (full ? `${day} HH:mm` : day) : 'HH:mm', LANG_INFO.locale, TZ);
}

@Pipe({ name: 'when', standalone: true })
export class WhenPipe implements PipeTransform {
  transform(value: string | null | undefined, full = false) { return when(value, full); }
}
