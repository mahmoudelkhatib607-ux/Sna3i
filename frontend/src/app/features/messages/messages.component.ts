import { Component, ElementRef, HostListener, Injector, OnDestroy, OnInit, ViewChild, afterNextRender, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { DatePipe } from '@angular/common';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { CallKind, CallService } from '../../core/services/call.service';
import { Conversation, Message, Quote } from '../../core/models/models';
import { VoiceMessageComponent } from './voice-message.component';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { describeCall } from './call-log';
import { PresenceService } from '../../core/services/presence.service';
import { PostLinkCardComponent } from '../feed/post-link-card.component';
import { DialogService } from '../../shared/dialogs.component';
import { RouterLink } from '@angular/router';
import { QuoteCardComponent } from './quote-card.component';
import { QuoteBuilderComponent } from './quote-builder.component';
import { JobLinkCardComponent } from '../jobs/job-link-card.component';
import { StaticMapComponent } from '../../shared/static-map.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

/** Taille d'une page d'historique. */
const PAGE = 50;

@Component({
  selector: 'app-messages',
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, VoiceMessageComponent, IconComponent, AvatarComponent, PostLinkCardComponent,
    QuoteCardComponent, QuoteBuilderComponent, JobLinkCardComponent, StaticMapComponent, I18N],
  template: `
  <div class="messenger">
    <aside class="m-list">
      <div class="m-list-head">
        <h2>{{ 'Discussions' | t }}</h2>
        <div class="m-search">
          <app-icon name="search" [size]="16" />
          <input class="pill-input" [(ngModel)]="convFilter" [placeholder]="'Rechercher dans les messages' | t" dir="auto" />
        </div>
      </div>
      <div class="m-list-scroll">
        @for (c of filteredConversations; track c.id) {
          <div class="m-conv" [class.active]="c.id===activeId" (click)="open(c.id)">
            <app-avatar [name]="c.otherUserName" [src]="c.otherUserAvatarUrl" [size]="56"
                        [online]="!c.isBlocked && presence.isOnline(c.otherUserId)" [recent]="c.isBlocked ? null : presence.recent(c.otherUserId)" />
            <div class="m-conv-body">
              <div class="m-conv-name" [class.unread]="c.unreadCount>0">{{ c.otherUserName }}</div>
              <div class="m-preview" [class.unread]="c.unreadCount>0">
                <span class="m-preview-text" dir="auto">{{ preview(c.lastMessage) }}</span>
                <span class="m-time">· {{ c.lastMessageAt | date:'HH:mm' }}</span>
              </div>
            </div>
            @if (c.unreadCount > 0) { <span class="m-badge"></span> }
          </div>
        }
        @if (!filteredConversations.length) {
          <div class="m-list-empty">
            <app-icon name="chat" [size]="36" />
            <p>{{ (convFilter ? 'Aucune discussion trouvée' : 'Aucune discussion pour le moment') | t }}</p>
          </div>
        }
      </div>
    </aside>

    <section class="m-thread">
      @if (!activeId) {
        <div class="m-empty">
          <div class="m-empty-icon"><app-icon name="chat" [size]="48" /></div>
          <h3>{{ 'Vos messages' | t }}</h3>
          <p class="muted">{{ 'Sélectionnez une discussion ou contactez un artisan depuis son profil.' | t }}</p>
        </div>
      } @else {
        <header class="m-thread-head">
          <app-avatar [name]="activeName" [src]="activeAvatar" [size]="40" [online]="!activeBlocked && presence.isOnline(activeOtherId)" />
          <div class="m-thread-id">
            <strong>{{ activeName }}</strong>
            <span class="small" [style.color]="typing ? 'var(--blue)' : 'var(--muted)'">{{ typing ? ('écrit…' | t) : (activeBlocked ? '' : presence.label(activeOtherId)) }}</span>
          </div>
          <div class="m-head-actions" (click)="$event.stopPropagation()">
            <button class="m-head-btn" (click)="startCall('audio')" [disabled]="calls.active() || activeBlocked" [attr.data-tip]="'Appel vocal' | t" [attr.aria-label]="'Lancer un appel vocal' | t">
              <app-icon name="phone" [size]="22" />
            </button>
            <button class="m-head-btn" (click)="startCall('video')" [disabled]="calls.active() || activeBlocked" [attr.data-tip]="'Appel vidéo' | t" [attr.aria-label]="'Lancer un appel vidéo' | t">
              <app-icon name="video" [size]="24" />
            </button>
            <button class="m-head-btn" (click)="threadMenu = !threadMenu" [attr.data-tip]="'Plus d’options' | t" [attr.aria-label]="'Plus d’options' | t">
              <app-icon name="more" [size]="22" />
            </button>
            @if (threadMenu) {
              <div class="menu-pop m-thread-menu">
                <button class="menu-item" (click)="reportUser()"><app-icon name="flag" [size]="20" /> {{ 'Signaler {name}' | t: { name: activeName } }}</button>
                @if (!activeBlocked) {
                  <button class="menu-item" (click)="blockUser()"><app-icon name="block" [size]="20" /> {{ 'Bloquer {name}' | t: { name: activeName } }}</button>
                } @else {
                  <a class="menu-item" routerLink="/parametres/blocages"><app-icon name="block" [size]="20" /> {{ 'Personnes bloquées' | t }}</a>
                }
              </div>
            }
          </div>
        </header>

        <div class="m-scroll" #scroll (scroll)="onScroll()">
         <div class="m-inner" #inner>
          @if (loadingOlder) {
            <div class="m-older"><span class="m-spinner"></span></div>
          } @else if (!hasMore && !loadingThread) {
            <div class="m-start">
              <app-avatar [name]="activeName" [src]="activeAvatar" [size]="64" />
              <strong>{{ activeName }}</strong>
              <span class="muted small">{{ 'Début de votre conversation sur YedPro' | t }}</span>
            </div>
          }
          @for (item of timeline; track item.key) {
            @if (item.kind === 'msg') {
              <div class="m-row" [class.mine]="item.msg!.senderId === myId">
                <div class="m-bubble" [class.img-only]="item.msg!.attachmentUrl && !item.msg!.body" [class.call]="attType(item.msg!) === 'call'">
                  @if (item.msg!.attachmentUrl) {
                    @switch (attType(item.msg!)) {
                      @case ('call') {
                        @let ci = callInfo(item.msg!);
                        <button class="m-call" [class.missed]="ci.missedForMe" (click)="startCall(ci.kind)" [disabled]="calls.active()"
                                [attr.aria-label]="'{title} — rappeler' | t: { title: ci.title }">
                          <span class="m-call-ic"><app-icon [name]="ci.kind === 'video' ? 'video' : 'phone'" [size]="20" /></span>
                          <span class="m-call-txt"><strong>{{ ci.title }}</strong><small>{{ ci.sub }}</small></span>
                        </button>
                      }
                      @case ('audio') {
                        <app-voice-message [src]="item.msg!.attachmentUrl!" [mine]="item.msg!.senderId === myId"></app-voice-message>
                      }
                      @case ('video') {
                        <video class="m-img" [src]="item.msg!.attachmentUrl" controls preload="metadata"></video>
                      }
                      @case ('post') {
                        <app-post-link-card [postId]="item.msg!.attachmentUrl!" />
                      }
                      @case ('job') {
                        <app-job-link-card [jobId]="item.msg!.attachmentUrl!" />
                      }
                      @case ('location') {
                        <div class="m-loc">
                          <a class="m-loc-map" [href]="locLink(item.msg!.attachmentUrl!)" target="_blank" rel="noopener"
                             [attr.aria-label]="'Ouvrir la position sur OpenStreetMap' | t">
                            <app-static-map [coords]="item.msg!.attachmentUrl!" />
                          </a>
                          <a class="m-loc-link" [href]="locLink(item.msg!.attachmentUrl!)" target="_blank" rel="noopener">
                            <app-icon name="place" [size]="16" /> {{ 'Voir la position' | t }}
                          </a>
                        </div>
                      }
                      @default {
                        <img class="m-img" [src]="item.msg!.attachmentUrl" alt=""
                             (click)="openImage(item.msg!.attachmentUrl!)" />
                      }
                    }
                  }
                  @if (item.msg!.body && attType(item.msg!) !== 'call') { <span class="m-text" dir="auto">{{ item.msg!.body }}</span> }
                  <span class="m-bubble-time">{{ item.msg!.sentAt | date:'HH:mm' }}</span>
                </div>
              </div>
            } @else {
              <app-quote-card [quote]="item.quote!" [iAmArtisan]="isArtisan" />
            }
          }
         </div>
        </div>

        @if (isArtisan && composingQuote && activeId && !activeBlocked) {
          <app-quote-builder [conversationId]="activeId" (created)="quoteCreated($event)" (cancel)="composingQuote = false" />
        }

        @if (activeBlocked) {
          <footer class="m-blocked">
            <strong>{{ 'Vous ne pouvez pas répondre à cette conversation.' | t }}</strong>
            <span class="muted small">{{ 'L’un de vous a bloqué l’autre. Les messages et les appels sont désactivés.' | t }}</span>
            <a routerLink="/parametres/blocages" class="small">{{ 'Gérer les personnes bloquées' | t }}</a>
          </footer>
        } @else {
        <footer class="m-composer">
          @if (recording) {
            <button class="m-tool m-rec-cancel" (click)="cancelRecording()" [title]="'Annuler' | t"><app-icon name="close" [size]="22" /></button>
            <div class="m-rec-bar"><span class="m-rec-dot"></span> {{ 'Enregistrement… {time}' | t: { time: recLabel } }}</div>
            <button class="m-send" (click)="stopAndSend()" [title]="'Envoyer' | t"><app-icon name="send" [size]="20" class="rtl-flip" /></button>
          } @else {
            @if (isArtisan && !composingQuote) {
              <button class="m-tool m-quotebtn" (click)="composingQuote=true" [title]="'Créer un devis' | t"><app-icon name="quote" [size]="22" /></button>
            }
            <label class="m-tool m-photo" [title]="'Envoyer une image ou une vidéo' | t" [class.disabled]="sendingImage">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor">
                <path d="M19 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2zm0 15.6L14.7 13 11 17.2l-2.6-2.6L5.4 19H5V5h14v13.6z"/>
                <circle cx="8.5" cy="9" r="1.6"/>
              </svg>
              <input type="file" accept="image/*,video/*" hidden (change)="onImageSelected($event)" [disabled]="sendingImage" />
            </label>
            <button class="m-tool m-mic" (click)="startRecording()" [title]="'Message vocal' | t" [class.disabled]="sendingImage">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3z"/>
                <path d="M19 11a1 1 0 0 0-2 0 5 5 0 0 1-10 0 1 1 0 0 0-2 0 7 7 0 0 0 6 6.92V21a1 1 0 0 0 2 0v-3.08A7 7 0 0 0 19 11z"/>
              </svg>
            </button>
            <button class="m-tool m-locbtn" (click)="shareLocation()" [title]="'Partager ma position' | t" [class.disabled]="sendingImage">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
                <path d="M12 2a7 7 0 0 0-7 7c0 5 7 13 7 13s7-8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z"/>
              </svg>
            </button>
            <input [(ngModel)]="draft" (ngModelChange)="onTyping()" (keyup.enter)="send()" dir="auto"
                   [placeholder]="sendingImage ? ('Envoi du média…' | t) : 'Aa'" />
            <button class="m-send" (click)="send()" [disabled]="!draft.trim()" [attr.aria-label]="'Envoyer' | t"><app-icon name="send" [size]="20" class="rtl-flip" /></button>
          }
        </footer>
        }
      }
    </section>
  </div>

  @if (lightboxUrl) {
    <div class="m-lightbox" (click)="lightboxUrl=null">
      <button class="m-lb-close" (click)="lightboxUrl=null" [attr.aria-label]="'Fermer' | t">×</button>
      <img [src]="lightboxUrl" alt="" (click)="$event.stopPropagation()" />
    </div>
  }
  `,
  styles: [`
    .messenger {
      display: grid; grid-template-columns: 360px 1fr;
      height: calc(100vh - var(--topbar-h)); background: #fff;
    }
    .m-list { border-inline-end: 1px solid var(--line-soft); background: #fff; display: flex; flex-direction: column; min-height: 0; }
    .m-list-head { padding: 12px 16px 8px; }
    .m-list-head h2 { margin: 0 0 12px; font-size: 24px; font-weight: 700; }
    .m-search { display: flex; align-items: center; gap: 6px; padding-inline-start: 12px; background: var(--bg); border-radius: 20px; color: var(--placeholder); }
    .m-search input { padding-inline-start: 0; }
    .m-list-scroll { flex: 1; overflow-y: auto; padding: 0 8px 8px; }
    .m-list-empty { text-align: center; color: var(--muted); padding: 32px 16px; }
    .m-list-empty p { margin: 8px 0 0; font-weight: 600; }
    .m-conv {
      display: flex; align-items: center; gap: 12px; padding: 8px; cursor: pointer; border-radius: 8px;
    }
    .m-conv:hover { background: var(--hover); }
    .m-conv.active { background: var(--blue-soft); }
    .m-conv-body { flex: 1; min-width: 0; }
    .m-conv-name { font-size: 15px; font-weight: 500; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .m-conv-name.unread { font-weight: 700; }
    .m-preview { display: flex; gap: 4px; font-size: 13px; color: var(--muted); margin-top: 2px; }
    .m-preview-text { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-width: 0; }
    .m-preview.unread { color: var(--blue); font-weight: 700; }
    .m-time { flex-shrink: 0; }
    .m-badge { width: 12px; height: 12px; border-radius: 50%; background: var(--blue); flex-shrink: 0; }

    .m-thread { display: flex; flex-direction: column; min-height: 0; background: #fff; }
    .m-thread-head {
      display: flex; align-items: center; gap: 10px; padding: 8px 16px; min-height: 60px;
      box-shadow: 0 1px 2px rgba(0,0,0,.1); z-index: 1;
    }
    .m-thread-id { display: flex; flex-direction: column; line-height: 1.25; flex: 1; min-width: 0; }
    .m-head-actions { display: flex; align-items: center; gap: 4px; }
    .m-head-btn {
      width: 40px; height: 40px; border-radius: 50%; border: none; background: none; cursor: pointer;
      color: var(--blue); display: inline-flex; align-items: center; justify-content: center;
    }
    .m-head-btn:hover:not(:disabled) { background: var(--hover); }
    .m-head-btn:disabled { color: #BCC0C4; cursor: default; }
    /* Journal d'appel */
    .m-bubble.call, .m-row.mine .m-bubble.call { background: #E4E6EB; color: var(--ink); padding: 0; }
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
    .m-thread-id strong { font-size: 15px; }
    .m-empty {
      flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 24px; text-align: center;
    }
    .m-empty h3 { margin: 12px 0 4px; font-size: 20px; }
    .m-empty-icon {
      width: 96px; height: 96px; border-radius: 50%; background: var(--btn-gray); color: var(--muted);
      display: flex; align-items: center; justify-content: center;
    }
    .m-scroll { flex: 1; overflow-y: auto; padding: 16px; background: #fff; }
    .m-inner { display: flex; flex-direction: column; gap: 2px; }
    .m-older { display: flex; justify-content: center; padding: 8px 0 12px; }
    .m-spinner { width: 22px; height: 22px; border-radius: 50%; border: 3px solid var(--line-soft); border-top-color: var(--blue); animation: m-spin .8s linear infinite; }
    @keyframes m-spin { to { transform: rotate(360deg); } }
    .m-start { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 16px 0 24px; text-align: center; }
    .m-start strong { font-size: 17px; margin-top: 6px; }
    .m-blocked { display: flex; flex-direction: column; align-items: center; gap: 4px; padding: 14px 16px; border-top: 1px solid var(--line-soft); text-align: center; }
    .m-head-actions { position: relative; }
    .m-thread-menu { inset-inline-end: 0; top: 44px; min-width: 260px; z-index: 30; }
    .m-thread-menu .menu-item app-icon { color: var(--ink); }
    .m-row { display: flex; }
    .m-row.mine { justify-content: flex-end; }
    .m-row + .m-row:not(.mine), .m-row.mine + .m-row.mine { margin-top: 0; }
    .m-bubble {
      max-width: 65%; padding: 8px 12px; border-radius: 18px;
      background: #E4E6EB; color: var(--ink); font-size: 15px; position: relative; word-break: break-word;
    }
    .m-row.mine .m-bubble { background: #0A7CFF; color: #fff; }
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

    .m-lightbox {
      position: fixed; inset: 0; z-index: 1200; background: rgba(0,0,0,.9);
      display: flex; align-items: center; justify-content: center; padding: 24px;
    }
    .m-lightbox img { max-width: 92vw; max-height: 92vh; object-fit: contain; border-radius: 8px; }
    .m-lb-close {
      position: absolute; top: 16px; inset-inline-end: 20px; background: rgba(255,255,255,.15); border: none;
      color: #fff; width: 44px; height: 44px; border-radius: 50%; font-size: 26px; cursor: pointer;
    }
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
    .m-loc { width: 260px; max-width: 100%; border-radius: 14px; overflow: hidden; border: 1px solid var(--line); background: #fff; }
    .m-loc-map { display: block; width: 100%; height: 160px; }
    .m-loc-link {
      display: flex; align-items: center; gap: 6px; padding: 8px 12px; font-size: 13px; font-weight: 600; color: var(--blue);
      background: #fff;
    }
    .m-loc-link:hover { background: var(--hover); text-decoration: none; }
    .m-audio { width: 240px; max-width: 100%; height: 40px; }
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

    @media (max-width: 768px) {
      .messenger { grid-template-columns: 1fr; }
      .m-list { display: none; }
      .m-list:has(+ .m-thread .m-empty), .messenger:not(:has(.m-thread-head)) .m-list { display: flex; }
    }
  `]
})
export class MessagesComponent implements OnInit, OnDestroy {
  conversations: Conversation[] = [];
  messages: Message[] = [];
  quotes: Quote[] = [];
  activeId: string | null = null;
  activeName = '';
  activeAvatar: string | null = null;
  convFilter = '';
  draft = '';
  typing = false;
  sendingImage = false;
  lightboxUrl: string | null = null;
  composingQuote = false;
  threadMenu = false;
  activeOtherId = '';
  hasMore = false;
  loadingOlder = false;
  loadingThread = false;
  @ViewChild('scroll') scrollEl?: ElementRef<HTMLElement>;
  /** Contenu de la discussion : observé pour rester collé en bas quand une image ou un aperçu se charge. */
  @ViewChild('inner') set innerEl(ref: ElementRef<HTMLElement> | undefined) {
    this.resizeObs?.disconnect();
    if (!ref) return;
    this.resizeObs = new ResizeObserver(() => {
      const el = this.scrollEl?.nativeElement;
      if (el && this.stick) el.scrollTop = el.scrollHeight;
    });
    this.resizeObs.observe(ref.nativeElement);
  }
  private resizeObs?: ResizeObserver;
  /** Vrai tant que l'utilisateur est en bas de la discussion. */
  private stick = true;
  presence = inject(PresenceService);
  private dialogs = inject(DialogService);
  private injector = inject(Injector);

