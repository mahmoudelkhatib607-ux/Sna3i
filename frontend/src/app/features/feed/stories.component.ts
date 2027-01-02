import { Component, HostListener, OnDestroy, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { Story } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { ScrollRowComponent } from '../../shared/scroll-row.component';
import { BackCloseDirective } from '../../core/navigation/back-close.directive';
import { I18N } from '../../core/i18n/i18n.pipes';
import { IS_RTL } from '../../core/i18n/i18n';

/** Stories d'un même auteur. */
interface StoryGroup { authorId: string; authorName: string; stories: Story[]; }

/** Rangée de stories en haut du fil et visionneuse plein écran. */
@Component({
  selector: 'app-stories',
  imports: [DatePipe, BackCloseDirective, IconComponent, AvatarComponent, ScrollRowComponent, I18N],
  template: `
  <app-scroll-row>
    @if (auth.isLoggedIn()) {
      <div class="story story-create" (click)="storyInput.click()">
        <div class="story-create-top">
          @if (auth.avatarUrl()) {
            <img [src]="auth.avatarUrl()" alt="" />
          } @else {
            <div class="story-create-fallback"><app-icon name="person" [size]="64" /></div>
          }
        </div>
        <div class="story-create-btn"><app-icon name="plus" [size]="24" /></div>
        <div class="story-create-label">{{ 'Créer une story' | t }}</div>
        <input #storyInput type="file" accept="image/*" hidden (change)="onStoryFile($event)" />
      </div>
    }
    @for (g of storyGroups; track g.authorId) {
      <div class="story" (click)="openStory(g)">
        <img class="story-bg-img" loading="lazy" decoding="async" [src]="g.stories[0].mediaUrl" alt="" />
        <div class="story-grad"></div>
        <div class="story-avatar" [class.seen]="isGroupSeen(g)">
          <app-avatar [name]="g.authorName" [src]="g.stories[0].authorAvatarUrl" [size]="36" />
        </div>
        <div class="story-name">{{ g.authorName }}</div>
      </div>
    }
    @if (!auth.isLoggedIn() && !storyGroups.length) {
      <div class="story story-empty">
        <app-icon name="camera" [size]="32" />
        <span>{{ 'Les stories des artisans apparaîtront ici' | t }}</span>
      </div>
    }
  </app-scroll-row>

  <!-- Visionneuse de stories -->
  @if (viewing; as g) {
    <div class="sv-overlay" (click)="closeStory()" (appBackClose)="closeStory()">
      <button class="sv-arrow sv-arrow-left" (click)="prevStory(); $event.stopPropagation()" [attr.aria-label]="'Précédent' | t">
        <app-icon name="chevronLeft" [size]="28" class="rtl-flip" />
      </button>

      <div class="sv-stage" (click)="$event.stopPropagation()"
           (pointerdown)="holdStart()" (pointerup)="holdEnd()"
           (pointerleave)="holdEnd()" (pointercancel)="holdEnd()">
        <div class="sv-progress">
          @for (s of g.stories; track $index) {
            <div class="sv-progress-track">
              <div class="sv-progress-fill"
                   [style.width.%]="$index < viewStoryIdx ? 100 : ($index === viewStoryIdx ? storyProgress : 0)"></div>
            </div>
          }
        </div>

        <div class="sv-top">
          <app-avatar [name]="g.authorName" [src]="g.stories[viewStoryIdx].authorAvatarUrl" [size]="40" />
          <div class="sv-top-meta">
            <strong>{{ g.authorName }}</strong>
            <span>{{ g.stories[viewStoryIdx].createdAt | date:'d MMM, HH:mm' }}</span>
          </div>
          <button class="sv-close" (click)="closeStory()" [attr.aria-label]="'Fermer' | t"><app-icon name="close" [size]="26" /></button>
        </div>

        <img class="sv-media" [src]="g.stories[viewStoryIdx].mediaUrl" alt="" />
        @if (g.stories[viewStoryIdx].caption) {
          <p class="sv-caption" dir="auto">{{ g.stories[viewStoryIdx].caption }}</p>
        }

        <button class="sv-zone sv-zone-left" (click)="zoneClick('prev')" [attr.aria-label]="'Précédent' | t"></button>
        <button class="sv-zone sv-zone-right" (click)="zoneClick('next')" [attr.aria-label]="'Suivant' | t"></button>

        @if (storyPaused) { <div class="sv-paused">⏸</div> }
      </div>

      <button class="sv-arrow sv-arrow-right" (click)="nextStory(); $event.stopPropagation()" [attr.aria-label]="'Suivant' | t">
        <app-icon name="chevronRight" [size]="28" class="rtl-flip" />
      </button>
    </div>
  }
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    /* ---------- Stories ---------- */
    :host { display: block; margin-bottom: 16px; }
    .story {
      flex: 0 0 calc((100% - 40px) / 6); min-width: 104px; aspect-ratio: 137 / 200;
      border-radius: 8px; position: relative; overflow: hidden; cursor: pointer;
      background: var(--btn-gray); box-shadow: var(--shadow);
    }
    .story::after { content: ''; position: absolute; inset: 0; background: rgba(0,0,0,0); transition: background .15s; pointer-events: none; }
    .story:hover::after { background: rgba(0,0,0,.08); }
    .story:hover .story-bg-img { transform: scale(1.03); }
    .story-bg-img { width: 100%; height: 100%; object-fit: cover; transition: transform .3s ease; display: block; }
    .story-grad {
      position: absolute; inset: 0; z-index: 1;
      background: linear-gradient(to bottom, rgba(0,0,0,.35) 0%, rgba(0,0,0,0) 30%, rgba(0,0,0,0) 60%, rgba(0,0,0,.6) 100%);
    }
    .story-avatar {
      position: absolute; top: 10px; inset-inline-start: 10px; z-index: 2; border-radius: 50%; padding: 4px;
      background: var(--blue); display: flex;
    }
    .story-avatar app-avatar { box-shadow: 0 0 0 2px #fff; border-radius: 50%; }
    .story-avatar.seen { background: #BCC0C4; }
    .story-name {
      position: absolute; bottom: 12px; left: 12px; right: 12px; z-index: 2;
      font-size: 13px; font-weight: 600; color: #fff; line-height: 1.25;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .story-create { background: #fff; }
    .story-create-top { height: 64%; overflow: hidden; }
    .story-create-top img { width: 100%; height: 100%; object-fit: cover; transition: transform .3s; }
    .story-create:hover .story-create-top img { transform: scale(1.03); }
    .story-create-fallback {
      width: 100%; height: 100%; display: flex; align-items: center; justify-content: center;
      background: var(--btn-gray); color: #BCC0C4;
    }
    .story-create-btn {
      position: absolute; top: 64%; left: 50%; transform: translate(-50%, -50%); z-index: 2;
      width: 40px; height: 40px; border-radius: 50%; background: var(--blue); color: #fff;
      box-shadow: 0 0 0 4px #fff; display: flex; align-items: center; justify-content: center;
    }
    .story-create-label {
      position: absolute; bottom: 10px; left: 6px; right: 6px; text-align: center;
      font-size: 13px; font-weight: 600; color: var(--ink);
    }
    .story-empty {
      flex: 1 1 auto; aspect-ratio: auto; height: 120px; cursor: default; background: #fff;
      display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px;
      color: var(--muted); font-size: 15px;
    }

    /* ---------- Visionneuse de stories ---------- */
    .sv-overlay {
      position: fixed; inset: 0; background: #1C1C1D; z-index: 1000;
      display: flex; align-items: center; justify-content: center; gap: 24px; animation: fade-in .15s ease;
    }
    .sv-stage {
      position: relative; width: min(420px, 94vw); height: min(92vh, 746px);
      background: #000; border-radius: 12px; overflow: hidden; box-shadow: 0 10px 40px rgba(0,0,0,.6);
    }
    .sv-media { width: 100%; height: 100%; object-fit: contain; background: #000; display: block; }
    .sv-progress { position: absolute; top: 10px; left: 10px; right: 10px; z-index: 4; display: flex; gap: 4px; }
    .sv-progress-track { flex: 1; height: 3px; border-radius: 3px; background: rgba(255,255,255,.35); overflow: hidden; }
    .sv-progress-fill { height: 100%; background: #fff; border-radius: 3px; transition: width .05s linear; }
    .sv-top {
      position: absolute; top: 22px; left: 12px; right: 12px; z-index: 4;
      display: flex; align-items: center; gap: 10px; color: #fff; text-shadow: 0 1px 4px rgba(0,0,0,.6);
    }
    .sv-top-meta { display: flex; flex-direction: column; line-height: 1.25; }
    .sv-top-meta strong { font-size: 15px; }
    .sv-top-meta span { font-size: 13px; opacity: .85; }
    .sv-close { margin-inline-start: auto; background: none; border: none; color: #fff; cursor: pointer; display: flex; }
    .sv-caption {
      position: absolute; bottom: 20px; left: 16px; right: 16px; z-index: 3; margin: 0;
      color: #fff; font-size: 15px; text-align: center; text-shadow: 0 1px 6px rgba(0,0,0,.8);
    }
    .sv-zone { position: absolute; top: 60px; bottom: 0; width: 40%; z-index: 2; background: none; border: none; cursor: pointer; padding: 0; }
    .sv-zone-left { inset-inline-start: 0; }
    .sv-zone-right { inset-inline-end: 0; width: 60%; }
    .sv-paused {
      position: absolute; top: 50%; left: 50%; transform: translate(-50%,-50%); z-index: 3;
      font-size: 40px; color: rgba(255,255,255,.85); pointer-events: none; text-shadow: 0 2px 10px rgba(0,0,0,.6);
    }
    .sv-arrow {
      z-index: 5; flex-shrink: 0; width: 48px; height: 48px; border-radius: 50%;
      background: rgba(255,255,255,.9); border: none; color: var(--ink); cursor: pointer;
      display: flex; align-items: center; justify-content: center;
    }
    .sv-arrow:hover { background: #fff; }
    @media (max-width: 640px) {
      .sv-arrow { display: none; }
      .sv-overlay { gap: 0; }
    }
    @media (max-width: 768px) {
      :host { margin: 0; padding: 0 0 12px; background: #fff; border-bottom: 6px solid var(--gap); }
      app-scroll-row { --row-pad: 12px; }
      .story { flex: 0 0 min(29vw, 130px); min-width: 0; aspect-ratio: 112 / 192; border-radius: 14px; box-shadow: none; }
      .story-create { border: 1px solid var(--line); }
      .story-create-btn { width: 36px; height: 36px; box-shadow: 0 0 0 3px #fff; }
      .story-create-label { line-height: 1.2; }
      .story-avatar { top: 8px; inset-inline-start: 8px; padding: 3px; }
      .story-name { left: 8px; right: 8px; bottom: 9px; }
      .story-empty { flex: 1 1 auto; aspect-ratio: auto; }
      .sv-arrow { display: none; }
      .sv-overlay { gap: 0; background: #000; }
      .sv-stage { width: 100vw; height: var(--vvh, 100dvh); border-radius: 0; box-shadow: none; -webkit-touch-callout: none; user-select: none; }
      .sv-progress { top: calc(10px + env(safe-area-inset-top)); }
      .sv-top { top: calc(22px + env(safe-area-inset-top)); }
      .sv-zone { top: calc(80px + env(safe-area-inset-top)); }
      .sv-caption { bottom: calc(32px + env(safe-area-inset-bottom)); }
      .sv-close { width: 44px; height: 44px; align-items: center; justify-content: center; }
    }
  `]
})
export class StoriesComponent implements OnInit, OnDestroy {
  auth = inject(AuthService);
  private api = inject(ApiService);
  stories: Story[] = [];

