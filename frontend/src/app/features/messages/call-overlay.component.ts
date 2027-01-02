import { Component, Directive, ElementRef, Input, OnChanges, ViewChild, computed, effect, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { CallService } from '../../core/services/call.service';
import { ApiService } from '../../core/services/api.service';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';
import { apiError } from '../../core/http/api-error';

/** Attache un MediaStream à un <video>/<audio> (srcObject n'est pas bindable directement). */
@Directive({ selector: 'video[appStream],audio[appStream]', standalone: true })
export class MediaStreamDirective implements OnChanges {
  @Input() appStream: MediaStream | null = null;
  private el = inject<ElementRef<HTMLMediaElement>>(ElementRef);

  ngOnChanges() {
    const el = this.el.nativeElement;
    // Les vidéos d'appel ne jouent jamais le son (la voix passe par <audio>). L'attribut « muted » du gabarit ne suffit
    // pas : posé après la création de l'élément, le navigateur l'ignore, et on s'entendrait soi-même.
    if (el instanceof HTMLVideoElement) el.muted = true;
    if (el.srcObject === this.appStream) return;
    el.srcObject = this.appStream;
    if (this.appStream) el.play().catch(() => { /* lecture auto bloquée : reprise au prochain geste */ });
  }
}

/**
 * Interface des appels audio / vidéo, présente sur toutes les pages :
 * - carte « appel entrant » (Accepter / Refuser) ;
 * - écran d'appel plein écran (vidéo distante, aperçu local, micro, caméra, raccrocher) ;
 * - mode réduit flottant pour continuer à naviguer pendant l'appel.
 */
@Component({
  selector: 'app-call-overlay',
  imports: [AvatarComponent, IconComponent, MediaStreamDirective, I18N],
  template: `
  @if (call.phase() === 'incoming' && call.peer(); as p) {
    <div class="ic-backdrop">
      <div class="ic-card" role="alertdialog" aria-live="assertive" [attr.aria-label]="'Appel entrant de {name}' | t: { name: p.name }">
        <div class="ic-av">
          <span class="ring r1"></span><span class="ring r2"></span>
          <app-avatar [name]="p.name" [src]="p.avatarUrl" [size]="96" />
        </div>
        <h3>{{ p.name }}</h3>
        <p class="ic-kind">
          <app-icon [name]="isVideo() ? 'video' : 'phone'" [size]="16" />
          {{ (isVideo() ? 'Appel vidéo entrant…' : 'Appel vocal entrant…') | t }}
        </p>
        <div class="ic-actions">
          <div class="act">
            <button class="cbtn red" (click)="call.decline()" [attr.aria-label]="'Refuser l’appel' | t"><app-icon name="callEnd" [size]="28" /></button>
            <span>{{ 'Refuser' | t }}</span>
          </div>
          <div class="act">
            <button class="cbtn green shake" (click)="call.accept()" [attr.aria-label]="'Accepter l’appel' | t">
              <app-icon [name]="isVideo() ? 'video' : 'phone'" [size]="28" />
            </button>
            <span>{{ 'Accepter' | t }}</span>
          </div>
        </div>
      </div>
    </div>
  }

  @if (onScreen() && call.peer(); as p) {
    <!-- Son distant : toujours via <audio>, même en vidéo (la vidéo est muette). -->
    <audio [appStream]="call.remoteStream()" autoplay></audio>

    @if (mini()) {
      <div class="mini" [class.has-video]="remoteVisible()">
        @if (remoteVisible()) {
          <video class="mini-video" [appStream]="call.remoteStream()" autoplay playsinline muted (click)="minimized.set(false)"></video>
        }
        <div class="mini-bar">
          <app-avatar [name]="p.name" [src]="p.avatarUrl" [size]="36" />
          <div class="mini-id">
            <strong>{{ p.name }}</strong>
            <small>{{ status() }}</small>
          </div>
          <button class="sbtn" [class.off]="!call.micOn()" (click)="call.toggleMic()" [attr.aria-label]="(call.micOn() ? 'Couper le micro' : 'Activer le micro') | t">
            <app-icon [name]="call.micOn() ? 'mic' : 'micOff'" [size]="18" />
          </button>
          <button class="sbtn red" (click)="call.hangUp()" [attr.aria-label]="'Raccrocher' | t"><app-icon name="callEnd" [size]="18" /></button>
          <button class="sbtn" (click)="minimized.set(false)" [attr.aria-label]="'Agrandir' | t"><app-icon name="chevronUp" [size]="20" /></button>
        </div>
      </div>
    } @else {
      <div class="cs" role="dialog" [attr.aria-label]="'Appel avec {name}' | t: { name: p.name }">
        @if (remoteVisible()) {
          <video #remoteVideo class="cs-full" [appStream]="call.remoteStream()" autoplay playsinline muted></video>
        } @else if (localAsBackground()) {
          <video class="cs-full dim" [class.mirror]="call.localMirror()" [appStream]="call.localStream()" autoplay playsinline muted></video>
        }
        @if (flash()) { <div class="cs-flash"></div> }
        @if (call.notice()) { <div class="cs-notice" role="status">{{ call.notice() }}</div> }

        <div class="cs-top">
          @if (remoteVisible()) {
            <div class="cs-top-id">
              <strong>{{ p.name }}</strong>
              <span>{{ status() }}</span>
              @if (!call.remoteMicOn()) { <span class="badge-off"><app-icon name="micOff" [size]="14" /> {{ 'Micro coupé' | t }}</span> }
            </div>
          }
          <span class="cs-spacer"></span>
          @if (call.phase() !== 'ended') {
            <button class="sbtn glass" (click)="minimized.set(true)" [attr.aria-label]="'Réduire' | t" [attr.data-tip]="'Réduire' | t">
              <app-icon name="chevronDown" [size]="22" />
            </button>
          }
        </div>

        @if (!remoteVisible()) {
          <div class="cs-center">
            <div class="cs-av" [class.pulsing]="call.phase() === 'outgoing' || call.phase() === 'connecting'">
              <app-avatar [name]="p.name" [src]="p.avatarUrl" [size]="128" />
            </div>
            <h2>{{ p.name }}</h2>
            <p class="cs-status">{{ status() }}</p>
            @if (call.phase() === 'connected' && !call.remoteMicOn()) {
              <span class="badge-off"><app-icon name="micOff" [size]="14" /> {{ 'Micro coupé' | t }}</span>
            }
            @if (call.phase() === 'connected' && isVideo() && call.remoteHasVideo() && !call.remoteCamOn()) {
              <span class="badge-off"><app-icon name="videoOff" [size]="14" /> {{ 'Caméra désactivée' | t }}</span>
            }
          </div>
        }

        @if (selfPreview()) {
          <div class="cs-self" [class.off]="!call.camOn()">
            <video #selfVideo [class.mirror]="call.localMirror()" [appStream]="call.localStream()" autoplay playsinline muted></video>
            @if (!call.camOn()) { <div class="cs-self-off"><app-icon name="videoOff" [size]="26" /></div> }
          </div>
        }

        <div class="cs-controls">
          @if (call.phase() === 'ended') {
            @if (call.canRedial()) {
              <div class="act">
                <button class="cbtn green" (click)="call.redial()" [attr.aria-label]="'Rappeler' | t"><app-icon [name]="isVideo() ? 'video' : 'phone'" [size]="26" /></button>
                <span>{{ 'Rappeler' | t }}</span>
              </div>
            }
            <div class="act">
              <button class="cbtn glass" (click)="call.dismiss()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="26" /></button>
              <span>{{ 'Fermer' | t }}</span>
            </div>
          } @else {
            @if (call.localVideo()) {
              <div class="act">
                <button class="cbtn glass" [class.off]="!call.camOn()" (click)="call.toggleCam()" [attr.aria-label]="(call.camOn() ? 'Désactiver la caméra' : 'Activer la caméra') | t">
                  <app-icon [name]="call.camOn() ? 'video' : 'videoOff'" [size]="26" />
                </button>
                <span>{{ 'Caméra' | t }}</span>
              </div>
              @if (call.canSwitchCamera()) {
                <div class="act">
                  <button class="cbtn glass" (click)="call.switchCamera()" [attr.aria-label]="'Changer de caméra' | t">
                    <app-icon name="cameraSwitch" [size]="26" />
                  </button>
                  <span>{{ 'Retourner' | t }}</span>
                </div>
              }
            } @else if (call.phase() === 'connected') {
              <div class="act">
                <button class="cbtn glass" (click)="call.enableVideo()" [attr.aria-label]="'Passer en vidéo' | t">
                  <app-icon name="video" [size]="26" />
                </button>
                <span>{{ 'Vidéo' | t }}</span>
              </div>
            }
            @if (canSnapshot()) {
              <div class="act">
                <button class="cbtn glass" (click)="snapshot()" [disabled]="snapBusy()" [attr.aria-label]="'Prendre une photo et l’envoyer dans la discussion' | t">
                  <app-icon name="screenshot" [size]="26" />
                </button>
                <span>{{ 'Photo' | t }}</span>
              </div>
            }
            <div class="act">
              <button class="cbtn glass" [class.off]="!call.micOn()" (click)="call.toggleMic()" [attr.aria-label]="(call.micOn() ? 'Couper le micro' : 'Activer le micro') | t">
                <app-icon [name]="call.micOn() ? 'mic' : 'micOff'" [size]="26" />
              </button>
              <span>{{ (call.micOn() ? 'Micro' : 'Muet') | t }}</span>
            </div>
            <div class="act">
              <button class="cbtn red" (click)="call.hangUp()" [attr.aria-label]="'Raccrocher' | t"><app-icon name="callEnd" [size]="28" /></button>
              <span>{{ (call.phase() === 'outgoing' ? 'Annuler' : 'Raccrocher') | t }}</span>
            </div>
          }
        </div>
      </div>
    }
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    /* ---------- Appel entrant ---------- */
    .ic-backdrop {
      position: fixed; inset: 0; z-index: 3000; background: rgba(0,0,0,.45);
      display: flex; align-items: center; justify-content: center; padding: 16px;
      animation: fade .15s ease-out;
    }
    .ic-card {
      width: 340px; max-width: 100%; background: #fff; border-radius: 16px; padding: 28px 24px 22px;
      box-shadow: 0 12px 28px rgba(0,0,0,.3); text-align: center; animation: pop .18s ease-out;
    }
    .ic-av { position: relative; width: 96px; height: 96px; margin: 8px auto 14px; }
    .ic-av app-avatar { position: relative; z-index: 1; }
    .ring {
      position: absolute; inset: 0; border-radius: 50%; border: 2px solid var(--blue);
      animation: ring 2s ease-out infinite; opacity: 0;
    }
    .ring.r2 { animation-delay: 1s; }
    .ic-card h3 { margin: 0; font-size: 20px; font-weight: 700; color: var(--ink); }
    .ic-kind {
      margin: 6px 0 22px; color: var(--muted); font-size: 15px;
      display: inline-flex; align-items: center; gap: 6px;
    }
    .ic-actions { display: flex; justify-content: center; gap: 56px; }

    /* ---------- Boutons ronds ---------- */
    .act { display: flex; flex-direction: column; align-items: center; gap: 6px; font-size: 13px; }
    .ic-card .act { color: var(--muted); }
    .cbtn {
      width: 60px; height: 60px; border-radius: 50%; border: none; cursor: pointer; color: #fff;
      display: inline-flex; align-items: center; justify-content: center;
      transition: transform .1s ease, filter .15s ease, background .15s ease;
    }
    .cbtn:hover { filter: brightness(1.08); }
    .cbtn:active { transform: scale(.94); }
    .cbtn.red { background: #E41E3F; }
    .cbtn.green { background: #31A24C; }
    .cbtn.glass { background: rgba(255,255,255,.18); }
    .cbtn.glass:hover { background: rgba(255,255,255,.28); filter: none; }
    .cbtn.glass.off { background: #fff; color: #050505; }
    .cbtn:disabled { opacity: .5; cursor: default; }
    .cs-flash { position: absolute; inset: 0; background: #fff; z-index: 5; animation: cs-flash .3s ease-out forwards; pointer-events: none; }
    @keyframes cs-flash { from { opacity: .85; } to { opacity: 0; } }
    .cs-notice {
      position: absolute; left: 50%; top: 76px; transform: translateX(-50%); z-index: 6;
      background: rgba(0,0,0,.65); color: #fff; padding: 8px 16px; border-radius: 18px; font-size: 14px; white-space: nowrap;
    }
    .cbtn.shake { animation: shake 1.2s ease-in-out infinite; }

    .sbtn {
      width: 36px; height: 36px; border-radius: 50%; border: none; cursor: pointer; flex-shrink: 0;
      display: inline-flex; align-items: center; justify-content: center;
      background: var(--btn-gray); color: var(--ink);
    }
    .sbtn:hover { filter: brightness(.95); }
    .sbtn.off { background: var(--ink); color: #fff; }
    .sbtn.red { background: #E41E3F; color: #fff; }
    .sbtn.glass { background: rgba(255,255,255,.16); color: #fff; width: 40px; height: 40px; }
    .sbtn.glass:hover { background: rgba(255,255,255,.26); filter: none; }

    /* ---------- Écran d'appel ---------- */
    .cs {
      position: fixed; inset: 0; z-index: 3000; color: #fff; overflow: hidden;
      background: radial-gradient(circle at 50% 35%, #3A3B3C 0%, #18191A 72%);
      animation: fade .15s ease-out;
    }
    .cs-full { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; background: #000; }
    .mirror { transform: scaleX(-1); }
    .cs-full.dim { filter: brightness(.55); }
    .cs-top {
      position: absolute; top: 0; left: 0; right: 0; z-index: 2; display: flex; align-items: flex-start;
      padding: 16px 20px; background: linear-gradient(rgba(0,0,0,.45), transparent);
    }
    .cs-top-id { display: flex; flex-direction: column; gap: 2px; text-shadow: 0 1px 3px rgba(0,0,0,.5); }
    .cs-top-id strong { font-size: 17px; }
    .cs-top-id span { font-size: 14px; opacity: .9; }
    .cs-top-id .badge-off { margin-top: 6px; align-self: flex-start; }
    .cs-spacer { flex: 1; }
    .cs-center {
      position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 4px; padding: 24px 24px 140px; text-align: center;
    }
    .cs-av { border-radius: 50%; margin-bottom: 14px; }
    .cs-av.pulsing { animation: halo 1.8s ease-out infinite; }
    .cs-center h2 { margin: 0; font-size: 28px; font-weight: 700; color: #fff; text-shadow: 0 1px 4px rgba(0,0,0,.4); }
    .cs-status { margin: 4px 0 8px; font-size: 16px; opacity: .85; font-variant-numeric: tabular-nums; }
    .badge-off {
      display: inline-flex; align-items: center; gap: 5px; font-size: 13px; font-weight: 600;
      background: rgba(0,0,0,.45); padding: 4px 10px; border-radius: 12px; margin-top: 4px;
    }
    .cs-self {
      position: absolute; z-index: 2; inset-inline-end: 20px; bottom: 120px; width: 220px; aspect-ratio: 16/10;
      border-radius: 12px; overflow: hidden; background: #242526;
      box-shadow: 0 4px 16px rgba(0,0,0,.45); border: 2px solid rgba(255,255,255,.15);
    }
    .cs-self video { width: 100%; height: 100%; object-fit: cover; display: block; }
    .cs-self.off video { visibility: hidden; }
    .cs-self-off { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; color: #B0B3B8; }
    .cs-controls {
      position: absolute; left: 0; right: 0; bottom: 0; z-index: 2;
      display: flex; justify-content: center; align-items: flex-start; gap: 28px;
      padding: 22px 16px 26px; background: linear-gradient(transparent, rgba(0,0,0,.55));
    }
    .cs-controls .act span { color: rgba(255,255,255,.9); }

    /* ---------- Mode réduit ---------- */
    .mini {
      position: fixed; inset-inline-start: 16px; bottom: 16px; z-index: 3000; width: 320px; max-width: calc(100vw - 32px);
      background: #fff; border-radius: 12px; overflow: hidden; box-shadow: var(--shadow-pop, 0 12px 28px rgba(0,0,0,.25));
      animation: pop .15s ease-out;
    }
    .mini-video { display: block; width: 100%; aspect-ratio: 16/9; object-fit: cover; background: #000; cursor: pointer; }
    .mini-bar { display: flex; align-items: center; gap: 8px; padding: 10px 12px; }
    .mini-id { flex: 1; min-width: 0; display: flex; flex-direction: column; line-height: 1.25; }
    .mini-id strong { font-size: 14px; color: var(--ink); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .mini-id small { font-size: 12px; color: var(--muted); font-variant-numeric: tabular-nums; }

    @keyframes fade { from { opacity: 0; } }
    @keyframes pop { from { opacity: 0; transform: scale(.95); } }
    @keyframes ring { 0% { transform: scale(1); opacity: .7; } 100% { transform: scale(1.7); opacity: 0; } }
    @keyframes halo {
      0% { box-shadow: 0 0 0 0 rgba(255,255,255,.35); }
      100% { box-shadow: 0 0 0 28px rgba(255,255,255,0); }
    }
    @keyframes shake {
      0%, 60%, 100% { transform: rotate(0); }
      10%, 30%, 50% { transform: rotate(-12deg); }
      20%, 40% { transform: rotate(12deg); }
    }
    @media (max-width: 600px) {
      .cs-self { width: 112px; aspect-ratio: 3/4; inset-inline-end: 12px; bottom: 124px; }
      .cs-controls { gap: 18px; }
      .ic-actions { gap: 40px; }
    }
    @media (prefers-reduced-motion: reduce) {
      .ring, .cs-av.pulsing, .cbtn.shake { animation: none; }
    }
  `]
})
export class CallOverlayComponent {
  call = inject(CallService);
  private api = inject(ApiService);
  @ViewChild('remoteVideo') remoteVideo?: ElementRef<HTMLVideoElement>;
  @ViewChild('selfVideo') selfVideo?: ElementRef<HTMLVideoElement>;
  flash = signal(false);
  snapBusy = signal(false);
  /** Réduit en vignette flottante pour continuer à naviguer. */
  minimized = signal(false);