  // Enregistrement vocal
  recording = false;
  recSeconds = 0;
  private mediaRecorder?: MediaRecorder;
  private chunks: Blob[] = [];
  private recTimer?: any;
  private recStream?: MediaStream;
  get recLabel() {
    const m = Math.floor(this.recSeconds / 60), s = this.recSeconds % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }
  myId = '';
  private sub?: Subscription;
  private typingTimer?: any;

  private api = inject(ApiService);
  private auth = inject(AuthService);
  private rt = inject(RealtimeService);
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  calls = inject(CallService);

  /** Appeler l'interlocuteur de la discussion ouverte. */
  startCall(kind: CallKind) {
    if (!this.activeId) return;
    this.calls.start({ conversationId: this.activeId, name: this.activeName, avatarUrl: this.activeAvatar }, kind);
  }

  /** Lecture d'un message « appel » : AttachmentUrl = "{audio|video}|{secondes|missed}". */
  callInfo(m: Message) {
    return describeCall(m, this.myId);
  }

  /**
   * Aperçu du dernier message dans la liste. Les aperçus de pièces jointes générés par le serveur
   * (« 🎤 Message vocal »…) sont traduits ; le texte écrit par les utilisateurs ne l'est jamais.
   */
  preview(last: string | null | undefined): string {
    if (!last) return t('Nouvelle conversation');
    switch (last) {
      case '🎤 Message vocal': return t('🎤 Message vocal');
      case '🎬 Vidéo': return t('🎬 Vidéo');
      case '📍 Position': return t('📍 Position');
      case '🔗 Publication partagée': return t('🔗 Publication partagée');
      case '📋 Demande de travaux': return t('📋 Demande de travaux');
      case '📷 Photo': return t('📷 Photo');
      default: return last;
    }
  }

