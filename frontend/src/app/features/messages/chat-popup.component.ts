import { Component, ElementRef, EventEmitter, Injector, Input, OnDestroy, OnInit, Output, ViewChild, afterNextRender, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DatePipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { Message } from '../../core/models/models';
import { VoiceMessageComponent } from './voice-message.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { CallKind, CallService } from '../../core/services/call.service';
import { describeCall } from './call-log';
import { PresenceService } from '../../core/services/presence.service';
import { PostLinkCardComponent } from '../feed/post-link-card.component';
import { JobLinkCardComponent } from '../jobs/job-link-card.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

const PAGE = 30;

export interface OpenChat {
  convId: string;
  otherId: string;
  name: string;
  avatarUrl?: string | null;
}

/** Fenêtre de chat flottante façon Messenger (texte, photo, vidéo, vocal). */
@Component({
  selector: 'app-chat-popup',
  standalone: true,
  imports: [FormsModule, DatePipe, VoiceMessageComponent, AvatarComponent, IconComponent, PostLinkCardComponent, JobLinkCardComponent, I18N],
  template: `
  <div class="cp" [class.min]="minimized">
    <header class="cp-head" (click)="minimized = !minimized">
      <app-avatar [name]="chat.name" [src]="chat.avatarUrl" [size]="32" [online]="!blocked && presence.isOnline(chat.otherId)" />
      <span class="cp-id">
        <span class="cp-name">{{ chat.name }}</span>
        @if (!blocked && presence.label(chat.otherId); as st) { <small class="cp-status">{{ st }}</small> }
      </span>
      <button class="cp-hbtn" (click)="call('audio'); $event.stopPropagation()" [disabled]="calls.active() || blocked" [title]="'Appel vocal' | t" [attr.aria-label]="'Appel vocal' | t">
        <app-icon name="phone" [size]="18" />
      </button>
      <button class="cp-hbtn" (click)="call('video'); $event.stopPropagation()" [disabled]="calls.active() || blocked" [title]="'Appel vidéo' | t" [attr.aria-label]="'Appel vidéo' | t">
        <app-icon name="video" [size]="20" />
      </button>
      <button class="cp-x" (click)="closed.emit(); $event.stopPropagation()" [attr.aria-label]="'Fermer' | t">×</button>
    </header>

    @if (!minimized) {
      <div class="cp-body" #scroll (scroll)="onScroll()">
        @if (loadingOlder) { <div class="cp-older">{{ 'Chargement…' | t }}</div> }
        @for (m of messages; track m.id) {
          <div class="cp-row" [class.mine]="m.senderId === myId">
            <div class="cp-bubble" [class.img-only]="m.attachmentUrl && !m.body" [class.call]="attType(m) === 'call'">
              @if (m.attachmentUrl) {
                @switch (attType(m)) {
                  @case ('call') {
                    @let ci = callInfo(m);
                    <button class="cp-call" [class.missed]="ci.missedForMe" (click)="call(ci.kind)" [disabled]="calls.active()">
                      <span class="cp-call-ic"><app-icon [name]="ci.kind === 'video' ? 'video' : 'phone'" [size]="16" /></span>
                      <span class="cp-call-txt"><strong>{{ ci.title }}</strong><small>{{ ci.sub }}</small></span>
                    </button>
                  }
                  @case ('post') { <app-post-link-card [postId]="m.attachmentUrl!" [compact]="true" /> }
                  @case ('job') { <app-job-link-card [jobId]="m.attachmentUrl!" [compact]="true" /> }
                  @case ('location') { <a class="cp-loc" [href]="locLink(m.attachmentUrl!)" target="_blank" rel="noopener"><app-icon name="place" [size]="16" /> {{ 'Position partagée' | t }}</a> }
                  @case ('audio') { <app-voice-message [src]="m.attachmentUrl!" [mine]="m.senderId === myId"></app-voice-message> }
                  @case ('video') { <video class="cp-media" [src]="m.attachmentUrl" controls preload="metadata"></video> }
                  @default { <img class="cp-media" [src]="m.attachmentUrl" alt="" (click)="open(m.attachmentUrl!)" /> }
                }
              }
              @if (m.body && attType(m) !== 'call') { <span dir="auto">{{ m.body }}</span> }
            </div>
          </div>
        }
      </div>

      @if (blocked) {
        <footer class="cp-blocked">{{ 'Vous ne pouvez plus répondre à cette conversation.' | t }}</footer>
      } @else {
      <footer class="cp-foot">
        @if (recording) {
          <button class="cp-tool danger" (click)="cancelRec()" [title]="'Annuler' | t" [attr.aria-label]="'Annuler l’enregistrement' | t"><app-icon name="trash" [size]="20" /></button>
          <div class="cp-rec"><span class="cp-dot"></span> {{ recLabel }}</div>
          <button class="cp-send" (click)="stopAndSend()" [title]="'Envoyer' | t" [attr.aria-label]="'Envoyer' | t"><app-icon name="send" [size]="20" class="rtl-flip" /></button>
        } @else {
          <label class="cp-tool" [title]="'Photo / Vidéo' | t">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 15.6L14.7 13 11 17.2l-2.6-2.6L5.4 19H5V5h14v13.6z"/><circle cx="8.5" cy="9" r="1.6"/></svg>
            <input type="file" accept="image/*,video/*" hidden (change)="onFile($event)" [disabled]="sending" />
          </label>
          <button class="cp-tool" (click)="startRec()" [title]="'Message vocal' | t" [disabled]="sending">
            <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor"><path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z"/><path d="M19 11a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.92V21a1 1 0 0 0 2 0v-3.08A7 7 0 0 0 19 11z"/></svg>
          </button>
          <input class="cp-input" [(ngModel)]="draft" (keyup.enter)="send()" dir="auto"
                 [placeholder]="sending ? ('Envoi…' | t) : 'Aa'" />
          <button class="cp-send" (click)="send()" [disabled]="!draft.trim()" [attr.aria-label]="'Envoyer' | t"><app-icon name="send" [size]="20" class="rtl-flip" /></button>
        }
      </footer>
      }
    }
  </div>
  `,
  styles: [`
    .cp {
      width: 328px; height: min(455px, calc(100dvh - 72px)); background: #fff; border-radius: 10px 10px 0 0;
      box-shadow: 0 0 0 1px rgba(0,0,0,.08), 0 12px 28px rgba(0,0,0,.25);
      display: flex; flex-direction: column; overflow: hidden; pointer-events: auto;
    }
    .cp.min { height: auto; }
    .cp-head {
      display: flex; align-items: center; gap: 8px; padding: 8px 10px; cursor: pointer;
      border-bottom: 1px solid var(--line);
    }
    .cp-av { width: 32px; height: 32px; border-radius: 50%; object-fit: cover; flex-shrink: 0; }
    .cp-av-fb { background: var(--ocre); color: #fff; display: flex; align-items: center; justify-content: center; font-weight: 700; font-size: 13px; }
    .cp-id { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.15; }
    .cp-name { font-weight: 600; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cp-status { font-size: 12px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .cp-older { text-align: center; color: var(--muted); font-size: 12px; padding: 4px 0 8px; }
    .cp-blocked { padding: 12px; text-align: center; font-size: 13px; color: var(--muted); border-top: 1px solid var(--line); }
    .cp-loc { display: inline-flex; align-items: center; gap: 4px; color: inherit; font-weight: 600; }
    .cp-row.mine .cp-loc { color: #fff; }
    .cp-hbtn {
      width: 30px; height: 30px; border-radius: 50%; border: none; background: none; cursor: pointer; flex-shrink: 0;
      color: var(--blue); display: inline-flex; align-items: center; justify-content: center;
    }
    .cp-hbtn:hover:not(:disabled) { background: var(--hover); }
    .cp-hbtn:disabled { color: #BCC0C4; cursor: default; }
    .cp-bubble.call, .cp-row.mine .cp-bubble.call { background: #e4e6eb; color: #050505; padding: 0; }
    .cp-call {
      display: flex; align-items: center; gap: 8px; padding-block: 8px; padding-inline: 8px 12px; border: none; background: none;
      cursor: pointer; text-align: start; color: inherit; font: inherit;
    }
    .cp-call:disabled { cursor: default; }
    .cp-call-ic {
      width: 30px; height: 30px; border-radius: 50%; background: #CED0D4; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .cp-call.missed .cp-call-ic { background: #E41E3F; color: #fff; }
    .cp-call-txt { display: flex; flex-direction: column; line-height: 1.2; }
    .cp-call-txt strong { font-size: 14px; font-weight: 600; }
    .cp-call-txt small { font-size: 12px; color: var(--muted); }
    .cp-x { background: none; border: none; font-size: 22px; line-height: 1; cursor: pointer; color: var(--muted); }
    .cp-body {
      flex: 1; overflow-y: auto; overflow-x: hidden; padding: 12px 10px;
      display: flex; flex-direction: column; gap: 2px; background: #fff;
      scrollbar-width: thin; scrollbar-color: #bcc0c4 transparent;
    }
    .cp-row { max-width: 100%; }
    .cp-bubble { overflow: hidden; }
    .cp-body::-webkit-scrollbar { width: 6px; }
    .cp-body::-webkit-scrollbar-track { background: transparent; }
    .cp-body::-webkit-scrollbar-thumb { background: #bcc0c4; border-radius: 3px; }
    .cp-body::-webkit-scrollbar-thumb:hover { background: #9aa0a6; }
    .cp-row { display: flex; margin-bottom: 1px; }
    .cp-row.mine { justify-content: flex-end; }
    /* Un peu plus d'espace quand on change d'interlocuteur */
    .cp-row + .cp-row.mine:not(.mine) { margin-top: 8px; }
    .cp-bubble {
      max-width: 72%; padding: 8px 12px; border-radius: 18px; background: #e4e6eb; color: #050505;
      font-size: 15px; line-height: 1.33; word-break: break-word;
    }
    .cp-row.mine .cp-bubble { background: #0084ff; color: #fff; }
    .cp-bubble.img-only,
    .cp-row.mine .cp-bubble.img-only { background: none; padding: 0; max-width: 100%; overflow: visible; }
    .cp-media { max-width: min(220px, 100%); border-radius: 18px; display: block; cursor: pointer; }
    app-voice-message { display: block; max-width: 100%; }
    .cp-foot { display: flex; align-items: center; gap: 4px; padding: 8px; border-top: 1px solid var(--line); }
    .cp-tool, .cp-send {
      width: 34px; height: 34px; border-radius: 50%; border: none; cursor: pointer; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center; background: none; color: var(--blue);
    }
    .cp-tool:hover { background: var(--hover); }
    .cp-tool.danger { color: #e74c3c; }
    .cp-send { background: none; color: var(--blue); }
    .cp-send:hover:not(:disabled) { background: var(--hover); }
    .cp-send:disabled { color: #BCC0C4; cursor: default; }
    .cp-input {
      flex: 1; min-width: 0; border: none; outline: none; background: var(--hover);
      border-radius: 18px; padding: 8px 12px; font-size: 14px;
    }
    .cp-rec { flex: 1; display: flex; align-items: center; gap: 8px; font-size: 13px; color: var(--ink);
      background: var(--hover); border-radius: 18px; padding: 8px 12px; }
    .cp-dot { width: 9px; height: 9px; border-radius: 50%; background: #e74c3c; animation: cp-blink 1s steps(2,start) infinite; }
    @keyframes cp-blink { 50% { opacity: .2; } }
    @media (max-width: 520px) { .cp { width: 92vw; } }
  `]
})
export class ChatPopupComponent implements OnInit, OnDestroy {
  @Input({ required: true }) chat!: OpenChat;
  @Output() closed = new EventEmitter<void>();
  @ViewChild('scroll') scrollEl?: ElementRef<HTMLElement>;

  private api = inject(ApiService);
  private auth = inject(AuthService);
  private rt = inject(RealtimeService);
  calls = inject(CallService);
  presence = inject(PresenceService);
  private injector = inject(Injector);
  blocked = false;
  hasMore = false;
  loadingOlder = false;

  call(kind: CallKind) {
    this.calls.start({ conversationId: this.chat.convId, name: this.chat.name, avatarUrl: this.chat.avatarUrl }, kind);
  }

  callInfo(m: Message) { return describeCall(m, this.myId); }

  messages: Message[] = [];
  draft = '';
  sending = false;
  minimized = false;
  myId = '';
  private sub?: Subscription;

  // Enregistrement vocal
  recording = false;
  recSeconds = 0;
  private mediaRecorder?: MediaRecorder;
  private chunks: Blob[] = [];
  private recTimer?: any;
  private recStream?: MediaStream;
  get recLabel() { const m = Math.floor(this.recSeconds / 60), s = this.recSeconds % 60; return `${m}:${s.toString().padStart(2, '0')}`; }

  private static readonly VIDEO_RE = /\.(mp4|mov|m4v)(\?.*)?$/i;
  private static readonly AUDIO_RE = /\.(mp3|m4a|wav|aac|oga)(\?.*)?$/i;

  ngOnInit() {
    this.myId = this.auth.userId || '';
    this.rt.joinConversation(this.chat.convId)?.catch(() => {});
    this.presence.track([this.chat.otherId]);
    this.api.messages(this.chat.convId, undefined, PAGE).subscribe(m => {
      this.messages = m;
      this.hasMore = m.length === PAGE;
      this.scrollDown();
    });
    this.sub = this.rt.message$.subscribe(m => {
      if (m.conversationId === this.chat.convId) { this.addMessage(m); this.scrollDown(); }
    });
  }
  ngOnDestroy() {
    this.sub?.unsubscribe();
    if (this.recording) this.cancelRec();
    this.rt.leaveConversation(this.chat.convId)?.catch(() => {});
  }

  attType(m: Message): 'image' | 'video' | 'audio' | 'location' | 'call' | 'post' | 'job' {
    if (m.attachmentType === 'call' || m.attachmentType === 'post' || m.attachmentType === 'job') return m.attachmentType;
    if (m.attachmentType === 'audio' || m.attachmentType === 'video' || m.attachmentType === 'image' || m.attachmentType === 'location') return m.attachmentType;
    const u = m.attachmentUrl || '';
    if (ChatPopupComponent.AUDIO_RE.test(u)) return 'audio';
    if (ChatPopupComponent.VIDEO_RE.test(u)) return 'video';
    return 'image';
  }

  private addMessage(m: Message) {
    if (!this.messages.some(x => x.id === m.id)) this.messages = [...this.messages, m];
  }

  /** Historique plus ancien en remontant. */
  onScroll() {
    const el = this.scrollEl?.nativeElement;
    if (!el || !this.hasMore || this.loadingOlder || el.scrollTop > 60 || !this.messages.length) return;
    this.loadingOlder = true;
    const prevHeight = el.scrollHeight, prevTop = el.scrollTop;
    this.api.messages(this.chat.convId, this.messages[0].id, PAGE).subscribe({
      next: older => {
        this.messages = [...older.filter(o => !this.messages.some(x => x.id === o.id)), ...this.messages];
        this.hasMore = older.length === PAGE;
        this.loadingOlder = false;
        afterNextRender(() => el.scrollTop = el.scrollHeight - prevHeight + prevTop, { injector: this.injector });
      },
      error: () => this.loadingOlder = false
    });
  }

  locLink(coords: string) {
    const [lat, lng] = coords.split(',');
    return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
  }

  private onSendError(e: any) {
    if (e?.status === 403) this.blocked = true;
  }
  private scrollDown() {
    afterNextRender(() => { const el = this.scrollEl?.nativeElement; if (el) el.scrollTop = el.scrollHeight; }, { injector: this.injector });
  }

  send() {
    const body = this.draft.trim();
    if (!body) return;
    this.draft = '';
    this.api.sendMessage(this.chat.convId, body).subscribe({
      next: m => { this.addMessage(m); this.scrollDown(); },
      error: e => { this.draft = body; this.onSendError(e); }
    });
  }

  onFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || this.sending) return;
    const type = file.type.startsWith('video/') ? 'video' : 'image';
    this.sending = true;
    this.api.uploadFiles([file]).subscribe({
      next: res => this.api.sendMessage(this.chat.convId, '', res.urls[0], type).subscribe({
        next: m => { this.addMessage(m); this.scrollDown(); this.sending = false; },
        error: () => this.sending = false
      }),
      error: () => this.sending = false
    });
  }

  open(url: string) { window.open(url, '_blank'); }

  async startRec() {
    if (this.sending || this.recording) return;
    if (!navigator.mediaDevices) { alert(t('Micro indisponible.')); return; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.recStream = stream;
      this.chunks = [];
      const mr = new MediaRecorder(stream);
      this.mediaRecorder = mr;
      mr.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data); };
      mr.start();
      this.recording = true;
      this.recSeconds = 0;
      this.recTimer = setInterval(() => this.recSeconds++, 1000);
    } catch { alert(t('Micro indisponible ou refusé.')); }
  }
  cancelRec() {
    const mr = this.mediaRecorder;
    if (mr && this.recording) { mr.onstop = null; try { mr.stop(); } catch {} }
    this.recording = false; this.chunks = []; this.stopStream();
  }
  stopAndSend() {
    const mr = this.mediaRecorder;
    if (!mr || !this.recording) return;
    mr.onstop = () => {
      this.stopStream(); this.recording = false;
      const type = mr.mimeType || 'audio/webm';
      const blob = new Blob(this.chunks, { type }); this.chunks = [];
      if (!blob.size) return;
      const ext = type.includes('ogg') ? 'ogg' : 'webm';
      const file = new File([blob], `voice-${Date.now()}.${ext}`, { type });
      this.sending = true;
      this.api.uploadFiles([file]).subscribe({
        next: res => this.api.sendMessage(this.chat.convId, '', res.urls[0], 'audio').subscribe({
          next: m => { this.addMessage(m); this.scrollDown(); this.sending = false; },
          error: () => this.sending = false
        }),
        error: () => this.sending = false
      });
    };
    try { mr.stop(); } catch { this.recording = false; this.stopStream(); }
  }
  private stopStream() {
    this.recStream?.getTracks().forEach(t => t.stop());
    this.recStream = undefined; clearInterval(this.recTimer);
  }

  initials(name: string) { return (name || '?').split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase(); }
}
