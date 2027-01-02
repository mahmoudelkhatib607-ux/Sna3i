import { identify } from '../../core/services/image-resize';
import { Component, EventEmitter, HostListener, Input, Output, ViewChild, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { City, Trade } from '../../core/models/models';
import { MentionInputComponent } from '../../shared/mention-input.component';
import { IconComponent } from '../../shared/icon.component';
import { PlacePickerComponent } from '../../shared/place-picker.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { BackCloseDirective } from '../../core/navigation/back-close.directive';
import { I18N } from '../../core/i18n/i18n.pipes';
import { shortNameOf } from '../../shared/names';

/** Fenêtre « Créer une publication » de l'artisan : texte, fond coloré, photos et vidéos. S'ouvre avec open(). */
@Component({
  selector: 'app-post-composer',
  imports: [BackCloseDirective, FormsModule, PlacePickerComponent, MentionInputComponent, IconComponent, AvatarComponent, I18N],
  template: `
  @if (composing) {
    <div class="modal-overlay" (click)="closeComposer()" (appBackClose)="closeComposer()">
      <div class="modal modal-full pc-modal" (click)="$event.stopPropagation()">
        <header class="modal-head">
          <h3>{{ 'Créer une publication' | t }}</h3>
          <button class="modal-close" (click)="closeComposer()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="20" /></button>
        </header>

        <div class="pc-body" [class.drag]="dragActive"
             (dragover)="onDragOver($event)" (dragleave)="onDragLeave($event)" (drop)="onDrop($event)">
          <div class="pc-author">
            <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" />
            <div>
              <div class="pc-name">{{ auth.fullName() }}</div>
              <div class="pc-sub"><app-icon name="globe" [size]="12" /> {{ 'Public · Réalisation' | t }}</div>
            </div>
          </div>

          <div class="pc-textwrap"
               [class.on-bg]="newBackground && !selectedFiles.length"
               [style.background]="(newBackground && !selectedFiles.length) ? backgroundCss(newBackground) : null">
            <app-mention-input #descInput class="pc-mention" [big]="true" (changed)="newDesc = $event"
                      [class.centered]="newBackground && !selectedFiles.length"
                      [placeholder]="'Quoi de neuf, {name} ? (@ une personne, # un sujet)' | t: { name: firstName(auth.fullName()) }" />
          </div>

          @if (!selectedFiles.length) {
            <div class="pc-bgs">
              <button class="pc-swatch pc-swatch-none" [class.active]="!newBackground"
                      (click)="newBackground=null" [title]="'Sans fond' | t">Aa</button>
              @for (b of bgPresets; track b.id) {
                <button class="pc-swatch" [class.active]="newBackground===b.id"
                        [style.background]="b.css" (click)="newBackground=b.id"
                        [attr.aria-label]="'Fond {id}' | t: { id: b.id }"></button>
              }
            </div>
          }

          @if (dragActive) { <div class="pc-drophint">{{ 'Déposez vos photos / vidéos ici' | t }}</div> }

          @if (selectedFiles.length) {
            <div class="pc-media">
              @for (f of selectedFiles; track f.name; let i = $index) {
                <div class="pc-thumb">
                  @if (isVideoFile(f)) {
                    <video [src]="previewUrls[i]" muted></video>
                    <span class="preview-badge"><app-icon name="play" [size]="22" /></span>
                  } @else {
                    <img [src]="previewUrls[i]" alt="" />
                  }
                  <button type="button" class="rm" (click)="removeFile(i)" [attr.aria-label]="'Retirer' | t"><app-icon name="close" [size]="14" /></button>
                </div>
              }
            </div>
          }

          <div class="pc-selects">
            <div class="field">
              <label>{{ 'Métier' | t }}</label>
              <select [(ngModel)]="newTrade">
                <option [ngValue]="null" disabled>{{ 'Choisir…' | t }}</option>
                @for (t of trades; track t.id) { <option [ngValue]="t.id">{{ t.name | t }}</option> }
              </select>
            </div>
            <div class="field">
              <label>{{ 'Ville' | t }}</label>
              <app-place-picker [(ngModel)]="newCity" [cities]="cities" [placeholder]="'Choisir…' | t" />
            </div>
          </div>

          <div class="pc-addbar">
            <span>{{ 'Ajouter à votre publication' | t }}</span>
            <label class="pc-addmedia" [title]="'Photo / Vidéo' | t">
              <app-icon name="photo" [size]="24" style="color:#45BD62" />
              <input type="file" accept="image/*,video/*" multiple hidden (change)="onFilesSelected($event)" />
            </label>
          </div>
        </div>

        <div class="pc-foot">
          <button class="btn btn-primary btn-block" (click)="publish()"
                  [disabled]="uploading || !newDesc.trim() || !newTrade || !newCity">
            {{ (uploading ? 'Publication…' : 'Publier') | t }}
          </button>
        </div>
      </div>
    </div>
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    /* ---------- Modale création ---------- */
    .pc-modal { max-width: 500px; }
    .pc-body { padding: 16px; overflow-y: auto; position: relative; }
    .pc-body.drag { outline: 2px dashed var(--blue); outline-offset: -8px; border-radius: 10px; }
    .pc-textwrap { border-radius: 8px; transition: background .15s; }
    .pc-textwrap.on-bg { min-height: 220px; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .pc-mention { display: block; width: 100%; }
    .pc-mention ::ng-deep textarea { min-height: 96px; font-size: 22px; line-height: 28px; }
    .pc-mention.centered ::ng-deep textarea { color: #fff; text-align: center; font-size: 28px; line-height: 34px; font-weight: 700; min-height: 40px; }
    .pc-mention.centered ::ng-deep textarea::placeholder { color: rgba(255,255,255,.85); }
    .pc-bgs { display: flex; gap: 8px; flex-wrap: wrap; margin: 12px 0; }
    .pc-swatch { width: 32px; height: 32px; border-radius: 8px; cursor: pointer; border: 2px solid transparent; }
    .pc-swatch.active { border-color: #fff; box-shadow: 0 0 0 2px var(--ink); }
    .pc-swatch-none {
      background: #fff; color: var(--ink); font-weight: 700; font-size: 12px; border-color: var(--line);
      display: flex; align-items: center; justify-content: center;
    }
    .pc-drophint {
      position: absolute; inset: 8px; border-radius: 10px; background: rgba(24,119,242,.08);
      display: flex; align-items: center; justify-content: center; color: var(--blue);
      font-weight: 600; pointer-events: none; z-index: 2;
    }
    .pc-author { display: flex; align-items: center; gap: 12px; margin-bottom: 12px; }
    .pc-name { font-weight: 600; font-size: 15px; }
    .pc-sub {
      display: inline-flex; align-items: center; gap: 4px; margin-top: 2px; padding: 2px 8px; border-radius: 6px;
      background: var(--btn-gray); font-size: 13px; font-weight: 600; color: var(--ink);
    }
    .pc-media { display: flex; flex-wrap: wrap; gap: 8px; margin: 8px 0; border: 1px solid var(--line); border-radius: 8px; padding: 8px; }
    .pc-thumb { position: relative; width: 96px; height: 96px; border-radius: 6px; overflow: hidden; background: #000; }
    .pc-thumb img, .pc-thumb video { width: 100%; height: 100%; object-fit: cover; }
    .pc-thumb .rm {
      position: absolute; top: 4px; inset-inline-end: 4px; width: 24px; height: 24px; border: none; border-radius: 50%;
      background: #fff; color: var(--ink); cursor: pointer; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 1px 3px rgba(0,0,0,.3);
    }
    .preview-badge {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%);
      color: #fff; filter: drop-shadow(0 1px 3px rgba(0,0,0,.7)); pointer-events: none; display: flex;
    }
    .pc-selects { display: flex; gap: 12px; margin: 12px 0; }
    .pc-selects .field { flex: 1; margin: 0; }
    .pc-addbar {
      display: flex; align-items: center; justify-content: space-between;
      border: 1px solid var(--line); border-radius: 8px; padding: 8px; padding-inline-start: 16px; margin-top: 8px;
      font-weight: 600; font-size: 15px; box-shadow: 0 1px 2px rgba(0,0,0,.05);
    }
    .pc-addmedia {
      cursor: pointer; display: inline-flex; align-items: center; justify-content: center;
      width: 36px; height: 36px; border-radius: 50%; margin: 0;
    }
    .pc-addmedia:hover { background: var(--hover); }
    .pc-foot { padding: 0 16px 16px; }
    @media (max-width: 768px) { .pc-body { flex: 1; } .pc-foot { padding: 10px 16px; border-top: 1px solid var(--line-soft); } }
  `]
})
export class PostComposerComponent {
  @Input() trades: Trade[] = [];
  @Input() cities: City[] = [];
  @Output() published = new EventEmitter<void>();