  /** Discussions filtrées par la recherche de la colonne gauche. */
  get filteredConversations(): Conversation[] {
    const f = this.convFilter.trim().toLowerCase();
    return f ? this.conversations.filter(c => c.otherUserName.toLowerCase().includes(f)) : this.conversations;
  }

  /** Je suis l'artisan de la discussion ouverte (crée les devis, fait avancer les travaux). */
  get isArtisan() {
    const c = this.conversations.find(x => x.id === this.activeId);
    return c ? !!c.iAmArtisan : false;
  }

  get activeBlocked() { return !!this.conversations.find(c => c.id === this.activeId)?.isBlocked; }

  get timeline(): { kind: 'msg' | 'quote'; key: string; msg?: Message; quote?: Quote }[] {
    const items: { kind: 'msg' | 'quote'; key: string; msg?: Message; quote?: Quote; at: number }[] = [];
    for (const m of this.messages) items.push({ kind: 'msg', key: 'm'+m.id, msg: m, at: new Date(m.sentAt).getTime() });
    // Devis plus anciens que l'historique chargé : affichés quand on remonte jusqu'à eux.
    const oldest = this.hasMore && this.messages.length ? new Date(this.messages[0].sentAt).getTime() : -Infinity;
    for (const q of this.quotes.filter(x => new Date(x.createdAt).getTime() >= oldest)) items.push({ kind: 'quote', key: 'q'+q.id, quote: q, at: new Date(q.createdAt).getTime() });
    return items.sort((a, b) => a.at - b.at);
  }

