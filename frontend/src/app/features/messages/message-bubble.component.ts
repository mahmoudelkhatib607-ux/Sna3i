import { Component, EventEmitter, Input, Output, inject, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { Message } from '../../core/models/models';
import { CallKind, CallService } from '../../core/services/call.service';
import { IconComponent } from '../../shared/icon.component';
import { StaticMapComponent } from '../../shared/static-map.component';
import { PostLinkCardComponent } from '../feed/post-link-card.component';
import { JobLinkCardComponent } from '../jobs/job-link-card.component';
import { ListingLinkCardComponent } from '../marketplace/listing-link-card.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { MediaOutboxService } from '../../core/services/media-outbox.service';
import { VoiceMessageComponent } from './voice-message.component';
import { attachmentKind, mapLink } from './attachments';
import { describeCall } from './call-log';

/** Un message de la discussion : texte, photo, vidéo, vocal, position, appel, publication, demande ou annonce. */
@Component({
  selector: 'app-message-bubble',
  imports: [DatePipe, VoiceMessageComponent, IconComponent, PostLinkCardComponent, JobLinkCardComponent, ListingLinkCardComponent, StaticMapComponent, I18N],
  template: `
    <div class="m-bubble" [class.img-only]="message.attachmentUrl && !message.body" [class.call]="kind === 'call'" [class.emoji]="emojiOnly"
         [title]="message.sentAt | date:'EEEE d MMMM, HH:mm'">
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
            <video class="m-img" [src]="outbox.source(message.attachmentUrl!)" controls preload="metadata"></video>
          }
          @case ('post') {
            <app-post-link-card [postId]="message.attachmentUrl!" />
          }
          @case ('job') {
            <app-job-link-card [jobId]="message.attachmentUrl!" />
          }
          @case ('listing') {
            <app-listing-link-card [listingId]="message.attachmentUrl!" />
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
            <img class="m-img" loading="lazy" decoding="async" [src]="outbox.source(message.attachmentUrl!)" alt=""
                 (click)="openImage.emit(message.attachmentUrl!)" />
          }
        }
      }
      @if (message.body && kind !== 'call') { <span class="m-text" dir="auto">{{ message.body }}</span> }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    /* Journal d'appel */
    :host .m-bubble.call, :host(.mine) .m-bubble.call { background: var(--bubble, #E4E6EB); color: var(--ink); padding: 0; }
    .m-call {
      display: flex; align-items: center; gap: 10px; padding-block: 10px; padding-inline: 10px 16px; border: none; background: none;
      cursor: pointer; text-align: start; color: inherit; font: inherit; min-width: 190px;
    }
    .m-call:disabled { cursor: default; }
    .m-call-ic {
      width: 36px; height: 36px; border-radius: 50%; background: rgba(128,128,128,.35); color: var(--ink); flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
    }
    .m-call.missed .m-call-ic { background: #E41E3F; color: #fff; }
    .m-call-txt { display: flex; flex-direction: column; line-height: 1.25; }
    .m-call-txt strong { font-size: 15px; font-weight: 600; }
    .m-call-txt small { font-size: 13px; color: var(--muted); }
    .m-bubble {
      max-width: 65%; padding: 8px 12px; border-radius: 18px;
      background: var(--bubble, #E4E6EB); color: var(--ink); font-size: 15px; line-height: 1.3; position: relative; word-break: break-word;
    }
    :host(.mine) .m-bubble { background: #0A7CFF; color: #fff; }
    /* Suite de messages de la même personne : coins resserrés du côté de l'expéditeur */
    :host(:not(.mine):not(.first)) .m-bubble { border-start-start-radius: 5px; }
    :host(:not(.mine):not(.last)) .m-bubble { border-end-start-radius: 5px; }
    :host(.mine:not(.first)) .m-bubble { border-start-end-radius: 5px; }
    :host(.mine:not(.last)) .m-bubble { border-end-end-radius: 5px; }
    .m-text { display: block; white-space: pre-wrap; }
    .m-bubble.emoji { background: none !important; padding: 2px 0; font-size: 38px; line-height: 1.15; }
    .m-img {
      display: block; max-width: 100%; width: 240px; border-radius: 14px;
      cursor: pointer; object-fit: cover;
    }
    /* Bulle ne contenant qu'une image : pas de fond ni padding */
    .m-bubble.img-only { background: none !important; box-shadow: none; padding: 0; }
    .m-bubble:not(.img-only) .m-img { margin-bottom: 6px; }

    .m-loc { width: 260px; max-width: 100%; border-radius: 14px; overflow: hidden; border: 1px solid var(--line); background: #fff; }
    .m-loc-map { display: block; width: 100%; height: 160px; }
    .m-loc-link {
      display: flex; align-items: center; gap: 6px; padding: 8px 12px; font-size: 13px; font-weight: 600; color: var(--blue);
      background: #fff;
    }
    .m-loc-link:hover { background: var(--hover); text-decoration: none; }
    @media (max-width: 768px) {
      .m-bubble { max-width: 82%; font-size: 16px; padding: 9px 13px; border-radius: 20px; }
      .m-img { max-height: 340px; }
    }
  `]
})
export class MessageBubbleComponent {
  @Input({ required: true }) message!: Message;
  @Input() myId = '';
  @Output() openImage = new EventEmitter<string>();
  @Output() call = new EventEmitter<CallKind>();

  calls = inject(CallService);
  outbox = inject(MediaOutboxService);
  mapLink = mapLink;
  /** Un à trois émojis sans texte : affichés en grand, sans bulle. */
  get emojiOnly() {
    return !this.message.attachmentUrl && /^(?:\p{Extended_Pictographic}[\u{1F3FB}-\u{1F3FF}\uFE0F]*(?:\u200D\p{Extended_Pictographic}\uFE0F?)*|\p{Regional_Indicator}{2}){1,3}$/u.test(this.message.body ?? '');
  }
  get kind() { return attachmentKind(this.message); }
  /** Lecture d'un message « appel » : AttachmentUrl = "{audio|video}|{secondes|missed}". */
  callInfo() { return describeCall(this.message, this.myId); }
}