  isVideo = computed(() => this.call.kind() === 'video');
  onScreen = computed(() => !['idle', 'incoming'].includes(this.call.phase()));
  mini = computed(() => this.minimized() && this.call.phase() !== 'ended');

  /** Vidéo de l'autre visible en plein écran. */
  remoteVisible = computed(() =>
    this.isVideo() && this.call.phase() === 'connected' && this.call.remoteHasVideo() && this.call.remoteCamOn());

  /** Pendant la sonnerie d'un appel vidéo : sa propre caméra en fond (comme Messenger). */
  localAsBackground = computed(() =>
    this.isVideo() && (this.call.phase() === 'outgoing' || this.call.phase() === 'connecting')
    && !!this.call.localStream()?.getVideoTracks().length && this.call.camOn());

  /** Vignette de sa propre caméra une fois connecté. */
  selfPreview = computed(() =>
    this.isVideo() && this.call.phase() === 'connected' && !!this.call.localStream()?.getVideoTracks().length);

  /** Photo possible : vidéo de l'autre affichée, ou sa propre caméra active. */
  canSnapshot = computed(() => this.call.phase() === 'connected'
    && (this.remoteVisible() || (this.selfPreview() && this.call.camOn())));

  /**
   * Capture l'image vidéo (celle de l'autre en priorité) et l'envoie comme photo
   * dans la discussion : les deux participants la voient.
   */
  async snapshot() {
    const peer = this.call.peer();
    const useRemote = this.remoteVisible();
    const v = (useRemote ? this.remoteVideo : this.selfVideo)?.nativeElement;
    if (!peer || !v || !v.videoWidth) { this.call.note(t('Aucune image à capturer pour le moment.')); return; }
    const canvas = document.createElement('canvas');
    canvas.width = v.videoWidth;
    canvas.height = v.videoHeight;
    const ctx = canvas.getContext('2d')!;
    if (!useRemote && this.call.localMirror()) { ctx.translate(canvas.width, 0); ctx.scale(-1, 1); }
    ctx.drawImage(v, 0, 0, canvas.width, canvas.height);
    this.flash.set(true);
    setTimeout(() => this.flash.set(false), 300);
    const blob = await new Promise<Blob | null>(r => canvas.toBlob(r, 'image/jpeg', 0.9));
    if (!blob) { this.call.note(t('Capture impossible.')); return; }
    const file = new File([blob], `appel-${Date.now()}.jpg`, { type: 'image/jpeg' });
    this.snapBusy.set(true);
    const fail = (e: unknown) => { this.snapBusy.set(false); this.call.note(apiError(e, t('La photo n’a pas pu être envoyée.'))); };
    this.api.uploadFiles([file]).subscribe({
      next: res => this.api.sendMessage(peer.conversationId, '', res.urls[0], 'image').subscribe({
        next: () => { this.snapBusy.set(false); this.call.note(t('Photo envoyée dans la discussion.')); },
        error: fail
      }),
      error: fail
    });
  }

  status = computed(() => {
    switch (this.call.phase()) {
      case 'outgoing': return this.call.ringing() ? t('Sonnerie…') : t('Appel…');
      case 'connecting': return t('Connexion…');
      case 'connected': return this.call.reconnecting() ? t('Reconnexion…') : this.duration(this.call.seconds());
      case 'ended': return this.call.endMessage();
      default: return '';
    }
  });

  constructor() {
    effect(() => { if (this.call.phase() === 'idle') this.minimized.set(false); }, { allowSignalWrites: true });
  }

  private duration(s: number) {
    const h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
    const mmss = `${h ? String(m).padStart(2, '0') : m}:${String(sec).padStart(2, '0')}`;
    return h ? `${h}:${mmss}` : mmss;
  }
}