  ngOnInit() {
    this.myId = this.auth.userId || '';
    this.api.conversations().subscribe(c => {
      this.setConversations(c);
      const id = this.route.snapshot.paramMap.get('id');
      if (id) this.open(id);
    });
    this.sub = new Subscription();

    // Message temps réel — dédupliqué : l'expéditeur reçoit aussi sa propre diffusion.
    this.sub.add(this.rt.message$.subscribe(m => {
      this.addMessage(m);
      this.api.conversations().subscribe(c => this.setConversations(c));
    }));

    // Nouveau devis temps réel — dédupliqué.
    this.sub.add(this.rt.quote$.subscribe(q => this.addQuote(q)));

    // Changement de statut d'un devis (accepté / refusé).
    this.sub.add(this.rt.quoteUpdated$.subscribe(({ quoteId, status }) => {
      const q = this.quotes.find(x => x.id === quoteId);
      if (q) q.status = status;
    }));

    this.sub.add(this.rt.typing$.subscribe(t => {
      if (t.conversationId === this.activeId && t.userId !== this.myId) {
        this.typing = true;
        clearTimeout(this.typingTimer);
        this.typingTimer = setTimeout(() => this.typing = false, 2000);
      }
    }));
  }
  ngOnDestroy() {
    this.resizeObs?.disconnect();
    this.sub?.unsubscribe();
    if (this.recording) this.cancelRecording();
    if (this.activeId) this.rt.leaveConversation(this.activeId)?.catch(() => {});
  }