  auth = inject(AuthService);
  private api = inject(ApiService);
  @ViewChild('descInput') descInput?: MentionInputComponent;

  composing = false;
  newDesc = '';
  newTrade: number | null = null;
  newCity: number | null = null;
  selectedFiles: File[] = [];
  previewUrls: string[] = [];
  uploading = false;

  open(background: string | null = null) {
    this.composing = true;
    if (background && !this.selectedFiles.length) this.newBackground = background;
    // Valeurs par défaut pratiques : premier métier, et ville du profil.
    if (this.newTrade == null && this.trades.length) this.newTrade = this.trades[0].id;
    if (this.newCity == null && this.auth.userId)
      this.api.getArtisan(this.auth.userId).subscribe({ next: a => this.newCity ??= a.cityId ?? null, error: () => {} });
  }

  closeComposer() {
    if (this.uploading) return;
    this.composing = false;
  }

  @HostListener('document:keydown.escape')
  onEscape() { if (this.composing) this.closeComposer(); }

  onFilesSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const picked = Array.from(input.files ?? []);
    input.value = '';
    this.addFiles(picked);
  }

  /** Ajoute des fichiers (depuis l'input ou le glisser-déposer), max 10. */
  private async addFiles(files: File[]) {
    // Certains téléphones donnent une photo sans type : on le retrouve d'après son contenu.
    for (const f of await Promise.all(files.map(identify))) {
      if (this.selectedFiles.length >= 10) break;
      if (!f.type.startsWith('image/') && !f.type.startsWith('video/')) continue;
      this.selectedFiles.push(f);
      this.previewUrls.push(URL.createObjectURL(f));
    }
    if (this.selectedFiles.length) this.newBackground = null; // fond coloré incompatible avec médias
  }

  isVideoFile(f: File) { return f.type.startsWith('video/'); }

  // --- Glisser-déposer dans la modale ---
  dragActive = false;
  onDragOver(ev: DragEvent) { ev.preventDefault(); this.dragActive = true; }
  onDragLeave(ev: DragEvent) { ev.preventDefault(); this.dragActive = false; }
  onDrop(ev: DragEvent) {
    ev.preventDefault();
    this.dragActive = false;
    this.addFiles(Array.from(ev.dataTransfer?.files ?? []));
  }

  // --- Fond coloré façon Facebook ---
  newBackground: string | null = null;
  readonly bgPresets: { id: string; css: string }[] = [
    { id: 'bg1', css: 'linear-gradient(135deg,#1877F2,#0a4fb5)' },
    { id: 'bg2', css: 'linear-gradient(135deg,#C07C2C,#8a5418)' },
    { id: 'bg3', css: 'linear-gradient(135deg,#136B7A,#0b3f49)' },
    { id: 'bg4', css: 'linear-gradient(135deg,#e74c3c,#c0392b)' },
    { id: 'bg5', css: 'linear-gradient(135deg,#2ecc71,#17a35a)' },
    { id: 'bg6', css: 'linear-gradient(135deg,#6a11cb,#2575fc)' },
  ];
  backgroundCss(id?: string | null): string | null {
    return this.bgPresets.find(b => b.id === id)?.css ?? null;
  }

  removeFile(i: number) {
    URL.revokeObjectURL(this.previewUrls[i]);
    this.selectedFiles.splice(i, 1);
    this.previewUrls.splice(i, 1);
  }

  publish() {
    if (!this.newDesc.trim() || !this.newTrade || !this.newCity || this.uploading) return;
    this.uploading = true;
    const description = this.descInput?.serialize().trim() || this.newDesc.trim();
    const create = (photoUrls: string[]) =>
      this.api.createPost({
        description,
        tradeId: this.newTrade,
        cityId: this.newCity,
        photoUrls,
        background: photoUrls.length ? null : this.newBackground
      });
    const finish = () => {
      this.composing = false;
      this.newDesc = '';
      this.descInput?.clear();
      this.newBackground = null;
      this.selectedFiles = [];
      this.previewUrls.forEach(u => URL.revokeObjectURL(u));
      this.previewUrls = [];
      this.uploading = false;
      this.published.emit();
    };
    if (this.selectedFiles.length) {
      this.api.uploadFiles(this.selectedFiles).subscribe({
        next: res => create(res.urls).subscribe({ next: finish, error: () => this.uploading = false }),
        error: () => this.uploading = false
      });
    } else {
      create([]).subscribe({ next: finish, error: () => this.uploading = false });
    }
  }

  firstName(name: string) { return shortNameOf(name); }
}
