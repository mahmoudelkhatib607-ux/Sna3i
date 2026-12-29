import { Component, EventEmitter, Input, OnDestroy, Output, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { switchMap } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { markHandled } from '../../core/http/api-error';
import { Message } from '../../core/models/models';
import { ToastService } from '../../shared/toast.service';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { VoiceRecorder } from './voice-recorder';

/** Barre du bas de la discussion : texte, photo ou vidéo, message vocal, position, bouton « devis ». */
@Component({
  selector: 'app-message-composer',
  standalone: true,
  imports: [FormsModule, IconComponent, I18N],
  template: `
  <div class="m-composer">
    @if (voice.recording) {
      <button class="m-tool m-rec-cancel" (click)="voice.cancel()" [title]="'Annuler' | t"><app-icon name="close" [size]="22" /></button>
      <div class="m-rec-bar"><span class="m-rec-dot"></span> {{ 'Enregistrement… {time}' | t: { time: voice.label } }}</div>
      <button class="m-send" (click)="sendVoice()" [title]="'Envoyer' | t"><app-icon name="send" [size]="20" class="rtl-flip" /></button>
    } @else {
      @if (canQuote) {
        <button class="m-tool m-quotebtn" (click)="quote.emit()" [title]="'Créer un devis' | t"><app-icon name="quote" [size]="22" /></button>
      }
      <label class="m-tool m-photo" [title]="'Envoyer une image ou une vidéo' | t" [class.disabled]="busy">
        <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
          <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 15.6L14.7 13 11 17.2l-2.6-2.6L5.4 19H5V5h14v13.6z"/>
          <circle cx="8.5" cy="9" r="1.6"/>
        </svg>
        <input type="file" accept="image/*,video/*" hidden (change)="sendMedia($event)" [disabled]="busy" />
      </label>
      <button class="m-tool m-mic" (click)="startRecording()" [title]="'Message vocal' | t" [class.disabled]="busy">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z"/>
          <path d="M19 11a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.92V21a1 1 0 0 0 2 0v-3.08A7 7 0 0 0 19 11z"/>
        </svg>
      </button>
      <button class="m-tool m-locbtn" (click)="shareLocation()" [title]="'Partager ma position' | t" [class.disabled]="busy">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
          <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/>
        </svg>
      </button>
      <input [(ngModel)]="draft" (ngModelChange)="onTyping()" (keyup.enter)="send()" dir="auto"
             [placeholder]="busy ? ('Envoi du média…' | t) : 'Aa'" />
      <button class="m-send" (click)="send()" [disabled]="!draft.trim()" [attr.aria-label]="'Envoyer' | t"><app-icon name="send" [size]="20" class="rtl-flip" /></button>
    }
  </div>
  `,
  styles: [`
    .m-composer {
      display: flex; align-items: center; gap: 4px; padding: 10px 12px; background: #fff;
    }
    .m-composer input {
      flex: 1; height: 36px; border-radius: 18px; border: none; background: var(--bg);
      padding: 0 14px; font-size: 15px; margin: 0 4px;
    }
    .m-composer input:focus { box-shadow: none; }
    .m-tool, .m-send {
      width: 36px; height: 36px; border-radius: 50%; border: none; cursor: pointer; margin: 0;
      background: none; color: var(--blue); flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .m-tool:hover { background: var(--hover); }
    .m-tool.disabled { opacity: .5; pointer-events: none; }
    .m-photo, .m-mic, .m-locbtn, .m-quotebtn { background: none; color: var(--blue); }
    .m-rec-bar {
      flex: 1; display: flex; align-items: center; gap: 8px; color: var(--ink);
      background: var(--bg); border-radius: 20px; padding: 10px 16px; font-size: 14px;
    }
    .m-rec-dot {
      width: 10px; height: 10px; border-radius: 50%; background: #e74c3c; flex-shrink: 0;
      animation: m-blink 1s steps(2, start) infinite;
    }
    @keyframes m-blink { 50% { opacity: .2; } }
    .m-rec-cancel { background: none; color: #e74c3c; }
    .m-rec-cancel:hover { background: var(--hover); }
    .m-send { background: none; color: var(--blue); }
    .m-send:hover:not(:disabled) { background: var(--hover); }
    .m-send:disabled { color: #BCC0C4; cursor: default; }
  `]
})
export class MessageComposerComponent implements OnDestroy {
  @Input({ required: true }) conversationId!: string;
  /** Affiche le bouton « Créer un devis » (artisan). */
  @Input() canQuote = false;
  @Output() sent = new EventEmitter<Message>();
  /** Message refusé : l'un des deux a bloqué l'autre. */
  @Output() refused = new EventEmitter<void>();
  @Output() quote = new EventEmitter<void>();

  private api = inject(ApiService);
  private rt = inject(RealtimeService);
  private toast = inject(ToastService);
  voice = new VoiceRecorder();
  draft = '';
  /** Envoi d'une pièce jointe en cours. */
  busy = false;

  ngOnDestroy() { this.voice.cancel(); }

  onTyping() { this.rt.sendTyping(this.conversationId); }

  send() {
    const body = this.draft.trim();
    if (!body) return;
    this.draft = '';
    this.api.sendMessage(this.conversationId, body).subscribe({
      next: m => this.sent.emit(m),
      error: e => {
        // Le texte n'est jamais perdu : il revient dans la zone de saisie, avant ce qui a été tapé depuis.
        this.draft = [body, this.draft.trim()].filter(Boolean).join(' ');
        if (e?.status === 403) { markHandled(e); this.refused.emit(); }
      }
    });
  }

  /** Envoie une photo ou une vidéo, avec le texte en cours comme légende. */
  sendMedia(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.busy || !/^(image|video)\//.test(file.type)) return;
    this.upload(file, file.type.startsWith('video/') ? 'video' : 'image', this.draft.trim());
  }

  async startRecording() {
    if (this.busy) return;
    try { await this.voice.start(); }
    catch { this.toast.showOnce(t('Micro indisponible ou autorisation refusée.')); }
  }

  async sendVoice() {
    const file = await this.voice.stop();
    if (file) this.upload(file, 'audio');
  }

  private upload(file: File, type: 'image' | 'video' | 'audio', caption = '') {
    const id = this.conversationId;
    this.busy = true;
    this.api.uploadFiles([file]).pipe(switchMap(r => this.api.sendMessage(id, caption, r.urls[0], type))).subscribe({
      next: m => { this.busy = false; if (caption) this.draft = ''; this.sent.emit(m); },
      error: () => this.busy = false
    });
  }

  shareLocation() {
    if (this.busy) return;
    if (!navigator.geolocation) { this.toast.showOnce(t('Géolocalisation non supportée par ce navigateur.')); return; }
    const id = this.conversationId;
    this.busy = true;
    navigator.geolocation.getCurrentPosition(
      pos => {
        const coords = `${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
        this.api.sendMessage(id, '', coords, 'location').subscribe({
          next: m => { this.busy = false; this.sent.emit(m); },
          error: () => this.busy = false
        });
      },
      () => { this.busy = false; this.toast.showOnce(t('Position indisponible ou autorisation refusée.')); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }
}
