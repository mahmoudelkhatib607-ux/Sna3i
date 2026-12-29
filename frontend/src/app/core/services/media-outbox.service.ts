import { Injectable, inject, signal } from '@angular/core';
import { Subject, firstValueFrom } from 'rxjs';
import { ApiService } from './api.service';
import { RealtimeService } from './realtime.service';
import { MediaRefused, prepareMedia } from './media-file';
import { apiError } from '../http/api-error';
import { Message } from '../models/models';
import { t } from '../i18n/i18n';

/** Photo ou vidéo en cours d'envoi, déjà visible dans la discussion. */
export interface PendingMedia {
  id: number;
  conversationId: string;
  caption: string;
  file: File;
  /** Aperçu lu sur l'appareil. */
  preview: string;
  video: boolean;
  /** Avancement de l'envoi, de 0 à 100. */
  percent: number;
  error: string;
  /** Faux quand réessayer ne servirait à rien (format refusé, fichier trop lourd). */
  retry: boolean;
  /** Adresse en ligne, une fois le fichier reçu par le serveur. */
  url?: string;
}

/**
 * Envoi des photos et vidéos de la messagerie, l'une après l'autre, sans bloquer la discussion :
 * l'envoi continue si on change de page, et un échec se réessaie sans reprendre la photo.
 */
@Injectable({ providedIn: 'root' })
export class MediaOutboxService {
  private api = inject(ApiService);
  readonly items = signal<PendingMedia[]>([]);
  readonly sent$ = new Subject<Message>();
  /** Discussion bloquée par l'un des deux. */
  readonly refused$ = new Subject<string>();
  private previews = new Map<string, string>();
  private queue: number[] = [];
  private running = false;
  private seq = 0;

  constructor() {
    // Le message peut revenir par le temps réel avant la réponse de l'envoi : l'aperçu lui laisse sa place.
    inject(RealtimeService).message$.subscribe(m => {
      if (m.attachmentUrl) this.items.update(l => l.filter(x => x.url !== m.attachmentUrl));
    });
  }

  /** Photo encore présente sur l'appareil : inutile de la retélécharger pour l'afficher. */
  source(url: string) { return this.previews.get(url) ?? url; }

  add(conversationId: string, files: File[], caption = '') {
    const added = files.map((file, i): PendingMedia => ({
      id: ++this.seq, conversationId, file, caption: i ? '' : caption, preview: URL.createObjectURL(file),
      video: file.type.startsWith('video/'), percent: 0, error: '', retry: true
    }));
    this.items.update(l => [...l, ...added]);
    this.queue.push(...added.map(x => x.id));
    void this.run();
  }

  again(id: number) {
    this.patch(id, { error: '', percent: 0 });
    this.queue.push(id);
    void this.run();
  }

  remove(id: number) {
    const item = this.find(id);
    if (item) URL.revokeObjectURL(item.preview);
    this.items.update(l => l.filter(x => x.id !== id));
  }

  private find(id: number) { return this.items().find(x => x.id === id); }
  private patch(id: number, change: Partial<PendingMedia>) {
    this.items.update(l => l.map(x => x.id === id ? { ...x, ...change } : x));
  }

  private async run() {
    if (this.running) return;
    this.running = true;
    try {
      for (let id = this.queue.shift(); id !== undefined; id = this.queue.shift()) await this.send(id);
    } finally { this.running = false; }
  }

  private async send(id: number) {
    const item = this.find(id);
    if (!item) return;
    try {
      let url = item.url, video = item.video;
      if (!url) {
        const file = await prepareMedia(item.file);
        video = file.type.startsWith('video/');
        this.patch(id, { file, video });
        url = await this.upload(id, file);
        if (!this.find(id)) return; // retirée pendant l'envoi
        this.previews.set(url, item.preview);
        this.patch(id, { url, percent: 100 });
      }
      const m = await firstValueFrom(this.api.sendMessage(item.conversationId, item.caption, url, video ? 'video' : 'image'));
      this.sent$.next(m);
      this.items.update(l => l.filter(x => x.id !== id));
    } catch (e: any) {
      if (!this.find(id)) return;
      if (e?.status === 403) { apiError(e, ''); this.remove(id); this.refused$.next(item.conversationId); return; }
      const refused = e instanceof MediaRefused || e?.status === 400;
      // apiError marque l'erreur comme traitée : elle s'affiche sous l'aperçu, pas en bas de l'écran.
      const error = apiError(e, t('Échec de l’envoi.'));
      this.patch(id, { retry: !refused, error: e instanceof MediaRefused ? e.message : error });
    }
  }

  private upload(id: number, file: File): Promise<string> {
    return new Promise((resolve, reject) => {
      const sub = this.api.uploadMedia(file).subscribe({
        next: p => {
          if (p.url) resolve(p.url);
          else if (!this.find(id)) { reject(new Error('annulé')); setTimeout(() => sub.unsubscribe()); }
          else if (p.progress) this.patch(id, { percent: p.percent });
        },
        error: reject
      });
    });
  }
}
