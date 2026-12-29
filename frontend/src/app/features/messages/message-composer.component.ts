import { Component, ElementRef, EventEmitter, HostListener, Input, OnDestroy, Output, ViewChild, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { switchMap } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { ViewportService } from '../../core/services/viewport.service';
import { markHandled } from '../../core/http/api-error';
import { Message } from '../../core/models/models';
import { ToastService } from '../../shared/toast.service';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { CameraComponent } from './camera.component';
import { identify } from '../../core/services/image-resize';
import { EmojiPanelComponent } from './emoji-panel.component';
import { VoiceRecorder } from './voice-recorder';

/**
 * Barre du bas de la discussion : texte, photo ou vidéo, message vocal, position, bouton « devis ».
 * Téléphone : façon Messenger (« + », appareil photo, galerie, micro, champ avec émojis, pouce) ; les outils
 * se replient pendant qu'on écrit.
 */
@Component({
  selector: 'app-message-composer',
  standalone: true,
  imports: [FormsModule, CameraComponent, IconComponent, EmojiPanelComponent, I18N],
  template: `
  <div class="m-composer" [class.busy]="busy">
    @if (voice.recording) {
      <button class="m-tool m-rec-cancel" (click)="voice.cancel()" [title]="'Annuler' | t" [attr.aria-label]="'Annuler' | t"><app-icon [name]="view.mobile() ? 'trash' : 'close'" [size]="24" /></button>
      <div class="m-rec-bar"><span class="m-rec-dot"></span> {{ 'Enregistrement… {time}' | t: { time: voice.label } }}</div>
      <button class="m-send" (click)="sendVoice()" [title]="'Envoyer' | t" [attr.aria-label]="'Envoyer' | t"><app-icon name="send" [size]="24" class="rtl-flip" /></button>
    } @else {
      @if (view.mobile() && folded) {
        <button class="m-tool" (click)="folded = false" [attr.aria-label]="'Plus d’options' | t"><app-icon name="chevronRight" [size]="24" class="rtl-flip" /></button>
      } @else if (view.mobile()) {
        <div class="m-plus" (click)="$event.stopPropagation()">
          <button class="m-tool" (click)="plusOpen = !plusOpen" [attr.aria-label]="'Plus d’options' | t" [attr.aria-expanded]="plusOpen"><app-icon name="addCircle" [size]="27" /></button>
          @if (plusOpen) {
            <div class="menu-pop">
              @if (canQuote) { <button class="menu-item" (click)="plusOpen = false; quote.emit()"><app-icon name="quote" [size]="24" /> {{ 'Créer un devis' | t }}</button> }
              <button class="menu-item" (click)="plusOpen = false; shareLocation()"><app-icon name="place" [size]="24" /> {{ 'Partager ma position' | t }}</button>
            </div>
          }
        </div>
        <button class="m-tool" (click)="openCamera()" [disabled]="busy" [attr.aria-label]="'Prendre une photo' | t"><app-icon name="camera" [size]="26" /></button>
        <button class="m-tool" (click)="gallery.click()" [disabled]="busy" [attr.aria-label]="'Envoyer une image ou une vidéo' | t"><app-icon name="photo" [size]="26" /></button>
        <button class="m-tool" (click)="startRecording()" [disabled]="busy" [attr.aria-label]="'Message vocal' | t"><app-icon name="mic" [size]="26" /></button>
      } @else {
        @if (canQuote) {
          <button class="m-tool" (click)="quote.emit()" [title]="'Créer un devis' | t"><app-icon name="quote" [size]="22" /></button>
        }
        <button class="m-tool" (click)="gallery.click()" [title]="'Envoyer une image ou une vidéo' | t" [disabled]="busy"><app-icon name="photo" [size]="24" /></button>
        <button class="m-tool" (click)="startRecording()" [title]="'Message vocal' | t" [disabled]="busy"><app-icon name="mic" [size]="22" /></button>
        <button class="m-tool" (click)="shareLocation()" [title]="'Partager ma position' | t" [disabled]="busy"><app-icon name="place" [size]="22" /></button>
      }
      <div class="m-field">
        <textarea #field rows="1" dir="auto" [(ngModel)]="draft" (ngModelChange)="onTyping()" (keydown)="onKey($event)" (focus)="emojiOpen = false"
                  [placeholder]="busy ? ('Envoi du média…' | t) : (view.mobile() ? ('Message' | t) : 'Aa')"></textarea>
        <button class="m-emoji" (click)="toggleEmoji($event)" [attr.aria-label]="'Émojis' | t" [attr.aria-expanded]="emojiOpen"><app-icon name="emoji" [size]="24" /></button>
      </div>
      @if (draft.trim()) {
        <!-- pointerdown annulé : le clavier du téléphone reste ouvert après l'envoi -->
        <button class="m-send" (pointerdown)="$event.preventDefault()" (mousedown)="$event.preventDefault()" (click)="send()" [attr.aria-label]="'Envoyer' | t"><app-icon name="send" [size]="25" class="rtl-flip" /></button>
      } @else {
        <button class="m-send" (click)="sendText('👍')" [disabled]="busy" [attr.aria-label]="'Envoyer un pouce' | t"><app-icon name="like" [size]="26" /></button>
      }
    }
  </div>
  <!-- Toujours présents : tourner le téléphone redessine la barre, la photo choisie ne doit pas se perdre. -->
  <input #gallery type="file" accept="image/*,video/*" hidden (change)="sendMedia($event)" />
  <input #native type="file" accept="image/*" capture="environment" hidden (change)="sendMedia($event)" />
  @if (cameraOpen) { <app-camera (closed)="cameraOpen = false" (taken)="cameraOpen = false; sendFile($event)" (native)="cameraOpen = false; native.click()" /> }
  @if (emojiOpen && !voice.recording) { <app-emoji-panel (click)="$event.stopPropagation()" (pick)="addEmoji($event)" /> }
  `,
  styles: [`
    :host { display: block; background: var(--card); }
    .m-composer { display: flex; align-items: flex-end; gap: 4px; padding: 10px 12px; }
    .m-field { flex: 1; min-width: 0; display: flex; align-items: flex-end; background: var(--bg); border-radius: 20px; margin: 0 4px; }
    .m-field textarea {
      flex: 1; min-width: 0; height: 36px; min-height: 36px; max-height: 120px; resize: none; border: none; background: none; box-shadow: none;
      padding: 8px 0; padding-inline-start: 14px; font-size: 15px; line-height: 20px; color: var(--ink);
    }
    .m-tool, .m-send, .m-emoji {
      width: 36px; height: 36px; border-radius: 50%; border: none; cursor: pointer; margin: 0; padding: 0;
      background: none; color: var(--accent, var(--blue)); flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center;
      -webkit-tap-highlight-color: transparent;
    }
    .m-tool:hover, .m-send:hover:not(:disabled) { background: var(--hover); }
    .m-tool:disabled { opacity: .5; }
    .m-send:disabled { opacity: .5; cursor: default; }
    .m-plus { position: relative; }
    .m-plus .menu-item app-icon { color: var(--accent, var(--blue)); }
    .m-rec-bar { flex: 1; display: flex; align-items: center; gap: 8px; color: var(--ink); background: var(--bg); border-radius: 20px; padding: 8px 16px; font-size: 15px; }
    .m-rec-dot { width: 10px; height: 10px; border-radius: 50%; background: #e74c3c; flex-shrink: 0; animation: m-blink 1s steps(2, start) infinite; }
    @keyframes m-blink { 50% { opacity: .2; } }
    .m-rec-cancel { color: #e74c3c; }
    app-emoji-panel { border-top: 1px solid var(--line-soft); }
    @media (max-width: 768px) {
      .m-composer { gap: 0; padding: 6px 4px calc(8px + env(safe-area-inset-bottom)); }
      .m-tool, .m-send { width: 40px; height: 42px; }
      .m-field { border-radius: 21px; margin: 0 2px; }
      .m-field textarea { height: 42px; min-height: 42px; padding-block: 11px; }
      .m-emoji { height: 42px; width: 40px; }
      .m-tool:hover, .m-send:hover:not(:disabled) { background: none; }
      .m-tool:active, .m-send:active { transform: scale(.9); }
    }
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
  @ViewChild('field') field?: ElementRef<HTMLTextAreaElement>;

  private api = inject(ApiService);
  private rt = inject(RealtimeService);
  private toast = inject(ToastService);
  view = inject(ViewportService);
  voice = new VoiceRecorder();
  draft = '';
  /** Envoi d'une pièce jointe en cours. */
  busy = false;
  plusOpen = false;
  cameraOpen = false;
  emojiOpen = false;
  /** Téléphone : outils repliés pour laisser la place au texte. */
  folded = false;

  ngOnDestroy() { this.voice.cancel(); }

  @HostListener('document:click')
  closePops() { this.plusOpen = false; }

  onTyping() {
    this.folded = !!this.draft;
    this.resize();
    if (this.draft) this.rt.sendTyping(this.conversationId);
  }

  /** Ordinateur : Entrée envoie, Maj + Entrée va à la ligne. Téléphone : Entrée va à la ligne, comme Messenger. */
  onKey(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || this.view.mobile()) return;
    e.preventDefault();
    this.send();
  }

  private resize() {
    // Vidé après l'envoi : retour à une ligne tout de suite.
    if (!this.draft && this.field) { this.field.nativeElement.style.height = ''; return; }
    setTimeout(() => {
      const el = this.field?.nativeElement;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${el.scrollHeight}px`;
    });
  }

  toggleEmoji(e: Event) {
    e.stopPropagation();
    this.emojiOpen = !this.emojiOpen;
    if (this.emojiOpen) this.field?.nativeElement.blur();
  }

  /** Ajouté à l'endroit du curseur. */
  addEmoji(emoji: string) {
    const el = this.field?.nativeElement;
    const at = el?.selectionStart ?? this.draft.length;
    this.draft = this.draft.slice(0, at) + emoji + this.draft.slice(el?.selectionEnd ?? at);
    setTimeout(() => el?.setSelectionRange(at + emoji.length, at + emoji.length));
    this.onTyping();
  }

  send() {
    const body = this.draft.trim();
    if (!body) return;
    this.setDraft('');
    this.sendText(body);
  }

  sendText(body: string) {
    this.api.sendMessage(this.conversationId, body).subscribe({
      next: m => this.sent.emit(m),
      error: e => {
        // Le texte n'est jamais perdu : il revient dans la zone de saisie, avant ce qui a été tapé depuis.
        this.setDraft([body, this.draft.trim()].filter(Boolean).join(' '));
        if (e?.status === 403) { markHandled(e); this.refused.emit(); }
      }
    });
  }

  private setDraft(v: string) {
    this.draft = v;
    this.folded = !!v;
    this.resize();
  }

  /** Envoie une photo ou une vidéo, avec le texte en cours comme légende. */
  sendMedia(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (file) void this.sendFile(file);
  }

  openCamera() { this.emojiOpen = false; this.cameraOpen = true; }

  async sendFile(picked: File) {
    if (this.busy) return;
    this.busy = true;
    const file = await identify(picked);
    this.busy = false;
    if (!/^(image|video)\//.test(file.type)) { this.toast.showOnce(t('Ce fichier n’est ni une image ni une vidéo.')); return; }
    this.upload(file, file.type.startsWith('video/') ? 'video' : 'image', this.draft.trim());
  }

  async startRecording() {
    if (this.busy) return;
    this.emojiOpen = false;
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
      next: m => { this.busy = false; if (caption) this.setDraft(''); this.sent.emit(m); },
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
