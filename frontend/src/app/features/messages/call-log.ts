import { Message } from '../../core/models/models';
import { CallKind } from '../../core/services/call.service';
import { t } from '../../core/i18n/i18n';

export interface CallLogInfo {
  kind: CallKind;
  title: string;
  sub: string;
  /** Appel manqué reçu par moi (affiché en rouge). */
  missedForMe: boolean;
}

/**
 * Décrit un message « appel » créé par le serveur à la fin d'un appel.
 * AttachmentUrl = "{audio|video}|{secondes|missed}", SenderId = l'appelant.
 */
export function describeCall(m: Message, myId: string): CallLogInfo {
  const [rawKind, value] = (m.attachmentUrl || '').split('|');
  const kind: CallKind = rawKind === 'video' ? 'video' : 'audio';
  const label = kind === 'video' ? t('Appel vidéo') : t('Appel vocal');
  const iCalled = m.senderId === myId;

  if (value === 'missed' || value === undefined) {
    return iCalled
      ? { kind, title: label, sub: t('Sans réponse · Rappeler'), missedForMe: false }
      : { kind, title: kind === 'video' ? t('Appel vidéo manqué') : t('Appel vocal manqué'), sub: t('Rappeler'), missedForMe: true };
  }
  const s = +value || 0;
  const duration = s >= 3600
    ? t('{h} h {m} min', { h: Math.floor(s / 3600), m: Math.floor(s % 3600 / 60) })
    : s >= 60
      ? (s % 60 ? t('{m} min {s} s', { m: Math.floor(s / 60), s: s % 60 }) : t('{m} min', { m: Math.floor(s / 60) }))
      : t('{s} s', { s });
  return { kind, title: label, sub: duration, missedForMe: false };
}