  open(id: string) {
    if (this.activeId && this.activeId !== id) {
      this.rt.leaveConversation(this.activeId)?.catch(() => {});
    }
    this.activeId = id;
    this.rt.joinConversation(id)?.catch(() => {});
    this.composingQuote = false;
    const conv = this.conversations.find(c => c.id === id);
    this.activeName = conv?.otherUserName || '';
    this.activeAvatar = conv?.otherUserAvatarUrl || null;
    this.activeOtherId = conv?.otherUserId || '';
    this.threadMenu = false;
    this.messages = [];
    this.hasMore = false;
    this.loadingThread = true;
    this.api.messages(id, undefined, PAGE).subscribe({
      next: m => {
        if (this.activeId !== id) return;
        this.messages = m;
        this.hasMore = m.length === PAGE;
        this.loadingThread = false;
        this.scrollToBottom();
      },
      error: () => this.loadingThread = false
    });
    this.api.quotes(id).subscribe(q => this.quotes = q);
    this.router.navigate(['/messages', id], { replaceUrl: true });
  }

  send() {
    if (!this.activeId || !this.draft.trim()) return;
    const body = this.draft.trim();
    this.draft = '';
    this.api.sendMessage(this.activeId, body).subscribe({
      next: m => {
        this.addMessage(m);
        this.api.conversations().subscribe(c => this.setConversations(c));
      },
      error: e => {
        if (e?.status === 403) {
          this.draft = body;
          this.api.conversations().subscribe(c => this.setConversations(c));
        }
      }
    });
  }

