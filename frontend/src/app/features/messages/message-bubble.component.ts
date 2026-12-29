import { Component, EventEmitter, Input, Output, inject } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Message } from '../../core/models/models';
import { CallKind, CallService } from '../../core/services/call.service';
import { IconComponent } from '../../shared/icon.component';
import { StaticMapComponent } from '../../shared/static-map.component';
import { PostLinkCardComponent } from '../feed/post-link-card.component';
import { JobLinkCardComponent } from '../jobs/job-link-card.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { VoiceMessageComponent } from './voice-message.component';
import { attachmentKind, mapLink } from './attachments';
import { describeCall } from './call-log';

/** Un message de la discussion : texte, photo, vidéo, vocal, position, appel, publication ou demande partagée. */
@Component({
  selector: 'app-message-bubble',
  standalone: true,
  imports: [DatePipe, VoiceMessageComponent, IconComponent, PostLinkCardComponent, JobLinkCardComponent, StaticMapComponent, I18N],
  template: `
    <div class="m-bubble" [class.img-only]="message.attachmentUrl && !message.body" [class.call]="kind === 'call'">
      @if (message.attachmentUrl) {
        @switch (kind) {
          @case ('call') {
            @let ci = callInfo();
            <button class="m-call" [class.missed]="ci.missedForMe" (click)="call.emit(ci.kind)" [disabled]="calls.active()"
                    [attr.aria-label]="'{title} — rappeler' | t: { title: ci.title }">
              <span class="m-call-ic"><app-icon [name]="ci.kind === 'video' ? 'video' : 'phone'" [size]="20" /></span>
              <span class="m-call-txt"><strong>{{ ci.title }}</strong><small>{{ ci.sub }}</small></span>
            </button>
          }
          @case ('audio') {
            <app-voice-message [src]="message.attachmentUrl!" [mine]="message.senderId === myId"></app-voice-message>
          }
          @case ('video') {
            <video class="m-img" [src]="message.attachmentUrl" controls preload="metadata"></video>
          }
          @case ('post') {
            <app-post-link-card [postId]="message.attachmentUrl!" />
          }
          @case ('job') {
            <app-job-link-card [jobId]="message.attachmentUrl!" />
          }
          @case ('location') {
            <div class="m-loc">
              <a class="m-loc-map" [href]="mapLink(message.attachmentUrl!)" target="_blank" rel="noopener"
                 [attr.aria-label]="'Ouvrir la position sur OpenStreetMap' | t">
                <app-static-map [coords]="message.attachmentUrl!" />
              </a>
              <a class="m-loc-link" [href]="mapLink(message.attachmentUrl!)" target="_blank" rel="noopener">
                <app-icon name="place" [size]="16" /> {{ 'Voir la position' | t }}
              </a>
            </div>
          }
          @default {
            <img class="m-img" loading="lazy" decoding="async" [src]="message.attachmentUrl" alt=""
                 (click)="openImage.emit(message.attachmentUrl!)" />
          }
        }
      }
      @if (message.body && kind !== 'call') { <span class="m-text" dir="auto">{{ message.body }}</span> }
      <span class="m-bubble-time">{{ message.sentAt | date:'HH:mm' }}</span>
    </div>
  `,
  styles: [`
    /* Journal d'appel */
    :host .m-bubble.call, :host(.mine) .m-bubble.call { background: #E4E6EB; color: var(--ink); padding: 0; }
    .m-call {
      display: flex; align-items: center; gap: 10px; padding-block: 10px 4px; padding-inline: 10px 14px; border: none; background: none;
      cursor: pointer; text-align: start; color: inherit; font: inherit; min-width: 190px;
    }
    .m-call:disabled { cursor: default; }
    .m-call-ic {
      width: 36px; height: 36px; border-radius: 50%; background: #CED0D4; color: var(--ink); flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .m-call.missed .m-call-ic { background: #E41E3F; color: #fff; }
    .m-call-txt { display: flex; flex-direction: column; line-height: 1.25; }
    .m-call-txt strong { font-size: 15px; font-weight: 600; }
    .m-call-txt small { font-size: 13px; color: var(--muted); }
    .m-bubble.call .m-bubble-time { padding: 0 12px 6px; color: var(--muted); opacity: 1; }
    .m-bubble {
      max-width: 65%; padding: 8px 12px; border-radius: 18px;
      background: #E4E6EB; color: var(--ink); font-size: 15px; position: relative; word-break: break-word;
    }
    :host(.mine) .m-bubble { background: #0A7CFF; color: #fff; }
    .m-bubble-time {
      display: block; font-size: 11px; opacity: .65; margin-top: 2px; text-align: end;
    }
    .m-text { display: block; }
    .m-img {
      display: block; max-width: 100%; width: 240px; border-radius: 14px;
      cursor: pointer; object-fit: cover;
    }
    /* Bulle ne contenant qu'une image : pas de fond ni padding */
    .m-bubble.img-only { background: none !important; box-shadow: none; padding: 0; }
    .m-bubble.img-only .m-bubble-time { color: var(--muted); opacity: .9; }
    .m-bubble:not(.img-only) .m-img { margin-bottom: 6px; }

    .m-loc { width: 260px; max-width: 100%; border-radius: 14px; overflow: hidden; border: 1px solid var(--line); background: #fff; }
    .m-loc-map { display: block; width: 100%; height: 160px; }
    .m-loc-link {
      display: flex; align-items: center; gap: 6px; padding: 8px 12px; font-size: 13px; font-weight: 600; color: var(--blue);
      background: #fff;
    }
    .m-loc-link:hover { background: var(--hover); text-decoration: none; }
  `]
})
export class MessageBubbleComponent {
  @Input({ required: true }) message!: Message;
  @Input() myId = '';
  @Output() openImage = new EventEmitter<string>();
  @Output() call = new EventEmitter<CallKind>();

  calls = inject(CallService);
  mapLink = mapLink;
  get kind() { return attachmentKind(this.message); }
  /** Lecture d'un message « appel » : AttachmentUrl = "{audio|video}|{secondes|missed}". */
  callInfo() { return describeCall(this.message, this.myId); }
}
