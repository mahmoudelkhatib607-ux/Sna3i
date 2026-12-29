import { Component, ElementRef, HostListener, OnDestroy, OnInit, ViewChild } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { ReferenceService } from '../../core/services/reference.service';
import { AuthService } from '../../core/services/auth.service';
import { ArtisanCard, City, Contact, Post, PostComment, Story, Trade } from '../../core/models/models';
import { PostMediaComponent } from './post-media.component';
import { PostCardComponent } from './post-card.component';
import { ToastService } from '../../shared/toast.service';
import { MentionInputComponent } from '../../shared/mention-input.component';
import { ChatDockService } from '../messages/chat-dock.component';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { ColorIconComponent, tradeIcon } from '../../shared/color-icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { IS_RTL, t, list } from '../../core/i18n/i18n';

const TRADE_COLORS = ['#1877F2', '#45BD62', '#F5A623', '#E4405F', '#9360F7', '#2ABBA7', '#FB724B', '#0A7CFF', '#8C6B4F', '#FF66BF'];

@Component({
  selector: 'app-feed',
  standalone: true,
  imports: [FormsModule, RouterLink, DatePipe, PostMediaComponent, PostCardComponent, MentionInputComponent, IconComponent, AvatarComponent, ColorIconComponent, I18N],
  template: `
  <div class="home">
    <!-- ============ Colonne gauche : raccourcis ============ -->
    <aside class="home-left">
      @if (auth.isLoggedIn()) {
        @if (auth.isArtisan) {
          <a class="side-item" [routerLink]="['/artisans', auth.userId]">
            <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="36" />
            <span class="side-label strong">{{ auth.fullName() }}</span>
          </a>
        } @else {
          <div class="side-item static">
            <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="36" />
            <span class="side-label strong">{{ auth.fullName() }}</span>
          </div>
        }
      }
      <a class="side-item" routerLink="/search">
        <app-color-icon name="artisans" [size]="36" />
        <span class="side-label">{{ 'Trouver un artisan' | t }}</span>
      </a>
      @if (auth.isLoggedIn()) {
        <a class="side-item" routerLink="/messages">
          <app-color-icon name="messages" [size]="36" />
          <span class="side-label">{{ 'Messages' | t }}</span>
        </a>
        <a class="side-item" routerLink="/demandes">
          <app-color-icon name="jobs" [size]="36" />
          <span class="side-label">{{ 'Demandes de travaux' | t }}</span>
        </a>
        <a class="side-item" routerLink="/agenda">
          <app-color-icon name="agenda" [size]="36" />
          <span class="side-label">{{ 'Agenda' | t }}</span>
        </a>
        <a class="side-item" routerLink="/notifications">
          <app-color-icon name="notifications" [size]="36" />
          <span class="side-label">{{ 'Notifications' | t }}</span>
        </a>
        @if (auth.isArtisan) {
          <a class="side-item" routerLink="/tableau-de-bord">
            <app-color-icon name="dashboard" [size]="36" />
            <span class="side-label">{{ 'Tableau de bord' | t }}</span>
          </a>
          <a class="side-item" routerLink="/profile">
            <app-color-icon name="pro" [size]="36" />
            <span class="side-label">{{ 'Profil professionnel' | t }}</span>
          </a>
          <a class="side-item" routerLink="/verification">
            <app-color-icon name="verify" [size]="36" />
            <span class="side-label">{{ 'Vérification' | t }}</span>
          </a>
        }
        @if (auth.isAdmin) {
          <a class="side-item" routerLink="/admin">
            <app-color-icon name="admin" [size]="36" />
            <span class="side-label">{{ 'Administration' | t }}</span>
          </a>
        }
      } @else {
        <a class="side-item" routerLink="/login">
          <app-color-icon name="login" [size]="36" />
          <span class="side-label">{{ 'Se connecter' | t }}</span>
        </a>
        <a class="side-item" routerLink="/register">
          <app-color-icon name="register" [size]="36" />
          <span class="side-label">{{ 'Créer un compte' | t }}</span>
        </a>
      }

      <div class="side-divider"></div>
      <h3 class="side-title">{{ 'Vos raccourcis métiers' | t }}</h3>
      <button class="side-item compact" [class.active]="tradeId === null" (click)="setTrade(null)">
        <app-color-icon name="trades" [size]="36" />
        <span class="side-label">{{ 'Tous les métiers' | t }}</span>
      </button>
      @for (t of visibleTrades; track t.id) {
        <button class="side-item compact" [class.active]="tradeId === t.id" (click)="setTrade(t.id)">
          @if (tradeIconOf(t.name); as ic) {
            <app-color-icon [name]="ic" [size]="36" />
          } @else {
            <span class="side-ic square" [style.background]="tradeColor(t.id)"><app-icon name="wrench" [size]="18" /></span>
          }
          <span class="side-label">{{ t.name | t }}</span>
        </button>
      }
      @if (trades.length > 6) {
        <button class="side-item compact" (click)="showAllTrades = !showAllTrades">
          <span class="side-ic gray"><app-icon [name]="showAllTrades ? 'chevronUp' : 'chevronDown'" [size]="24" /></span>
          <span class="side-label">{{ (showAllTrades ? 'Voir moins' : 'Voir plus') | t }}</span>
        </button>
      }

      <div class="side-divider"></div>
      <h3 class="side-title">{{ 'Ville' | t }}</h3>
      <div class="side-select">
        <app-icon name="place" [size]="20" />
        <select [ngModel]="cityId" (ngModelChange)="setCity($event)" [attr.aria-label]="'Filtrer par ville' | t">
          <option [ngValue]="null">{{ 'Toute la Tunisie' | t }}</option>
          @for (c of cities; track c.id) { <option [ngValue]="c.id">{{ c.name | t }}</option> }
        </select>
      </div>
      <div class="side-foot">{{ 'YedPro · Artisans de Tunisie © 2026' | t }}</div>
    </aside>

    <!-- ============ Colonne centrale : fil ============ -->
    <section class="home-center">
      <div class="feed">

        @if (tradeId !== null || cityId !== null) {
          <div class="filter-bar">
            <span class="muted">{{ 'Filtré par' | t }}</span>
            @if (tradeId !== null) {
              <button class="chip active" (click)="setTrade(null)">{{ tradeName | t }} <app-icon name="close" [size]="14" /></button>
            }
            @if (cityId !== null) {
              <button class="chip active" (click)="setCity(null)">{{ cityName | t }} <app-icon name="close" [size]="14" /></button>
            }
            <button class="btn btn-flat btn-sm" (click)="clearFilters()">{{ 'Tout effacer' | t }}</button>
          </div>
        }

        <!-- Composer sur une ligne (artisans) / raccourci recherche (clients) -->
        @if (auth.isArtisan) {
          <div class="card composer">
            <a [routerLink]="['/artisans', auth.userId]"><app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" /></a>
            <button class="composer-input" (click)="openComposer()">
              {{ (auth.fullName() ? 'Quoi de neuf, {name} ?' : 'Quoi de neuf ?') | t: { name: firstName(auth.fullName()) } }}
            </button>
            <button class="composer-ic" (click)="openComposer()" [attr.data-tip]="'Photo/vidéo' | t" [attr.aria-label]="'Photo ou vidéo' | t">
              <app-color-icon name="gallery" [size]="28" />
            </button>
            <button class="composer-ic" (click)="openComposer()" [attr.data-tip]="'Réalisation' | t" [attr.aria-label]="'Réalisation' | t">
              <app-color-icon name="pro" [size]="28" />
            </button>
            <button class="composer-ic" (click)="openComposer('bg1')" [attr.data-tip]="'Texte coloré' | t" [attr.aria-label]="'Texte coloré' | t">
              <app-color-icon name="textbg" [size]="28" />
            </button>
          </div>
        } @else if (auth.isLoggedIn()) {
          <div class="card composer">
            <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" />
            <a class="composer-input" routerLink="/demandes" [queryParams]="{ nouvelle: 1 }">
              {{ (auth.fullName() ? 'De quels travaux avez-vous besoin, {name} ?' : 'De quels travaux avez-vous besoin ?') | t: { name: firstName(auth.fullName()) } }}
            </a>
            <a class="composer-ic" routerLink="/search" [attr.data-tip]="'Rechercher' | t" [attr.aria-label]="'Rechercher' | t">
              <app-color-icon name="search" [size]="28" />
            </a>
            <a class="composer-ic" routerLink="/demandes" [queryParams]="{ nouvelle: 1 }" [attr.data-tip]="'Demande de travaux' | t" [attr.aria-label]="'Publier une demande de travaux' | t">
              <app-color-icon name="jobs" [size]="28" />
            </a>
            <a class="composer-ic" routerLink="/agenda" [attr.data-tip]="'Agenda' | t" [attr.aria-label]="'Agenda' | t">
              <app-color-icon name="agenda" [size]="28" />
            </a>
          </div>
        } @else {
          <div class="card welcome">
            <div>
              <h3>{{ 'Bienvenue sur YedPro' | t }}</h3>
              <p class="muted">{{ 'Connectez-vous pour suivre des artisans, commenter leurs réalisations et demander des devis.' | t }}</p>
            </div>
            <div class="welcome-actions">
              <a routerLink="/login" class="btn btn-primary">{{ 'Se connecter' | t }}</a>
              <a routerLink="/register" class="btn btn-green">{{ 'Créer un compte' | t }}</a>
            </div>
          </div>
        }

        <!-- Stories -->
        <div class="stories-wrap">
          <button class="row-nav left" [class.hidden]="storiesStart" (click)="scrollStories(-1)" [attr.aria-label]="'Précédent' | t">
            <app-icon name="chevronLeft" [size]="24" class="rtl-flip" />
          </button>
          <div class="stories" #storiesEl (scroll)="onStoriesScroll()">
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
                <img class="story-bg-img" [src]="g.stories[0].mediaUrl" alt="" />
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
          </div>
          <button class="row-nav right" [class.hidden]="storiesEnd" (click)="scrollStories(1)" [attr.aria-label]="'Suivant' | t">
            <app-icon name="chevronRight" [size]="24" class="rtl-flip" />
          </button>
        </div>

        <!-- Suggestions d'artisans -->
        @if (auth.isLoggedIn() && suggestions.length) {
          <div class="card sg">
            <div class="sg-head">
              <h3>{{ 'Artisans que vous pourriez suivre' | t }}</h3>
              <a routerLink="/search" class="btn btn-flat btn-sm">{{ 'Voir tout' | t }}</a>
            </div>
            <div class="sg-wrap">
              <button class="row-nav left" [class.hidden]="suggStart" (click)="scrollSuggestions(-1)" [attr.aria-label]="'Précédent' | t">
                <app-icon name="chevronLeft" [size]="24" class="rtl-flip" />
              </button>
              <div class="sg-row" #suggEl (scroll)="onSuggScroll()">
                @for (a of suggestions; track a.userId) {
                  <div class="sg-card">
                    <a class="sg-photo" [routerLink]="['/artisans', a.userId]">
                      @if (a.avatarUrl) {
                        <img [src]="a.avatarUrl" alt="" />
                      } @else {
                        <div class="sg-photo-fallback"><app-icon name="person" [size]="96" /></div>
                      }
                    </a>
                    <button class="sg-x" (click)="dismissSuggestion(a)" [attr.aria-label]="'Retirer' | t">
                      <app-icon name="close" [size]="16" />
                    </button>
                    <div class="sg-info">
                      <a class="sg-name" [routerLink]="['/artisans', a.userId]">
                        {{ a.fullName }}
                        @if (a.isVerified) { <span class="verified-badge"><app-icon name="check" [size]="10" /></span> }
                      </a>
                      <div class="sg-sub">{{ tradesOf(a) }}</div>
                      <div class="sg-sub">
                        @if (a.cityName) { {{ a.cityName | t }} }
                        @if (a.reviewsCount) { · <span class="stars">★</span> {{ a.averageRating }} }
                      </div>
                      <button class="btn btn-secondary btn-block" (click)="followSuggestion(a)" [disabled]="followBusy[a.userId]">
                        <app-icon name="personAdd" [size]="18" /> {{ 'Suivre' | t }}
                      </button>
                      <button class="btn btn-ghost btn-block" (click)="dismissSuggestion(a)">{{ 'Retirer' | t }}</button>
                    </div>
                  </div>
                }
              </div>
              <button class="row-nav right" [class.hidden]="suggEnd" (click)="scrollSuggestions(1)" [attr.aria-label]="'Suivant' | t">
                <app-icon name="chevronRight" [size]="24" class="rtl-flip" />
              </button>
            </div>
          </div>
        }

        <!-- Publications -->
        @if (loading) {
          @for (i of [1, 2]; track i) {
            <div class="post skeleton">
              <div class="post-header">
                <div class="sk sk-circle"></div>
                <div class="post-meta"><div class="sk sk-line w40"></div><div class="sk sk-line w25"></div></div>
              </div>
              <div class="sk sk-block"></div>
            </div>
          }
        }

        @for (p of visiblePosts; track p.id) {
          <app-post-card [post]="p" [hideable]="true" [showQuote]="true" (hidden)="hidePost($event)" (removed)="removePost($event)" />
        }
        @if (hiddenCount) {
          <div class="card hidden-note">
            <app-icon name="close" [size]="18" />
            <span>{{ hiddenCount | tn: '{n} publication masquée.' : '{n} publications masquées.' }}</span>
            <button class="btn btn-flat btn-sm" (click)="unhideAll()">{{ 'Annuler' | t }}</button>
          </div>
        }
        @if (!loading && !posts.length) {
          <div class="card empty-state">
            <div class="empty-ic"><app-icon name="photo" [size]="36" /></div>
            <h3>{{ 'Aucune publication' | t }}</h3>
            <p>{{ 'Aucune réalisation ne correspond à ces filtres pour le moment.' | t }}</p>
            @if (tradeId !== null || cityId !== null) {
              <button class="btn btn-secondary" (click)="clearFilters()">{{ 'Effacer les filtres' | t }}</button>
            }
          </div>
        }
      </div>
    </section>

    <!-- Colonne droite vide : garde le fil centré (les contacts sont en bulles flottantes) -->
    <div class="home-spacer" aria-hidden="true"></div>
  </div>

  <!-- Modale « Créer une publication » -->
  @if (composing) {
    <div class="modal-overlay" (click)="closeComposer()">
      <div class="modal pc-modal" (click)="$event.stopPropagation()">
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
                      [placeholder]="'Quoi de neuf, {name} ? (@ pour mentionner)' | t: { name: firstName(auth.fullName()) }" />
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
              <select [(ngModel)]="newCity">
                <option [ngValue]="null" disabled>{{ 'Choisir…' | t }}</option>
                @for (c of cities; track c.id) { <option [ngValue]="c.id">{{ c.name | t }}</option> }
              </select>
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

  <!-- Visionneuse de stories -->
  @if (viewing; as g) {
    <div class="sv-overlay" (click)="closeStory()">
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
  styles: [`
    /* ---------- Mise en page 3 colonnes pleine largeur ---------- */
    .home {
      display: grid; grid-template-columns: 360px minmax(0, 1fr) 360px;
      min-height: calc(100vh - var(--topbar-h));
    }
    .home-left {
      position: sticky; top: var(--topbar-h); align-self: start;
      height: calc(100vh - var(--topbar-h)); overflow-y: auto; padding: 16px 8px 8px;
      scrollbar-color: transparent transparent;
    }
    .home-left:hover { scrollbar-color: #BCC0C4 transparent; }
    .home-left .side-item { min-height: 56px; font-size: 15px; }
    .home-left .side-item.compact { min-height: 52px; }
    .home-center { padding: 16px 32px 32px; min-width: 0; }
    .feed { max-width: 680px; margin: 0 auto; }

    .side-item.static { cursor: default; }
    .side-item.static:hover { background: none; }
    .side-label.strong { font-weight: 600; }
    .side-select {
      display: flex; align-items: center; gap: 8px; padding: 0 8px; color: var(--muted);
    }
    .side-select select { background-color: transparent; border-color: var(--line); font-weight: 500; }
    .side-select select:hover { background-color: var(--hover-bg); }
    .side-hint { font-size: 15px; color: var(--muted); padding: 4px 8px; margin: 0; }

    /* ---------- Barre de filtres actifs ---------- */
    .filter-bar { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin-bottom: 16px; font-size: 15px; }
    .filter-bar .chip { height: 32px; font-size: 14px; }

    /* ---------- Flèches des rangées défilantes ---------- */
    .row-nav {
      position: absolute; top: 50%; transform: translateY(-50%); z-index: 6;
      width: 48px; height: 48px; border-radius: 50%; border: none; cursor: pointer;
      background: #fff; color: var(--muted); box-shadow: 0 2px 8px rgba(0,0,0,.2);
      display: flex; align-items: center; justify-content: center;
    }
    .row-nav:hover { background: var(--hover); }
    .row-nav.hidden { display: none; }
    .row-nav.left { inset-inline-start: 8px; }
    .row-nav.right { inset-inline-end: 8px; }

    /* ---------- Stories ---------- */
    .stories-wrap { position: relative; margin-bottom: 16px; }
    .stories { display: flex; gap: 8px; overflow-x: auto; scrollbar-width: none; scroll-behavior: smooth; }
    .stories::-webkit-scrollbar { display: none; }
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

    /* ---------- Composer ---------- */
    .composer { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; padding: 12px 16px; }
    .composer > a { display: flex; text-decoration: none !important; }
    .composer-input {
      flex: 1; min-width: 0; height: 40px; display: flex; align-items: center; text-align: start;
      background: var(--bg); border: none; border-radius: 20px; padding: 0 12px; margin-inline-end: 4px;
      color: var(--muted); font-size: 17px; cursor: pointer; text-decoration: none !important;
      white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
    }
    .composer-input:hover { background: var(--hover-bg); }
    .composer-ic {
      position: relative; width: 40px; height: 40px; border-radius: 50%; border: none; background: none;
      cursor: pointer; display: flex; align-items: center; justify-content: center; flex-shrink: 0;
      text-decoration: none !important;
    }
    .composer-ic:hover { background: var(--hover); }
    .composer-ic[data-tip]:hover::after {
      content: attr(data-tip); position: absolute; bottom: calc(100% + 6px); left: 50%; transform: translateX(-50%);
      background: rgba(0,0,0,.8); color: #fff; font-size: 12px; white-space: nowrap; padding: 6px 10px;
      border-radius: 8px; pointer-events: none; z-index: 10;
    }

    /* ---------- Outils de publication (··· et ×) ---------- */
    .post-header { position: relative; }
    .post-tools { position: relative; display: flex; align-self: flex-start; gap: 0; margin: -4px 0 0; margin-inline-end: -8px; }
    .post-tools .icon-btn-plain { color: var(--muted); }
    .post-tools .icon-btn-plain.on { background: var(--btn-gray); }
    .post-menu { inset-inline-end: 36px; top: 40px; min-width: 300px; }
    .post-menu .menu-item app-icon { color: var(--ink); }
    .hidden-note { display: flex; align-items: center; gap: 8px; margin-bottom: 16px; color: var(--muted); }
    .hidden-note span { flex: 1; color: var(--ink); }

    .welcome { display: flex; align-items: center; gap: 16px; margin-bottom: 16px; padding: 16px; }
    .welcome h3 { margin: 0 0 4px; font-size: 20px; }
    .welcome p { margin: 0; }
    .welcome-actions { display: flex; flex-direction: column; gap: 8px; flex-shrink: 0; }

    /* ---------- Suggestions ---------- */
    .sg { margin-bottom: 16px; padding: 12px 0 16px; }
    .sg-head { display: flex; align-items: center; justify-content: space-between; padding: 0 16px 12px; }
    .sg-head h3 { margin: 0; font-size: 17px; font-weight: 600; }
    .sg-wrap { position: relative; }
    .sg-row { display: flex; gap: 8px; overflow-x: auto; padding: 0 16px; scrollbar-width: none; scroll-behavior: smooth; }
    .sg-row::-webkit-scrollbar { display: none; }
    .sg-row::after { content: ''; flex: 0 0 8px; }
    .sg-card {
      position: relative; flex: 0 0 200px; border: 1px solid var(--line); border-radius: 8px;
      overflow: hidden; display: flex; flex-direction: column; background: #fff;
    }
    .sg-photo { display: block; width: 100%; aspect-ratio: 1 / 1; background: var(--btn-gray); }
    .sg-photo img { width: 100%; height: 100%; object-fit: cover; display: block; }
    .sg-photo-fallback {
      width: 100%; height: 100%; display: flex; align-items: flex-end; justify-content: center;
      color: #BCC0C4; overflow: hidden;
    }
    .sg-photo-fallback app-icon { transform: translateY(10%) scale(1.5); }
    .sg-x {
      position: absolute; top: 8px; inset-inline-end: 8px; width: 28px; height: 28px; border-radius: 50%;
      border: none; cursor: pointer; background: rgba(0,0,0,.45); color: #fff;
      display: flex; align-items: center; justify-content: center;
    }
    .sg-x:hover { background: rgba(0,0,0,.6); }
    .sg-info { padding: 10px 12px 12px; display: flex; flex-direction: column; gap: 2px; flex: 1; }
    .sg-name {
      font-weight: 600; font-size: 17px; color: var(--ink); line-height: 1.2;
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden;
    }
    .sg-name:hover { text-decoration: underline; }
    .sg-sub { font-size: 13px; color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; min-height: 17px; }
    .sg-info .btn { margin-top: 6px; }
    .sg-info .btn + .btn { margin-top: 6px; }

    /* ---------- Squelettes de chargement ---------- */
    .skeleton { padding-bottom: 16px; }
    .sk { background: linear-gradient(90deg, #E4E6EB 25%, #F0F2F5 50%, #E4E6EB 75%); background-size: 200% 100%; animation: sk 1.2s infinite; }
    @keyframes sk { from { background-position: 200% 0; } to { background-position: -200% 0; } }
    .sk-circle { width: 40px; height: 40px; border-radius: 50%; }
    .sk-line { height: 10px; border-radius: 5px; margin: 6px 0; }
    .w40 { width: 40%; } .w25 { width: 25%; }
    .sk-block { height: 240px; margin: 12px 16px 0; border-radius: 8px; }

    .post-actions.no-stats { margin-top: 8px; }

    /* ---------- Modale création ---------- */
    .pc-modal { max-width: 500px; }
    .pc-body { padding: 16px; overflow-y: auto; position: relative; }
    .pc-body.drag { outline: 2px dashed var(--blue); outline-offset: -8px; border-radius: 10px; }
    .pc-textwrap { border-radius: 8px; transition: background .15s; }
    .pc-textwrap.on-bg { min-height: 220px; display: flex; align-items: center; justify-content: center; padding: 16px; }
    .pc-text {
      width: 100%; border: none; outline: none; box-shadow: none; resize: none; font-size: 24px; padding: 0;
      font-family: inherit; color: var(--ink); min-height: 120px; background: transparent;
    }
    .pc-text:focus { box-shadow: none; }
    .pc-text.centered { color: #fff; text-align: center; font-size: 28px; font-weight: 700; min-height: auto; }
    .pc-text.centered::placeholder { color: rgba(255,255,255,.85); }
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

    /* ---------- Modale commentaires ---------- */
    .cmodal { max-width: 700px; max-height: 90vh; }
    .cmodal-scroll { overflow-y: auto; padding: 12px 16px; flex: 1; }
    .cmodal-post { border-bottom: 1px solid var(--line); margin-bottom: 8px; }
    .cmodal-post app-post-media { display: block; margin: 0 -16px; }
    .cm-bg { margin: 8px -16px 0; min-height: 220px; font-size: 26px; }
    .cmodal-count { display: flex; justify-content: space-between; color: var(--muted); font-size: 15px; padding: 10px 0; }
    .cm-empty { display: flex; flex-direction: column; align-items: center; gap: 4px; color: var(--muted); padding: 24px 0; }
    .cm-empty strong { color: var(--ink); font-size: 17px; margin-top: 4px; }
    .cmodal-compose { display: flex; gap: 8px; align-items: center; padding: 8px 16px 12px; border-top: 1px solid var(--line-soft); }
    .cm-input { flex: 1; position: relative; display: flex; align-items: center; }
    .cm-input input { padding-inline-end: 44px; }
    .cm-send {
      position: absolute; inset-inline-end: 4px; width: 32px; height: 32px; border: none; border-radius: 50%;
      background: none; color: var(--blue); cursor: pointer; display: flex; align-items: center; justify-content: center;
    }
    .cm-send:hover:not(:disabled) { background: var(--btn-gray); }
    .cm-send:disabled { color: #BCC0C4; cursor: default; }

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

    /* ---------- Responsive ---------- */
    @media (max-width: 1260px) {
      .home { grid-template-columns: 300px minmax(0, 1fr) 300px; }
      .home-center { padding: 16px 16px 32px; }
    }
    @media (max-width: 1100px) {
      .home { grid-template-columns: 280px minmax(0, 1fr); }
      .home-spacer { display: none; }
      .home-center { padding-inline-end: 88px; }   /* place pour les bulles de contacts */
    }
    @media (max-width: 900px) {
      .home { grid-template-columns: minmax(0, 1fr); }
      .home-left { display: none; }
      .home-center { padding: 12px 8px 24px; }
    }
    @media (max-width: 640px) {
      .sv-arrow { display: none; }
      .sv-overlay { gap: 0; }
      .composer-ic { width: 36px; height: 36px; }
      .welcome { flex-direction: column; align-items: stretch; }
    }
  `]
})
export class FeedComponent implements OnInit, OnDestroy {
  posts: Post[] = [];
  trades: Trade[] = [];
  cities: City[] = [];
  stories: Story[] = [];
  contacts: Contact[] = [];
  suggestions: ArtisanCard[] = [];
  followBusy: Record<string, boolean> = {};

  @ViewChild('storiesEl') storiesEl?: ElementRef<HTMLElement>;
  @ViewChild('suggEl') suggEl?: ElementRef<HTMLElement>;
  storiesStart = true; storiesEnd = true;
  suggStart = true; suggEnd = true;

  scrollStories(dir: number) { this.scrollRow(this.storiesEl, dir, 360); }
  scrollSuggestions(dir: number) { this.scrollRow(this.suggEl, dir, 360); }
  private scrollRow(ref: ElementRef<HTMLElement> | undefined, dir: number, amount: number) {
    // De droite à gauche (arabe), « suivant » fait défiler la rangée vers la gauche.
    ref?.nativeElement.scrollBy({ left: dir * amount * (IS_RTL ? -1 : 1), behavior: 'smooth' });
  }

  onStoriesScroll() { const e = this.edges(this.storiesEl); this.storiesStart = e.start; this.storiesEnd = e.end; }
  onSuggScroll() { const e = this.edges(this.suggEl); this.suggStart = e.start; this.suggEnd = e.end; }

  /** Recalcule l'état des bords (après chargement/rendu des listes). */
  refreshEdges() {
    setTimeout(() => { this.onStoriesScroll(); this.onSuggScroll(); }, 0);
  }
  private edges(ref?: ElementRef<HTMLElement>) {
    const el = ref?.nativeElement;
    if (!el) return { start: true, end: true };
    const x = Math.abs(el.scrollLeft); // négatif de droite à gauche
    return {
      start: x <= 1,
      end: x + el.clientWidth >= el.scrollWidth - 1
    };
  }
  tradeId: number | null = null;
  cityId: number | null = null;
  loading = false;
  composing = false;
  newDesc = '';
  newTrade: number | null = null;
  newCity: number | null = null;
  selectedFiles: File[] = [];
  previewUrls: string[] = [];
  uploading = false;


  /** Visionneuse de stories façon Facebook (null = fermée). */
  viewGroupIdx: number | null = null;
  viewStoryIdx = 0;
  storyProgress = 0;                 // remplissage de la barre active (0–100)
  private storyTimer?: any;
  private readonly STORY_MS = 5000;  // durée d'affichage par story


  constructor(
    private api: ApiService,
    private ref: ReferenceService,
    public auth: AuthService,
    private dock: ChatDockService,
    private toast: ToastService
  ) {}

  openChat(c: Contact) {
    this.dock.openWith(c.userId, c.fullName, c.avatarUrl);
  }

  get storyGroups(): { authorId: string; authorName: string; stories: Story[] }[] {
    const map = new Map<string, { authorId: string; authorName: string; stories: Story[] }>();
    for (const s of this.stories) {
      if (!map.has(s.authorId)) {
        map.set(s.authorId, { authorId: s.authorId, authorName: s.authorName, stories: [] });
      }
      map.get(s.authorId)!.stories.push(s);
    }
    return Array.from(map.values());
  }

  ngOnInit() {
    this.ref.trades$.subscribe(t => this.trades = t);
    this.ref.cities$.subscribe(c => this.cities = c);
    this.load();
    this.loadStories();
    this.loadContacts();
    this.loadSeenStories();
  }

  loadContacts() {
    if (!this.auth.isLoggedIn()) { this.contacts = []; this.suggestions = []; return; }
    this.api.following().subscribe({
      next: c => this.contacts = c,
      error: () => this.contacts = []
    });
    this.api.suggestions().subscribe({
      next: s => { this.suggestions = s; this.refreshEdges(); },
      error: () => this.suggestions = []
    });
  }

  /** Suit un artisan suggéré, le retire des suggestions et rafraîchit les contacts. */
  followSuggestion(a: ArtisanCard) {
    if (this.followBusy[a.userId]) return;
    this.followBusy[a.userId] = true;
    this.api.follow(a.userId).subscribe({
      next: () => {
        this.suggestions = this.suggestions.filter(s => s.userId !== a.userId);
        this.followBusy[a.userId] = false;
        this.api.following().subscribe({ next: c => this.contacts = c, error: () => {} });
        this.dock.loadContacts(); // met à jour les bulles de contacts flottantes
      },
      error: () => this.followBusy[a.userId] = false
    });
  }

  load() {
    this.loading = true;
    this.api.feed({ tradeId: this.tradeId ?? undefined, cityId: this.cityId ?? undefined })
      .subscribe({
        next: p => { this.posts = p; this.loading = false; },
        error: () => this.loading = false
      });
  }

  loadStories() {
    this.api.stories().subscribe({ next: s => { this.stories = s; this.refreshEdges(); }, error: () => {} });
  }

  openComposer(background: string | null = null) {
    this.composing = true;
    if (background && !this.selectedFiles.length) this.newBackground = background;
    // Valeurs par défaut pratiques (premier métier/ville si non choisis).
    if (this.newTrade == null && this.trades.length) this.newTrade = this.trades[0].id;
    if (this.newCity == null && this.cities.length) this.newCity = this.cities[0].id;
  }

  closeComposer() {
    if (this.uploading) return;
    this.composing = false;
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    if (this.viewing) this.closeStory();
    else if (this.composing) this.closeComposer();
  }

  onFilesSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    this.addFiles(input.files);
    input.value = '';
  }

  /** Ajoute des fichiers (depuis l'input ou le glisser-déposer), max 10. */
  private addFiles(files: FileList | File[] | null) {
    if (!files) return;
    for (const f of Array.from(files)) {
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
    this.addFiles(ev.dataTransfer?.files ?? null);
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
      this.load();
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

  onStoryFile(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.api.uploadStory(file).subscribe({
      next: () => { this.loadStories(); input.value = ''; },
      error: () => input.value = ''
    });
  }

  /** Groupe de stories actuellement visionné (null = fermé). */
  get viewing(): { authorId: string; authorName: string; stories: Story[] } | null {
    return this.viewGroupIdx !== null ? (this.storyGroups[this.viewGroupIdx] ?? null) : null;
  }

  openStory(g: { authorId: string; authorName: string; stories: Story[] }) {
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

  ngOnDestroy() { this.clearStoryTimer(); }

  initials(name: string) {
    return (name || '?').split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();
  }
  firstName(name: string) { return (name || '').split(' ')[0]; }

  // --- Raccourcis de filtres (colonne gauche) ---
  showAllTrades = false;
  get visibleTrades(): Trade[] { return this.showAllTrades ? this.trades : this.trades.slice(0, 6); }
  get tradeName() { return this.trades.find(t => t.id === this.tradeId)?.name ?? ''; }
  get cityName() { return this.cities.find(c => c.id === this.cityId)?.name ?? ''; }
  /** Métiers d'un artisan suggéré, traduits (« Artisan » s'il n'en a pas). */
  tradesOf(a: ArtisanCard) { return list(a.trades.map(x => t(x))) || t('Artisan'); }
  tradeColor(id: number) { return TRADE_COLORS[id % TRADE_COLORS.length]; }
  /** Vignette illustrée du métier (null → carré coloré + clé par défaut). */
  tradeIconOf(name: string) { return tradeIcon(name); }
  setTrade(id: number | null) {
    if (this.tradeId === id) return;
    this.tradeId = id;
    this.load();
  }
  setCity(id: number | null) {
    if (this.cityId === id) return;
    this.cityId = id;
    this.load();
  }
  clearFilters() {
    this.tradeId = null;
    this.cityId = null;
    this.load();
  }

  /** Masque une suggestion (sans la suivre). */
  dismissSuggestion(a: ArtisanCard) {
    this.suggestions = this.suggestions.filter(s => s.userId !== a.userId);
    this.refreshEdges();
  }

  @ViewChild('descInput') descInput?: MentionInputComponent;

  // --- Masquage des publications (enregistré côté serveur) ---
  private hiddenPosts = new Set<string>();
  get visiblePosts(): Post[] { return this.posts.filter(p => !this.hiddenPosts.has(p.id)); }
  get hiddenCount() { return this.posts.filter(p => this.hiddenPosts.has(p.id)).length; }
  hidePost(p: Post) {
    this.hiddenPosts.add(p.id);
    this.toast.show(t('Publication masquée. Vous verrez moins de publications de ce type.'), {
      label: t('Annuler'), run: () => this.unhide([p.id])
    });
  }
  unhideAll() { this.unhide([...this.hiddenPosts]); }
  private unhide(ids: string[]) {
    ids.forEach(id => this.api.unhidePost(id).subscribe({ next: () => this.hiddenPosts.delete(id) }));
  }
  /** Publication supprimée ou auteur bloqué : on retire ses publications du fil. */
  removePost(p: Post) {
    const blocked = p.authorId !== this.auth.userId;
    this.posts = this.posts.filter(x => x.id !== p.id && !(blocked && (x.authorId === p.authorId || x.sharedPost?.authorId === p.authorId)));
    if (blocked) { this.loadStories(); this.loadContacts(); this.dock.loadContacts(); }
  }
}