  private setConversations(c: Conversation[]) {
    this.conversations = c;
    this.presence.track(c.map(x => x.otherUserId));
  }

  /** Remonter en haut de la discussion charge les messages plus anciens. */
  onScroll() {
    this.stick = this.nearBottom();
    const el = this.scrollEl?.nativeElement;
    if (!el || !this.hasMore || this.loadingOlder || !this.activeId || el.scrollTop > 120) return;
    const id = this.activeId;
    const first = this.messages[0];
    if (!first) return;
    this.loadingOlder = true;
    this.stick = false;
    const prevHeight = el.scrollHeight;
    const prevTop = el.scrollTop;
    this.api.messages(id, first.id, PAGE).subscribe({
      next: older => {
        if (this.activeId !== id) return;
        this.messages = [...older.filter(o => !this.messages.some(x => x.id === o.id)), ...this.messages];
        this.hasMore = older.length === PAGE;
        this.loadingOlder = false;
        // Garde le message lu à la même place à l'écran (après le rendu des messages ajoutés).
        afterNextRender(() => { el.scrollTop = el.scrollHeight - prevHeight + prevTop; }, { injector: this.injector });
      },
      error: () => this.loadingOlder = false
    });
  }

  private nearBottom() {
    const el = this.scrollEl?.nativeElement;
    return !el || el.scrollHeight - el.scrollTop - el.clientHeight < 160;
  }

