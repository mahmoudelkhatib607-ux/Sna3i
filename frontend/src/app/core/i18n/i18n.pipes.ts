import { Pipe, PipeTransform } from '@angular/core';
import { t, thtml, tn } from './i18n';

/** `{{ 'Rechercher' | t }}` — `{{ 'Publication de {name}' | t: { name: p.authorName } }}` */
@Pipe({ name: 't', standalone: true })
export class TPipe implements PipeTransform {
  transform(fr: string | null | undefined, params?: Record<string, unknown>): string {
    return t(fr, params);
  }
}

/** `{{ n | tn: '{n} commentaire' : '{n} commentaires' }}` (variables en plus : 3e argument). */
@Pipe({ name: 'tn', standalone: true })
export class TnPipe implements PipeTransform {
  transform(n: number | null | undefined, one: string, other: string, params?: Record<string, unknown>): string {
    return tn(n ?? 0, one, other, params);
  }
}

/** `<span [innerHTML]="'Note de <strong>{note}</strong>' | thtml: { note }"></span>` (variables échappées). */
@Pipe({ name: 'thtml', standalone: true })
export class THtmlPipe implements PipeTransform {
  transform(fr: string, params?: Record<string, unknown>): string {
    return thtml(fr, params);
  }
}

/** Les trois pipes de traduction, à ajouter d'un coup dans `imports` d'un composant. */
export const I18N = [TPipe, TnPipe, THtmlPipe] as const;
