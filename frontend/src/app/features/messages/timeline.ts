import { Message, Quote } from '../../core/models/models';
import { when } from '../../core/i18n/when.pipe';

/** Au-delà de cet écart entre deux messages, la date est affichée au milieu. */
const GAP = 20 * 60_000;

export interface TimelineItem {
  kind: 'msg' | 'quote' | 'time';
  key: string;
  msg?: Message;
  quote?: Quote;
  label?: string;
  /** Position dans une suite de messages de la même personne : bulles collées, photo sur la dernière. */
  first?: boolean;
  last?: boolean;
}

/** Messages et devis dans l'ordre, avec les dates et les groupes de bulles. `from` : début de l'historique chargé. */
export function buildTimeline(messages: Message[], quotes: Quote[], from: number): TimelineItem[] {
  const all: { at: number; item: TimelineItem }[] = [];
  for (const m of messages) all.push({ at: Date.parse(m.sentAt), item: { kind: 'msg', key: 'm' + m.id, msg: m } });
  for (const q of quotes) {
    // Un devis modifié se place à la date de sa dernière version ; plus ancien que l'historique chargé, il attend qu'on remonte.
    const at = Date.parse(q.revisedAt ?? q.createdAt);
    if (at >= from) all.push({ at, item: { kind: 'quote', key: 'q' + q.id, quote: q } });
  }
  all.sort((a, b) => a.at - b.at);

  const out: TimelineItem[] = [];
  let previous = -Infinity;
  for (const { at, item } of all) {
    if (at - previous > GAP) out.push({ kind: 'time', key: 't' + item.key, label: when(new Date(at), true) });
    previous = at;
    const before = out[out.length - 1];
    const joined = item.kind === 'msg' && before?.kind === 'msg' && before.msg!.senderId === item.msg!.senderId;
    if (joined) before.last = false;
    out.push({ ...item, first: !joined, last: true });
  }
  return out;
}