  /** Défile tout en bas une fois les messages affichés (le rendu est différé par eventCoalescing). */
  private scrollToBottom() {
    this.stick = true;
    afterNextRender(() => { const el = this.scrollEl?.nativeElement; if (el) el.scrollTop = el.scrollHeight; }, { injector: this.injector });
  }

  @HostListener('document:click')
  closeThreadMenu() { this.threadMenu = false; }

  reportUser() {
    this.threadMenu = false;
    if (this.activeOtherId) this.dialogs.openReport({ type: 1, id: this.activeOtherId, user: { id: this.activeOtherId, name: this.activeName } });
  }

  blockUser() {
    this.threadMenu = false;
    if (!this.activeOtherId) return;
    this.dialogs.confirmBlock({
      id: this.activeOtherId, name: this.activeName,
      onDone: () => this.api.conversations().subscribe(c => this.setConversations(c))
    });
  }

  /** Ajoute un message à la conversation active en évitant les doublons (par id). */
  private addMessage(m: Message) {
    if (m.conversationId === this.activeId && !this.messages.some(x => x.id === m.id)) {
      const stick = m.senderId === this.myId || this.nearBottom();
      this.messages = [...this.messages, m];
      if (stick) this.scrollToBottom();
    }
  }

  onTyping() {
    if (!this.activeId) return;
    this.rt.sendTyping(this.activeId);
  }

