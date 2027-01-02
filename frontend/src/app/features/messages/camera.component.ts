import { Component, ElementRef, EventEmitter, HostListener, NgZone, OnDestroy, OnInit, Output, ViewChild, inject, ChangeDetectionStrategy } from '@angular/core';
import { BackCloseDirective } from '../../core/navigation/back-close.directive';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/**
 * Appareil photo plein écran, dans l'application. L'appareil photo du téléphone ouvre une autre application : le système
 * ferme parfois la page derrière, et la photo est perdue. Il reste proposé en secours si la caméra est refusée.
 */
@Component({
  selector: 'app-camera',
  imports: [BackCloseDirective, IconComponent, I18N],
  template: `
  <div class="cam" (appBackClose)="closed.emit()" role="dialog" [attr.aria-label]="'Prendre une photo' | t">
    <video #video playsinline muted autoplay [muted]="true" [class.mirror]="front" [hidden]="!!shot || failed"></video>
    @if (shot) { <img [src]="preview" alt="" /> }
    @if (failed) {
      <div class="cam-fail">
        <app-icon name="camera" [size]="44" />
        <p>{{ 'Caméra indisponible ou autorisation refusée.' | t }}</p>
        <button class="btn btn-primary" (click)="native.emit()">{{ 'Ouvrir l’appareil photo du téléphone' | t }}</button>
      </div>
    }
    <button class="cam-btn cam-close" (click)="closed.emit()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="28" /></button>
    @if (shot) {
      <div class="cam-bar">
        <button class="cam-text" (click)="retake()">{{ 'Reprendre' | t }}</button>
        <button class="cam-send" (click)="taken.emit(shot)" [attr.aria-label]="'Envoyer' | t"><app-icon name="send" [size]="28" class="rtl-flip" /></button>
      </div>
    } @else if (!failed) {
      <div class="cam-bar">
        <span class="cam-side"></span>
        <button class="cam-shutter" (click)="take()" [disabled]="!ready" [attr.aria-label]="'Prendre une photo' | t"></button>
        <button class="cam-btn cam-side" (click)="flip()" [disabled]="!ready" [attr.aria-label]="'Changer de caméra' | t"><app-icon name="cameraSwitch" [size]="28" /></button>
      </div>
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .cam { position: fixed; inset: 0; z-index: 1300; background: #000; color: #fff; }
    video, img { width: 100%; height: 100%; object-fit: contain; display: block; }
    video[hidden] { display: none; }
    .mirror { transform: scaleX(-1); }
    .cam-btn { width: 48px; height: 48px; border: none; border-radius: 50%; background: rgba(0,0,0,.45); color: #fff; padding: 0; display: inline-flex; align-items: center; justify-content: center; }
    .cam-close { position: absolute; top: calc(12px + env(safe-area-inset-top)); inset-inline-start: 12px; }
    .cam-bar { position: absolute; inset-inline: 0; bottom: 0; display: flex; align-items: center; justify-content: space-between; padding: 20px 28px calc(28px + env(safe-area-inset-bottom)); }
    .cam-side { width: 48px; }
    .cam-shutter { width: 76px; height: 76px; border-radius: 50%; border: 5px solid #fff; background: rgba(255,255,255,.35); padding: 0; }
    .cam-shutter:active { background: #fff; }
    .cam-shutter:disabled { opacity: .4; }
    .cam-text { border: none; background: rgba(0,0,0,.45); color: #fff; font-size: 17px; font-weight: 600; border-radius: 24px; height: 48px; padding: 0 20px; }
    .cam-send { width: 64px; height: 64px; border-radius: 50%; border: none; background: #1877F2; color: #fff; display: inline-flex; align-items: center; justify-content: center; }
    .cam-fail { height: 100%; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; padding: 24px; text-align: center; font-size: 17px; }
  `]
})
export class CameraComponent implements OnInit, OnDestroy {
  /** Photo choisie par l'utilisateur, prête à envoyer. */
  @Output() taken = new EventEmitter<File>();
  @Output() closed = new EventEmitter<void>();
  /** Caméra refusée : ouvrir l'appareil photo du téléphone. */
  @Output() native = new EventEmitter<void>();
  @ViewChild('video', { static: true }) video!: ElementRef<HTMLVideoElement>;
  private zone = inject(NgZone);
  private stream?: MediaStream;
  private gone = false;
  front = false;
  ready = false;
  failed = false;
  shot: File | null = null;
  preview = '';

  ngOnInit() { void this.start(); }
  ngOnDestroy() { this.gone = true; this.stop(); URL.revokeObjectURL(this.preview); }

  private async start() {
    this.stop();
    this.failed = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false, video: { facingMode: this.front ? 'user' : 'environment', width: { ideal: 1920 }, height: { ideal: 1080 } }
      });
      if (this.gone) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      const v = this.video.nativeElement;
      v.onloadeddata = () => this.zone.run(() => this.ready = true);
      v.srcObject = stream;
      await v.play().catch(() => {});
    } catch { this.failed = true; }
  }

  private stop() {
    this.ready = false;
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = undefined;
  }

  /** Retour dans l'application : le téléphone a pu couper la caméra. */
  @HostListener('document:visibilitychange')
  onVisible() {
    if (document.hidden || this.shot || this.failed || !this.stream) return;
    if (this.stream.getVideoTracks().some(t => t.readyState === 'ended')) void this.start();
  }

  flip() { this.front = !this.front; void this.start(); }

  async take() {
    const v = this.video.nativeElement;
    if (!v.videoWidth) return;
    const c = document.createElement('canvas');
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext('2d')!.drawImage(v, 0, 0);
    const blob = await new Promise<Blob | null>(r => c.toBlob(r, 'image/jpeg', 0.9));
    if (!blob || this.gone) return;
    this.shot = new File([blob], 'photo.jpg', { type: 'image/jpeg' });
    this.preview = URL.createObjectURL(blob);
    this.stop();
  }

  retake() {
    URL.revokeObjectURL(this.preview);
    this.shot = null;
    void this.start();
  }
}
