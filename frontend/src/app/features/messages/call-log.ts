import { Message } from '../../core/models/models';
import { CallKind } from '../../core/services/call.service';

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
  const label = kind === 'video' ? 'Appel vidéo' : 'Appel vocal';
  const iCalled = m.senderId === myId;

  if (value === 'missed' || value === undefined) {
    return iCalled
      ? { kind, title: label, sub: 'Sans réponse · Rappeler', missedForMe: false }
      : { kind, title: `${label} manqué`, sub: 'Rappeler', missedForMe: true };
  }
  const s = +value || 0;
  const duration = s >= 3600
    ? `${Math.floor(s / 3600)} h ${Math.floor(s % 3600 / 60)} min`
    : s >= 60 ? `${Math.floor(s / 60)} min ${s % 60 ? (s % 60) + ' s' : ''}`.trim() : `${s} s`;
  return { kind, title: label, sub: duration, missedForMe: false };
}
