import { Component, Input, inject, ChangeDetectionStrategy } from '@angular/core';
import { MediaOutboxService } from '../../core/services/media-outbox.service';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

/** Photos et vidéos en cours d'envoi, au bas de la discussion : aperçu, avancement, « Réessayer ». */
@Component({
  selector: 'app-pending-media',
  imports: [IconComponent, I18N],
  template: `
  @for (p of outbox.items(); track p.id) {
    @if (p.conversationId === conversationId) {
      <div class="pd">
        <div class="pd-box">
          @if (p.video) { <video [src]="p.preview" muted playsinline preload="metadata"></video> }
          @else { <img [src]="p.preview" alt="" (error)="$any($event.target).style.visibility = 'hidden'" /> }
          @if (!p.error) {
            <span class="pd-ring" role="progressbar" [attr.aria-valuenow]="p.percent" [style.--p]="p.percent + '%'">{{ p.percent }}%</span>
          }
          <button class="pd-x" (click)="outbox.remove(p.id)" [attr.aria-label]="'Annuler' | t"><app-icon name="close" [size]="16" /></button>
        </div>
        @if (p.caption) { <span class="pd-cap" dir="auto">{{ p.caption }}</span> }
        @if (p.error) {
          <span class="pd-err" role="alert">{{ p.error }}
            @if (p.retry) { <button (click)="outbox.again(p.id)">{{ 'Réessayer' | t }}</button> }
          </span>
        } @else { <small>{{ 'Envoi…' | t }}</small> }
      </div>
    }
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .pd { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; margin-top: 4px; }
    .pd-box { position: relative; width: 240px; max-width: 78%; min-height: 110px; border-radius: 14px; overflow: hidden; background: var(--bubble, #E4E6EB); }
    .pd-box img, .pd-box video { display: block; width: 100%; max-height: 340px; min-height: 110px; object-fit: cover; opacity: .65; }
    .pd-ring {
      position: absolute; inset: 0; margin: auto; width: 54px; height: 54px; border-radius: 50%; color: #fff; font-size: 13px; font-weight: 600;
      display: flex; align-items: center; justify-content: center;
      background: radial-gradient(closest-side, #222 84%, transparent 86%), conic-gradient(#fff var(--p), rgba(255,255,255,.3) 0);
    }
    .pd-x {
      position: absolute; top: 6px; inset-inline-end: 6px; width: 30px; height: 30px; border: none; border-radius: 50%; padding: 0; cursor: pointer;
      background: rgba(0,0,0,.6); color: #fff; display: flex; align-items: center; justify-content: center;
    }
    .pd-cap { max-width: 78%; background: #0A7CFF; color: #fff; border-radius: 18px; padding: 8px 12px; white-space: pre-wrap; word-break: break-word; }
    .pd small { color: var(--muted); font-size: 12px; }
    .pd-err { color: #E41E3F; font-size: 13px; text-align: end; }
    .pd-err button { border: none; background: none; color: var(--accent, var(--blue)); font: inherit; font-weight: 600; padding: 6px; cursor: pointer; }
  `]
})
export class PendingMediaComponent {
  @Input({ required: true }) conversationId!: string;
  outbox = inject(MediaOutboxService);
}