  /** Upload l'image puis l'envoie comme message (corps éventuel = texte en cours). */
  onImageSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file || !this.activeId || this.sendingImage) return;
    if (!file.type.startsWith('image/') && !file.type.startsWith('video/')) return;

    const convId = this.activeId;
    const caption = this.draft.trim();
    const type = file.type.startsWith('video/') ? 'video' : 'image';
    this.sendingImage = true;
    this.api.uploadFiles([file]).subscribe({
      next: res => {
        const url = res.urls[0];
        this.api.sendMessage(convId, caption, url, type).subscribe({
          next: m => {
            this.addMessage(m);
            this.draft = '';
            this.api.conversations().subscribe(c => this.conversations = c);
            this.sendingImage = false;
          },
          error: () => this.sendingImage = false
        });
      },
      error: () => this.sendingImage = false
    });
  }

  openImage(url: string) { this.lightboxUrl = url; }

  private static readonly VIDEO_RE = /\.(mp4|mov|m4v)(\?.*)?$/i;
  private static readonly AUDIO_RE = /\.(mp3|m4a|wav|aac|oga)(\?.*)?$/i;
  isVideoUrl(url: string) { return MessagesComponent.VIDEO_RE.test(url); }

  /** Type d'une pièce jointe : priorité au type stocké, sinon déduit de l'URL. */
  attType(m: Message): 'image' | 'video' | 'audio' | 'location' | 'call' | 'post' | 'job' {
    if (m.attachmentType === 'call' || m.attachmentType === 'post' || m.attachmentType === 'job') return m.attachmentType;
    if (m.attachmentType === 'audio' || m.attachmentType === 'video'
        || m.attachmentType === 'image' || m.attachmentType === 'location') {
      return m.attachmentType;
    }
    const url = m.attachmentUrl || '';
    if (MessagesComponent.AUDIO_RE.test(url)) return 'audio';
    if (MessagesComponent.VIDEO_RE.test(url)) return 'video';
    return 'image';
  }

  // --- Partage de position (géolocalisation du navigateur) ---

  shareLocation() {
    if (!this.activeId || this.sendingImage) return;
    if (!navigator.geolocation) { alert(t('Géolocalisation non supportée par ce navigateur.')); return; }
    const convId = this.activeId;
    this.sendingImage = true;
    navigator.geolocation.getCurrentPosition(
      pos => {
        const coords = `${pos.coords.latitude.toFixed(6)},${pos.coords.longitude.toFixed(6)}`;
        this.api.sendMessage(convId, '', coords, 'location').subscribe({
          next: m => {
            this.addMessage(m);
            this.api.conversations().subscribe(c => this.conversations = c);
            this.sendingImage = false;
          },
          error: () => this.sendingImage = false
        });
      },
      () => { this.sendingImage = false; alert(t('Position indisponible ou autorisation refusée.')); },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  }

  locLink(coords: string): string {
    const [lat, lng] = coords.split(',');
    return `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lng}#map=17/${lat}/${lng}`;
  }

  // --- Enregistrement de message vocal ---
  async startRecording() {
    if (!this.activeId || this.sendingImage || this.recording) return;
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
    } catch {
      alert(t('Micro indisponible ou autorisation refusée.'));
    }
  }

  cancelRecording() {
    const mr = this.mediaRecorder;
    if (mr && this.recording) { mr.onstop = null; try { mr.stop(); } catch {} }
    this.recording = false;
    this.chunks = [];
    this.stopRecStream();
  }

  stopAndSend() {
    const mr = this.mediaRecorder;
    if (!mr || !this.recording) return;
    const convId = this.activeId!;
    mr.onstop = () => {
      this.stopRecStream();
      this.recording = false;
      const type = mr.mimeType || 'audio/webm';
      const blob = new Blob(this.chunks, { type });
      this.chunks = [];
      if (!blob.size) return;
      const ext = type.includes('ogg') ? 'ogg' : 'webm';
      const file = new File([blob], `voice-${Date.now()}.${ext}`, { type });
      this.sendingImage = true;
      this.api.uploadFiles([file]).subscribe({
        next: res => {
          this.api.sendMessage(convId, '', res.urls[0], 'audio').subscribe({
            next: m => {
              this.addMessage(m);
              this.api.conversations().subscribe(c => this.conversations = c);
              this.sendingImage = false;
            },
            error: () => this.sendingImage = false
          });
        },
        error: () => this.sendingImage = false
      });
    };
    try { mr.stop(); } catch { this.recording = false; this.stopRecStream(); }
  }

  private stopRecStream() {
    this.recStream?.getTracks().forEach(t => t.stop());
    this.recStream = undefined;
    clearInterval(this.recTimer);
  }

  quoteCreated(q: Quote) {
    this.addQuote(q);
    this.composingQuote = false;
    this.scrollToBottom();
  }

  /** Ajoute un devis à la conversation active en évitant les doublons (par id). */
  private addQuote(q: Quote) {
    if (q.conversationId === this.activeId && !this.quotes.some(x => x.id === q.id)) {
      this.quotes = [...this.quotes, q];
    }
  }
  initials(name: string) {
    return (name || '?').split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();
  }
}
