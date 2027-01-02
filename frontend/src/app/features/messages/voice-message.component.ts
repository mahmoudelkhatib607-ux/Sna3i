import { Component, ElementRef, Input, ViewChild, ChangeDetectionStrategy } from '@angular/core';
import { I18N } from '../../core/i18n/i18n.pipes';

/**
 * Lecteur de message vocal façon Messenger : bouton lecture/pause, forme d'onde
 * (barres) cliquable pour naviguer, et durée. Fond bleu si message envoyé (mine).
 * Toujours de gauche à droite, même en arabe (comme les commandes de lecture des lecteurs média).
 */
@Component({
  selector: 'app-voice-message',
  imports: [I18N],
  template: `
  <div class="vm" [class.mine]="mine" dir="ltr">
    <button class="vm-btn" (click)="toggle()" [attr.aria-label]="(playing ? 'Pause' : 'Lecture') | t">
      @if (playing) {
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><rect x="6" y="5" width="4" height="14" rx="1"/><rect x="14" y="5" width="4" height="14" rx="1"/></svg>
      } @else {
        <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor"><path d="M8 5v14l11-7z"/></svg>
      }
    </button>

    <div class="vm-wave" (click)="seek($event)">
      @for (h of bars; track $index; let i = $index) {
        <span class="vm-bar" [class.on]="i / bars.length <= progress" [style.height.%]="h"></span>
      }
    </div>

    <span class="vm-time">{{ display }}</span>

    <audio #audio [src]="src" preload="metadata"
           (timeupdate)="onTime()" (loadedmetadata)="onMeta()" (ended)="onEnded()"></audio>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .vm {
      display: inline-flex; align-items: center; gap: 10px;
      background: var(--bubble, #e4e6eb); border-radius: 20px; padding: 8px 12px; min-width: 200px; max-width: 280px;
    }
    .vm.mine { background: var(--blue); }
    .vm-btn {
      flex-shrink: 0; width: 34px; height: 34px; border-radius: 50%; border: none; cursor: pointer;
      display: flex; align-items: center; justify-content: center;
      background: rgba(128,128,128,.25); color: var(--ink);
    }
    .vm.mine .vm-btn { background: rgba(255,255,255,.25); color: #fff; }
    .vm-wave {
      flex: 1; display: flex; align-items: center; gap: 2px; height: 28px; cursor: pointer;
    }
    .vm-bar {
      flex: 1; min-width: 2px; border-radius: 2px; background: rgba(128,128,128,.5);
      transition: background .1s;
    }
    .vm.mine .vm-bar { background: rgba(255,255,255,.4); }
    .vm-bar.on { background: var(--ink); }
    .vm.mine .vm-bar.on { background: #fff; }
    .vm-time { flex-shrink: 0; font-size: 12px; color: var(--muted); min-width: 34px; text-align: end; }
    .vm.mine .vm-time { color: rgba(255,255,255,.9); }
  `]
})
export class VoiceMessageComponent {
  @Input() src = '';
  @Input() mine = false;
  @ViewChild('audio') audioRef!: ElementRef<HTMLAudioElement>;

  playing = false;
  duration = 0;
  current = 0;
  bars: number[] = [];

  private _src = '';
  ngOnChanges() {
    if (this.src !== this._src) { this._src = this.src; this.bars = this.makeBars(this.src); }
  }

  get progress() { return this.duration > 0 ? this.current / this.duration : 0; }
  get display() {
    const t = this.playing || this.current > 0 ? this.current : this.duration;
    if (!isFinite(t) || t <= 0) return '0:00';
    const m = Math.floor(t / 60), s = Math.floor(t % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  }

  toggle() {
    const a = this.audioRef.nativeElement;
    if (a.paused) { a.play(); this.playing = true; }
    else { a.pause(); this.playing = false; }
  }

  onTime() { this.current = this.audioRef.nativeElement.currentTime; }
  onEnded() { this.playing = false; this.current = 0; }

  onMeta() {
    const a = this.audioRef.nativeElement;
    // Les .webm issus de MediaRecorder renvoient souvent duration = Infinity :
    // on force un seek pour obtenir la vraie durée.
    if (a.duration === Infinity || isNaN(a.duration)) {
      a.currentTime = 1e101;
      const fix = () => {
        a.removeEventListener('timeupdate', fix);
        a.currentTime = 0;
        this.duration = a.duration;
      };
      a.addEventListener('timeupdate', fix);
    } else {
      this.duration = a.duration;
    }
  }

  seek(ev: MouseEvent) {
    const el = ev.currentTarget as HTMLElement;
    const rect = el.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (ev.clientX - rect.left) / rect.width));
    const a = this.audioRef.nativeElement;
    if (this.duration > 0) { a.currentTime = ratio * this.duration; this.current = a.currentTime; }
  }

  /** Hauteurs de barres déterministes (stables) dérivées de l'URL. */
  private makeBars(src: string): number[] {
    let seed = 0;
    for (let i = 0; i < src.length; i++) seed = (seed * 31 + src.charCodeAt(i)) & 0xffffffff;
    const rand = () => { seed = (seed * 1103515245 + 12345) & 0x7fffffff; return seed / 0x7fffffff; };
    return Array.from({ length: 30 }, () => 30 + Math.round(rand() * 70));
  }
}