  /** Visionneuse de stories façon Facebook (null = fermée). */
  viewGroupIdx: number | null = null;
  viewStoryIdx = 0;
  storyProgress = 0;                 // remplissage de la barre active (0–100)
  private storyTimer?: any;
  private readonly STORY_MS = 5000;  // durée d'affichage par story

  ngOnInit() { this.load(); this.loadSeenStories(); }
  ngOnDestroy() { this.clearStoryTimer(); clearTimeout(this.holdTimeout); }

  load() { this.api.stories().subscribe({ next: s => this.stories = s, error: () => {} }); }

  get storyGroups(): StoryGroup[] {
    const map = new Map<string, StoryGroup>();
    for (const s of this.stories) {
      if (!map.has(s.authorId)) {
        map.set(s.authorId, { authorId: s.authorId, authorName: s.authorName, stories: [] });
      }
      map.get(s.authorId)!.stories.push(s);
    }
    return Array.from(map.values());
  }

  onStoryFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.api.uploadStory(file).subscribe({
      next: () => { this.load(); input.value = ''; },
      error: () => input.value = ''
    });
  }

  /** Groupe de stories actuellement visionné (null = fermé). */
  get viewing(): StoryGroup | null {
    return this.viewGroupIdx !== null ? (this.storyGroups[this.viewGroupIdx] ?? null) : null;
  }

  openStory(g: StoryGroup) {
    const idx = this.storyGroups.findIndex(x => x.authorId === g.authorId);
    this.viewGroupIdx = idx >= 0 ? idx : 0;
    this.viewStoryIdx = 0;
    this.startStoryTimer();
  }

  closeStory() {
    this.clearStoryTimer();
    this.viewGroupIdx = null;
  }

  private startStoryTimer() {
    this.storyProgress = 0;
    this.markCurrentStorySeen();
    this.runStoryTimer();
  }

  /** (Re)lance l'intervalle en continuant depuis la progression actuelle. */
  private runStoryTimer() {
    this.clearStoryTimer();
    const step = 100 / (this.STORY_MS / 50);
    this.storyTimer = setInterval(() => {
      this.storyProgress += step;
      if (this.storyProgress >= 100) { this.storyProgress = 100; this.nextStory(); }
    }, 50);
  }

  private clearStoryTimer() {
    if (this.storyTimer) { clearInterval(this.storyTimer); this.storyTimer = undefined; }
  }

  // --- Pause au maintien (comme sur mobile Facebook) ---
  storyPaused = false;
  private holdTimeout?: any;
  private suppressNextZoneClick = false;

  holdStart() {
    // Un maintien > 180 ms met en pause ; un simple tap ne déclenche pas la pause.
    this.holdTimeout = setTimeout(() => {
      this.storyPaused = true;
      this.clearStoryTimer();
    }, 180);
  }

  holdEnd() {
    clearTimeout(this.holdTimeout);
    if (this.storyPaused) {
      this.storyPaused = false;
      this.suppressNextZoneClick = true; // évite que le relâchement navigue
      this.runStoryTimer();
    }
  }

  nextStory() {
    const g = this.viewing;
    if (!g || this.viewGroupIdx === null) return;
    if (this.viewStoryIdx < g.stories.length - 1) {
      this.viewStoryIdx++;
      this.startStoryTimer();
    } else if (this.viewGroupIdx < this.storyGroups.length - 1) {
      // Fin du groupe → on passe à l'auteur suivant (comme Facebook).
      this.viewGroupIdx++;
      this.viewStoryIdx = 0;
      this.startStoryTimer();
    } else {
      this.closeStory();
    }
  }

  prevStory() {
    if (this.viewGroupIdx === null) return;
    if (this.viewStoryIdx > 0) {
      this.viewStoryIdx--;
      this.startStoryTimer();
    } else if (this.viewGroupIdx > 0) {
      this.viewGroupIdx--;
      this.viewStoryIdx = this.storyGroups[this.viewGroupIdx].stories.length - 1;
      this.startStoryTimer();
    } else {
      this.startStoryTimer(); // on relance la première story
    }
  }

  /** Clic sur une zone latérale (ignoré si on vient de relâcher un maintien). */
  zoneClick(dir: 'prev' | 'next') {
    if (this.suppressNextZoneClick) { this.suppressNextZoneClick = false; return; }
    if (dir === 'prev') this.prevStory(); else this.nextStory();
  }

  // --- Stories vues / non vues (persistées en localStorage) ---
  private seenStories = new Set<string>();
  private readonly SEEN_KEY = 'yedpro_seen_stories';

  private loadSeenStories() {
    try {
      const raw = localStorage.getItem(this.SEEN_KEY);
      if (raw) this.seenStories = new Set<string>(JSON.parse(raw));
    } catch { /* stockage indisponible : on ignore */ }
  }

  private markCurrentStorySeen() {
    const g = this.viewing;
    if (!g) return;
    const id = g.stories[this.viewStoryIdx]?.id;
    if (!id || this.seenStories.has(id)) return;
    this.seenStories.add(id);
    try { localStorage.setItem(this.SEEN_KEY, JSON.stringify([...this.seenStories])); } catch {}
  }

  /** Un groupe est « vu » si toutes ses stories ont été vues. */
  isGroupSeen(g: { stories: Story[] }) {
    return g.stories.every(s => this.seenStories.has(s.id));
  }

  // Flèches du clavier : de droite à gauche, la story suivante est à gauche.
  @HostListener('document:keydown.arrowright')
  onArrowRight() { if (this.viewing) { if (IS_RTL) this.prevStory(); else this.nextStory(); } }

  @HostListener('document:keydown.arrowleft')
  onArrowLeft() { if (this.viewing) { if (IS_RTL) this.nextStory(); else this.prevStory(); } }

  @HostListener('document:keydown.escape')
  onEscape() { if (this.viewing) this.closeStory(); }
}
