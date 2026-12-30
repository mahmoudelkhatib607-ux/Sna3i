import { Message } from '../../core/models/models';

export type AttachmentKind = 'image' | 'video' | 'audio' | 'location' | 'call' | 'post' | 'job' | 'listing';
const KINDS: readonly string[] = ['image', 'video', 'audio', 'location', 'call', 'post', 'job', 'listing'];
const VIDEO_RE = /\.(mp4|mov|m4v)(\?.*)?$/i;
const AUDIO_RE = /\.(mp3|m4a|wav|aac|oga)(\?.*)?$/i;

/** Type d'une pièce jointe : priorité au type enregistré, sinon déduit de l'adresse (anciens messages). */
export function attachmentKind(m: Message): AttachmentKind {
  if (m.attachmentType && KINDS.includes(m.attachmentType)) return m.attachmentType as AttachmentKind;
  const url = m.attachmentUrl || '';
  return AUDIO_RE.test(url) ? 'audio' : VIDEO_RE.test(url) ? 'video' : 'image';
}

/** Lien OpenStreetMap d'une position « latitude,longitude ». */
export function mapLink(coords: string): string {
  const [lat, lng] = coords.split(',');
  return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
}
