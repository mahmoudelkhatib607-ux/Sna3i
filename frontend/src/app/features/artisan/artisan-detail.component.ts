import { Component, OnDestroy, OnInit, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DatePipe } from '@angular/common';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { ArtisanDetail, Post } from '../../core/models/models';
import { PresenceService } from '../../core/services/presence.service';
import { DialogService } from '../../shared/dialogs.component';
import { ToastService } from '../../shared/toast.service';
import { PostCardComponent } from '../feed/post-card.component';
import { IconComponent } from '../../shared/icon.component';
import { AvatarComponent } from '../../shared/avatar.component';
import { BeforeAfterComponent } from '../../shared/before-after.component';
import { BookingComponent } from '../agenda/booking.component';
import { PortfolioItem } from '../../core/models/models';
import { Subscription, switchMap } from 'rxjs';
import { ViewportService } from '../../core/services/viewport.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t, list } from '../../core/i18n/i18n';
import { shrinkImage } from '../../core/services/image-resize';
import { PageMeta } from '../../core/services/page-meta.service';
import { tradeAt } from '../../core/i18n/trade-place';
import { artisanLink } from '../../shared/share-link';
import { apiError } from '../../core/http/api-error';

@Component({
  selector: 'app-artisan-detail',
  standalone: true,
  imports: [FormsModule, DatePipe, RouterLink, PostCardComponent, IconComponent, AvatarComponent, BeforeAfterComponent, BookingComponent, I18N],
  host: { '(document:click)': 'moreOpen = false' },
  template: `
  @if (a) {
    <div class="pf">
      <!-- Bandeau blanc : couverture, identité, actions, onglets -->
      <div class="pf-top">
        <div class="pf-top-inner">
          <div class="cover">
            <div class="cover-pattern"></div>
          </div>
          <div class="head">
            <div class="avatar-ring">
              <app-avatar [name]="a.fullName" [src]="a.avatarUrl" [size]="view.mobile() ? 150 : 168" [online]="!a.blockedByMe && presence.isOnline(a.userId)" />
              @if (isMe) { <a class="pf-cam" routerLink="/profile" [attr.aria-label]="'Modifier ma photo' | t"><app-icon name="camera" [size]="22" /></a> }
            </div>
            <div class="id">
              <h1>
                {{ a.fullName }}
                @if (a.isVerified) { <span class="verified-badge big" [title]="'Artisan vérifié' | t"><app-icon name="check" [size]="14" /></span> }
              </h1>
              <div class="followers">
                <strong>{{ a.followersCount }}</strong> {{ a.followersCount | tn: 'abonné' : 'abonnés' }}
                @if (a.reviewsCount) { · <span class="stars">★</span> {{ a.averageRating }} ({{ a.reviewsCount | tn: '{n} avis' : '{n} avis' }}) }
                @if (!isMe && !a.blockedByMe && presence.label(a.userId); as st) { · <span class="pf-presence" [class.on]="presence.isOnline(a.userId)">{{ st }}</span> }
              </div>
              <div class="trade-chips">
                @for (tr of a.trades; track tr) { <span class="badge badge-trade">{{ tr | t }}</span> }
                <span class="badge" [class.badge-avail]="a.availability===0" [class.badge-busy]="a.availability===1">
                  ● {{ (a.availability === 0 ? 'Disponible' : 'Occupé') | t }}
                </span>
                @if (a.acceptsUrgent) { <span class="badge pf-urgent"><app-icon name="flash" [size]="12" /> {{ 'Urgences acceptées' | t }}</span> }
              </div>
              @if (a.responseTimeLabel || a.phoneVerified) {
                <div class="pf-trust">
                  @if (a.responseTimeLabel) { <span [class.fast]="a.fastResponder"><app-icon name="timer" [size]="15" /> {{ a.responseTimeLabel | t }}</span> }
                  @if (a.phoneVerified) { <span><app-icon name="phoneCheck" [size]="15" /> {{ 'Téléphone confirmé' | t }}</span> }
                </div>
              }
              @if (a.bio) { <p class="pf-bio" dir="auto">{{ a.bio }}</p> }
            </div>
            <div class="actions" [class.has-more]="canContact">
              @if (isMe) {
                <a class="btn btn-primary" routerLink="/profile"><app-icon name="edit" [size]="16" /> {{ 'Modifier le profil' | t }}</a>
              } @else if (canContact && a.blockedByMe) {
                <button class="btn btn-secondary" [disabled]="blockBusy" (click)="unblock()"><app-icon name="block" [size]="16" /> {{ 'Débloquer' | t }}</button>
              } @else if (canContact) {
                @if (a.isFollowedByMe) {
                  <button class="btn btn-ghost" [disabled]="followBusy" (click)="toggleFollow()">
                    <app-icon name="check" [size]="16" /> {{ 'Abonné' | t }}
                  </button>
                } @else {
                  <button class="btn btn-primary" [disabled]="followBusy" (click)="toggleFollow()">
                    <app-icon name="personAdd" [size]="16" /> {{ 'Suivre' | t }}
                  </button>
                }
                <button class="btn btn-ghost" (click)="contact()"><app-icon name="chat" [size]="16" /> {{ 'Message' | t }}</button>
                <button class="btn btn-ghost pf-row2" (click)="booking = true"><app-icon name="calendar" [size]="16" /> {{ 'Rendez-vous' | t }}</button>
                <button class="btn btn-secondary pf-row2" (click)="contact()"><app-icon name="quote" [size]="16" /> {{ 'Demander un devis' | t }}</button>
              } @else if (!auth.isLoggedIn()) {
                <a class="btn btn-primary" routerLink="/login"><app-icon name="personAdd" [size]="16" /> {{ 'Suivre' | t }}</a>
                <a class="btn btn-ghost" routerLink="/login"><app-icon name="calendar" [size]="16" /> {{ 'Rendez-vous' | t }}</a>
              }
              @if (!a.blockedByMe) {
                <button class="btn btn-ghost pf-share" (click)="share()"><app-icon name="share" [size]="16" /> {{ 'Partager' | t }}</button>
              }
              @if (canContact) {
                <div class="pf-more" (click)="$event.stopPropagation()">
                  <button class="btn btn-ghost pf-more-btn" (click)="moreOpen = !moreOpen" [attr.aria-label]="'Plus d’options' | t"><app-icon name="more" [size]="18" /></button>
                  @if (moreOpen) {
                    <div class="menu-pop pf-more-menu">
                      @if (view.mobile() && !a.blockedByMe) { <button class="menu-item" (click)="moreOpen = false; share()"><app-icon name="share" [size]="20" /> {{ 'Partager' | t }}</button> }
                      <button class="menu-item" (click)="report()"><app-icon name="flag" [size]="20" /> {{ 'Signaler le profil' | t }}</button>
                      @if (!a.blockedByMe) {
                        <button class="menu-item" (click)="block()"><app-icon name="block" [size]="20" /> {{ 'Bloquer' | t }}</button>
                      } @else {
                        <button class="menu-item" (click)="unblock()"><app-icon name="block" [size]="20" /> {{ 'Débloquer' | t }}</button>
                      }
                    </div>
                  }
                </div>
              }
            </div>
          </div>
          <div class="divider" style="margin:0 16px"></div>
          <nav class="tabs">
            <button [class.active]="tab==='posts'" (click)="tab='posts'">{{ 'Publications' | t }}</button>
            <button [class.active]="tab==='photos'" (click)="tab='photos'">{{ 'Photos' | t }}</button>
            @if (a.beforeAfter.length || isMe) {
              <button [class.active]="tab==='beforeAfter'" (click)="tab='beforeAfter'">{{ 'Avant / Après' | t }} <span class="count">{{ a.beforeAfter.length }}</span></button>
            }
            <button [class.active]="tab==='reviews'" (click)="tab='reviews'">{{ 'Avis' | t }} <span class="count">{{ a.reviewsCount }}</span></button>
          </nav>
        </div>
      </div>

      <div class="pf-body">
        <aside class="pf-side" [class.m-hide]="tab !== 'posts'">
          <div class="card">
            <h2 class="card-title">{{ 'Intro' | t }}</h2>
            @if (a.bio && !view.mobile()) { <p class="bio" dir="auto">{{ a.bio }}</p> <div class="divider"></div> }
            <div class="intro-row"><app-icon name="work" [size]="20" /><span>{{ tradesLabel }}</span></div>
            <div class="intro-row"><app-icon name="place" [size]="20" /><span [innerHTML]="'Habite à <strong>{city}</strong>' | thtml: { city: (a.cityName | t) || '—' }"></span></div>
            <div class="intro-row"><app-icon name="clock" [size]="20" /><span [innerHTML]="(a.yearsExperience > 1 ? '<strong>{n}</strong> ans d’expérience' : '<strong>{n}</strong> an d’expérience') | thtml: { n: a.yearsExperience }"></span></div>
            <div class="intro-row"><app-icon name="star" [size]="20" /><span [innerHTML]="'Note de <strong>{note}</strong> sur {n} avis' | thtml: { note: a.averageRating, n: a.reviewsCount }"></span></div>
            <div class="intro-row"><app-icon name="people" [size]="20" /><span [innerHTML]="(a.followersCount > 1 ? 'Suivi par <strong>{n}</strong> personnes' : 'Suivi par <strong>{n}</strong> personne') | thtml: { n: a.followersCount }"></span></div>
            @if (a.isVerified) {
              <div class="intro-row"><app-icon name="shield" [size]="20" /><span>{{ 'Artisan vérifié par YedPro' | t }}</span></div>
            }
            @if (a.responseTimeLabel) {
              <div class="intro-row"><app-icon name="timer" [size]="20" /><span>{{ a.responseTimeLabel | t }}</span></div>
            }
            @if (a.acceptsUrgent) {
              <div class="intro-row"><app-icon name="flash" [size]="20" /><span [innerHTML]="'Intervient en <strong>urgence</strong>' | thtml"></span></div>
            }
          </div>

          @if (photos.length) {
            <div class="card">
              <div class="card-head">
                <h2 class="card-title">{{ 'Photos' | t }}</h2>
                <button class="btn btn-flat btn-sm" (click)="tab='photos'">{{ 'Toutes les photos' | t }}</button>
              </div>
              <div class="photo-grid">
                @for (url of photos.slice(0, 9); track url) {
                  <img [src]="url" alt="" loading="lazy" (click)="tab='photos'" />
                }
              </div>
            </div>
          }
        </aside>

        <section class="pf-main">
          @if (tab==='posts') {
            @if (!a.portfolio.length && !a.blockedByMe) {
              <div class="card empty-state">
                <div class="empty-ic"><app-icon name="photo" [size]="36" /></div>
                <h3>{{ 'Aucune publication' | t }}</h3>
                <p>{{ (isMe ? 'Partagez vos réalisations depuis l’accueil.' : 'Cet artisan n’a encore rien publié.') | t }}</p>
              </div>
            }
            @if (a.blockedByMe) {
              <div class="card empty-state">
                <div class="empty-ic"><app-icon name="block" [size]="36" /></div>
                <h3>{{ 'Vous avez bloqué {name}' | t: { name: a.fullName } }}</h3>
                <p>{{ 'Débloquez cette personne pour voir ses publications et la contacter.' | t }}</p>
              </div>
            }
            @for (p of a.portfolio; track p.id) {
              <app-post-card [post]="p" (removed)="onPostRemoved(p)"></app-post-card>
            }
          }

          @if (tab==='photos') {
            <div class="card">
              <h2 class="card-title">{{ 'Photos' | t }}</h2>
              @if (photos.length) {
                <div class="photo-grid big">
                  @for (url of photos; track url) { <img [src]="url" alt="" loading="lazy" /> }
                </div>
              } @else {
                <p class="muted">{{ 'Aucune photo pour le moment.' | t }}</p>
              }
            </div>
          }

          @if (tab==='beforeAfter') {
            @if (isMe) {
              <div class="card ba-form">
                <h2 class="card-title">{{ 'Ajouter une réalisation avant / après' | t }}</h2>
                <div class="ba-picks">
                  @for (k of ['before', 'after']; track k) {
                    <label class="ba-pick" [class.has]="baPreview[k]">
                      @if (baPreview[k]) { <img [src]="baPreview[k]" alt="" /> } @else { <app-icon name="photo" [size]="28" /> }
                      <span>{{ (k === 'before' ? 'Photo avant' : 'Photo après') | t }}</span>
                      <input type="file" accept="image/*" hidden (change)="pickBa($event, k)" />
                    </label>
                  }
                </div>
                <input [(ngModel)]="baTitle" maxlength="120" [placeholder]="'Titre (ex. : Rénovation d’une façade à La Marsa)' | t" dir="auto" />
                <textarea [(ngModel)]="baDesc" maxlength="1000" rows="2" [placeholder]="'Description (facultatif)' | t" class="ba-desc" dir="auto"></textarea>
                @if (baError) { <div class="error">{{ baError }}</div> }
                <div class="ba-form-actions">
                  <button class="btn btn-primary" [disabled]="baBusy || !baFiles['before'] || !baFiles['after'] || baTitle.trim().length < 2" (click)="saveBa()">
                    {{ (baBusy ? 'Envoi…' : 'Publier la réalisation') | t }}
                  </button>
                </div>
              </div>
            }
            @for (it of a.beforeAfter; track it.id) {
              <div class="card ba-card">
                <app-before-after [before]="it.beforeUrl" [after]="it.afterUrl" [label]="it.title" />
                <div class="ba-body">
                  <div>
                    <strong dir="auto">{{ it.title }}</strong>
                    @if (it.description) { <p dir="auto">{{ it.description }}</p> }
                    <span class="small muted">{{ it.createdAt | date:'d MMMM y' }}</span>
                  </div>
                  @if (isMe) { <button class="icon-btn-plain" (click)="deleteBa(it)" [attr.aria-label]="'Supprimer la réalisation' | t"><app-icon name="trash" [size]="18" /></button> }
                </div>
              </div>
            }
            @if (!a.beforeAfter.length && !isMe) {
              <div class="card empty-state"><p class="muted">{{ 'Aucune réalisation avant / après.' | t }}</p></div>
            }
          }

          @if (tab==='reviews') {
            @if (canReview) {
              <div class="card review-form">
                <div class="rf-verified"><app-icon name="shield" [size]="16" /> <span [innerHTML]="'Votre avis sera publié comme <strong>avis vérifié</strong> : vous avez accepté un devis de {name}.' | thtml: { name: firstName(a.fullName) }"></span></div>
                <div class="rf-head">
                  <app-avatar [name]="auth.fullName()" [src]="auth.avatarUrl()" [size]="40" />
                  <div>
                    <strong>{{ 'Recommandez-vous {name} ?' | t: { name: firstName(a.fullName) } }}</strong>
                    <div class="rf-stars">
                      @for (s of [1,2,3,4,5]; track s) {
                        <button type="button" [class.on]="s <= myRating" (click)="myRating=s" [attr.aria-label]="s | tn: '{n} étoile' : '{n} étoiles'">
                          <app-icon name="star" [size]="28" />
                        </button>
                      }
                    </div>
                  </div>
                </div>
                <textarea [(ngModel)]="myComment" [placeholder]="'Décrivez votre expérience…' | t" rows="3" dir="auto"></textarea>
                @if (reviewError) { <div class="error">{{ reviewError }}</div> }
                <div style="text-align:end;margin-top:8px">
                  <button class="btn btn-primary" [disabled]="!myRating" (click)="submitReview()">{{ 'Publier mon avis' | t }}</button>
                </div>
              </div>
            }
            @else if (reviewHint) {
              <div class="card rf-hint">
                <span class="rf-hint-ic"><app-icon name="shield" [size]="20" /></span>
                <div>
                  <strong>{{ 'Des avis 100 % vérifiés' | t }}</strong>
                  <p class="muted">{{ 'Sur YedPro, seuls les clients ayant accepté un devis de {name} peuvent laisser un avis. Demandez un devis pour travailler avec {name}.' | t: { name: firstName(a.fullName) } }}</p>
                  <button class="btn btn-secondary btn-sm" (click)="contact()"><app-icon name="quote" [size]="16" /> {{ 'Demander un devis' | t }}</button>
                </div>
              </div>
            }
            <div class="card">
              <h2 class="card-title">{{ 'Avis' | t }}
                @if (a.reviewsCount) { <span class="muted rating-sum">· <span class="stars">★</span> {{ '{note} sur 5' | t: { note: a.averageRating } }}</span> }
              </h2>
              @for (r of a.reviews; track r.id) {
                <div class="review">
                  <app-avatar [name]="r.clientName" [size]="40" />
                  <div class="review-main">
                    <div class="review-top">
                      <strong>{{ r.clientName }}</strong>
                      <span class="stars">{{ stars(r.rating) }}</span>
                      @if (r.isVerified) { <span class="rv-badge" [title]="'Avis laissé après un devis accepté' | t"><app-icon name="check" [size]="12" /> {{ 'Avis vérifié' | t }}</span> }
                    </div>
                    @if (r.comment) { <p dir="auto">{{ r.comment }}</p> }
                    <div class="small muted">{{ r.createdAt | date:'d MMMM y' }}</div>
                  </div>
                </div>
              }
              @if (!a.reviews.length) { <p class="muted">{{ 'Pas encore d’avis.' | t }}</p> }
            </div>
          }
        </section>
      </div>
    </div>
    @if (booking) { <app-booking [artisanId]="a.userId" [artisanName]="a.fullName" (closed)="booking = false" /> }
  } @else if (loading) {
    <div class="container"><div class="card empty-state"><p>{{ 'Chargement…' | t }}</p></div></div>
  } @else {
    <div class="container">
      <div class="card empty-state">
        <div class="empty-ic"><app-icon name="person" [size]="36" /></div>
        <h3>{{ 'Ce profil n’est pas disponible' | t }}</h3>
        <p>{{ 'Le lien est peut-être incorrect ou le profil a été supprimé.' | t }}</p>
        <a routerLink="/feed" class="btn btn-primary">{{ 'Retour à l’accueil' | t }}</a>
      </div>
    </div>
  }
  `,
  styles: [`
    .pf-urgent { background: #FDE7EA; color: #C4122F; }
    .pf-trust { display: flex; flex-wrap: wrap; gap: 14px; margin-top: 8px; font-size: 14px; color: var(--muted); }
    .pf-trust span { display: inline-flex; align-items: center; gap: 4px; }
    .pf-trust .fast { color: #1E7B34; font-weight: 600; }
    .ba-form { padding: 16px; }
    .ba-picks { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-bottom: 10px; }
    .ba-pick { position: relative; aspect-ratio: 4 / 3; border: 1px dashed var(--line); border-radius: 8px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 4px; color: var(--muted); cursor: pointer; overflow: hidden; margin: 0; }
    .ba-pick:hover { background: var(--hover); }
    .ba-pick img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
    .ba-pick.has span { position: relative; background: rgba(0,0,0,.6); color: #fff; padding: 2px 8px; border-radius: 10px; }
    .ba-desc { margin-top: 8px; }
    .ba-form-actions { display: flex; justify-content: flex-end; margin-top: 10px; }
    .pf-main > .ba-card { padding: 0; overflow: hidden; }
    .ba-body { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; padding: 12px 16px; }
    .ba-body p { margin: 4px 0; }
    .pf-presence { color: var(--muted); }
    .pf-presence.on { color: #31A24C; font-weight: 600; }
    .pf-more { position: relative; }
    .pf-more-btn { padding: 0 12px; }
    .pf-more-menu { inset-inline-end: 0; top: 44px; min-width: 240px; z-index: 30; }
    .pf-more-menu .menu-item app-icon { color: var(--ink); }
    .rv-badge { display: inline-flex; align-items: center; gap: 3px; font-size: 12px; font-weight: 600; color: #31A24C; background: #E7F3E8; border-radius: 10px; padding-block: 1px; padding-inline: 6px 8px; }
    .rf-verified { display: flex; gap: 6px; align-items: center; font-size: 13px; color: #31A24C; background: #E7F3E8; border-radius: 6px; padding: 6px 10px; margin-bottom: 10px; }
    .rf-hint { display: flex; gap: 12px; align-items: flex-start; padding: 16px; }
    .rf-hint p { margin: 4px 0 10px; font-size: 14px; }
    .rf-hint-ic { width: 40px; height: 40px; border-radius: 50%; background: #E7F3E8; color: #31A24C; display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; }
    .pf-top { background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.1); }
    .pf-top-inner { max-width: 1100px; margin: 0 auto; }
    .cover {
      position: relative; height: 380px; border-radius: 0 0 8px 8px; overflow: hidden;
      background: linear-gradient(120deg, #0B3F8C 0%, #1877F2 45%, #3FA2FF 75%, #F5A623 120%);
    }
    .cover-pattern {
      position: absolute; inset: 0; opacity: .12;
      background-image: radial-gradient(#fff 1.5px, transparent 1.5px);
      background-size: 22px 22px;
    }
    .cover::after {
      content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 40%;
      background: linear-gradient(to top, rgba(0,0,0,.25), transparent);
    }
    .head { display: flex; align-items: flex-end; gap: 16px; padding: 0 32px 16px; margin-top: -84px; position: relative; z-index: 1; flex-wrap: wrap; }
    .avatar-ring { border-radius: 50%; padding: 4px; background: #fff; display: flex; }
    .id { flex: 1; min-width: 240px; padding-bottom: 8px; }
    .id h1 { margin: 0; font-size: 32px; font-weight: 700; display: flex; align-items: center; gap: 4px; }
    .verified-badge.big { width: 22px; height: 22px; margin-inline-start: 6px; }
    .followers { color: var(--muted); font-size: 15px; font-weight: 600; margin-top: 4px; }
    .followers strong { color: var(--muted); }
    .trade-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
    .actions { display: flex; gap: 8px; padding-bottom: 12px; flex-wrap: wrap; }

    .tabs { display: flex; gap: 4px; padding: 4px 24px 0; }
    .tabs button {
      position: relative; height: 56px; padding: 0 16px; border: none; background: none; cursor: pointer;
      font-weight: 600; font-size: 15px; color: var(--muted); border-radius: 8px; margin: 4px 0;
    }
    .tabs button:hover { background: var(--hover); }
    .tabs button.active { color: var(--blue); border-radius: 0; margin-bottom: 0; }
    .tabs button.active:hover { background: none; }
    .tabs button.active::after {
      content: ''; position: absolute; left: 0; right: 0; bottom: 0; height: 3px; background: var(--blue); border-radius: 3px 3px 0 0;
    }
    .tabs .count { font-weight: 400; margin-inline-start: 2px; }

    .pf-body {
      max-width: 1100px; margin: 0 auto; padding: 16px;
      display: grid; grid-template-columns: 2fr 3fr; gap: 16px; align-items: start;
    }
    .pf-side { position: sticky; top: calc(var(--topbar-h) + 16px); display: flex; flex-direction: column; gap: 16px; }
    .pf-side .card, .pf-main > .card { padding: 16px; }
    .pf-main > .card { margin-bottom: 16px; }
    .card-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 12px; }
    .card-head .card-title { margin: 0; }
    .bio { text-align: center; margin: 0 0 12px; font-size: 15px; white-space: pre-wrap; }
    .intro-row { display: flex; align-items: center; gap: 12px; padding: 8px 0; color: var(--ink); font-size: 15px; }
    .intro-row app-icon { color: #8C939D; }

    .photo-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 4px; border-radius: 8px; overflow: hidden; }
    .photo-grid img { width: 100%; aspect-ratio: 1; object-fit: cover; display: block; cursor: pointer; background: var(--btn-gray); }
    .photo-grid.big { grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; border-radius: 0; }
    .photo-grid.big img { border-radius: 8px; }

    .review-form textarea { margin-top: 12px; }
    .rf-head { display: flex; gap: 12px; align-items: center; }
    .rf-stars { display: flex; gap: 2px; margin-top: 4px; }
    .rf-stars button { border: none; background: none; padding: 0; cursor: pointer; color: #CED0D4; display: flex; }
    .rf-stars button.on { color: #F7B928; }
    .rating-sum { font-size: 15px; font-weight: 400; }
    .review { display: flex; gap: 12px; padding: 12px 0; border-top: 1px solid var(--line-soft); }
    .review:first-of-type { border-top: none; }
    .review-main { flex: 1; min-width: 0; }
    .review-top { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .review p { margin: 4px 0; }

    @media (max-width: 900px) {
      .pf-body { grid-template-columns: 1fr; }
      .pf-side { position: static; }
      .cover { height: 220px; border-radius: 0; }
      .head { flex-direction: column; align-items: center; text-align: center; margin-top: -90px; padding: 0 16px 16px; }
      .id h1 { justify-content: center; font-size: 26px; }
      .trade-chips, .actions { justify-content: center; }
      .tabs { padding: 0 8px; overflow-x: auto; }
    }
    .pf-bio, .pf-cam { display: none; }
    /* Ordinateur : le nom commence sous la couverture, jamais dessus. */
    @media (min-width: 901px) { .id { align-self: flex-start; padding-top: 92px; } }
    @media (max-width: 768px) {
      .pf-top { box-shadow: none; border-bottom: 6px solid var(--gap); }
      .cover { height: 270px; }
      .head { background: #fff; border-radius: 20px 20px 0 0; margin-top: -22px; padding: 0 12px 12px; gap: 0; z-index: auto; align-items: stretch; flex-wrap: nowrap; }
      .avatar-ring { position: relative; align-self: center; margin-top: -104px; }
      .pf-cam { display: flex; align-items: center; justify-content: center; position: absolute; bottom: 6px; inset-inline-end: 2px; width: 40px; height: 40px; border-radius: 50%; background: var(--btn-gray); color: var(--ink); box-shadow: 0 0 0 3px #fff; }
      .id { min-width: 0; padding: 6px 0 14px; }
      .id h1 { font-size: 27px; flex-wrap: wrap; }
      .followers { font-weight: 400; color: var(--ink); }
      .followers strong { color: var(--ink); }
      .pf-trust { justify-content: center; }
      .pf-bio { display: block; margin: 12px 8px 0; font-size: 16px; line-height: 1.35; white-space: pre-wrap; }
      .actions { gap: 8px; padding: 0; }
      .actions > .btn { flex: 1 1 34%; padding: 0 8px; white-space: nowrap; }
      .actions .pf-more { order: 1; }
      .actions .pf-row2 { order: 2; flex-basis: 40%; }
      .actions.has-more .pf-share { display: none; }
      .pf-top-inner > .divider { margin: 0 !important; }
      .tabs { padding: 8px 12px; gap: 4px; scrollbar-width: none; }
      .tabs::-webkit-scrollbar { display: none; }
      .tabs button { height: 38px; margin: 0 !important; padding: 0 14px; border-radius: 19px !important; font-size: 16px; color: var(--ink); white-space: nowrap; flex-shrink: 0; }
      .tabs button.active, .tabs button.active:hover { background: var(--blue-soft); color: var(--blue); }
      .tabs button.active::after { display: none; }
      .pf-body { padding: 0; gap: 0; }
      .pf-side { gap: 0; }
      .pf-side .card, .pf-main > .card { margin: 0; padding: 14px 12px; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .pf-main > .ba-card { padding: 0; }
      .intro-row { font-size: 16px; padding: 9px 0; }
      .intro-row app-icon { color: var(--ink); }
      .photo-grid.big { grid-template-columns: repeat(3, 1fr); gap: 3px; }
      .photo-grid.big img { border-radius: 0; }
      .container { padding-top: calc(var(--topbar-h) + 12px); }
    }
  `]
})
export class ArtisanDetailComponent implements OnInit, OnDestroy {
  a: ArtisanDetail | null = null;
  loading = true;
  id = '';
  myRating = 0;
  myComment = '';
  reviewError = '';
  tab: 'posts' | 'photos' | 'reviews' | 'beforeAfter' = 'posts';
  booking = false;
  baFiles: Record<string, File | null> = { before: null, after: null };
  baPreview: Record<string, string | null> = { before: null, after: null };
  baTitle = '';
  baDesc = '';
  baBusy = false;
  baError = '';
  followBusy = false;
  blockBusy = false;
  moreOpen = false;
  presence = inject(PresenceService);
  view = inject(ViewportService);
  private dialogs = inject(DialogService);
  private toast = inject(ToastService);
  private meta = inject(PageMeta);

  constructor(
    private api: ApiService,
    private route: ActivatedRoute,
    private router: Router,
    public auth: AuthService
  ) {}

  private sub?: Subscription;
  private request?: Subscription;

  ngOnInit() {
    // D'un profil à un autre (mention, suggestion), Angular garde la même page : on la remplit à nouveau.
    this.sub = this.route.paramMap.subscribe(p => {
      this.id = p.get('id')!;
      this.a = null;
      this.tab = 'posts';
      this.booking = this.moreOpen = false;
      this.myRating = 0;
      this.myComment = this.reviewError = '';
      this.load();
    });
  }
  ngOnDestroy() { this.sub?.unsubscribe(); this.request?.unsubscribe(); }

  private load() {
    this.loading = true;
    this.request?.unsubscribe();
    this.request = this.api.getArtisan(this.id).subscribe({
      next: a => {
        this.a = a;
        this.loading = false;
        this.meta.cover.set(true);
        this.presence.track([a.userId]);
        const job = tradeAt(a.trades.map(x => t(x)).join(', ') || t('Artisan'), a.cityName);
        this.meta.set({ title: `${a.fullName} – ${job}`, description: [job, a.bio].filter(Boolean).join('. '), image: a.avatarUrl ?? this.photos[0] });
        // Lien « Laisser un avis » (fin de travaux) : ouvre directement l'onglet des avis.
        if (this.route.snapshot.queryParamMap.get('avis')) this.tab = 'reviews';
      },
      error: () => this.loading = false
    });
  }

  get canContact() { return this.auth.isLoggedIn() && this.auth.userId !== this.id; }
  /** Avis possible uniquement après un devis accepté (calculé par le serveur). */
  get canReview() { return !!this.a?.canReview; }
  /** Explique pourquoi on ne peut pas (encore) laisser d'avis. */
  get reviewHint() {
    return !!this.a && this.canContact && !this.a.blockedByMe && !this.a.canReview
      && !this.a.reviews.some(r => r.clientId === this.auth.userId);
  }

  share() { if (this.a) this.dialogs.shareLink(artisanLink(this.a)); }

  report() {
    this.moreOpen = false;
    if (this.a) this.dialogs.openReport({ type: 1, id: this.a.userId, user: { id: this.a.userId, name: this.a.fullName } });
  }
  block() {
    this.moreOpen = false;
    if (!this.a) return;
    this.dialogs.confirmBlock({ id: this.a.userId, name: this.a.fullName, onDone: () => this.load() });
  }
  unblock() {
    this.moreOpen = false;
    if (!this.a) return;
    this.blockBusy = true;
    this.api.unblockUser(this.a.userId).subscribe({
      next: () => { this.blockBusy = false; this.toast.show(t('{name} est débloqué(e).', { name: this.a!.fullName })); this.load(); },
      error: () => this.blockBusy = false
    });
  }
  onPostRemoved(p: Post) {
    if (this.a) this.a.portfolio = this.a.portfolio.filter(x => x.id !== p.id);
  }

  contact() {
    if (!this.auth.isLoggedIn()) { this.router.navigate(['/login']); return; }
    this.api.startConversation(this.id).subscribe(c => this.router.navigate(['/messages', c.id]));
  }
  toggleFollow() {
    if (!this.a) return;
    if (!this.auth.isLoggedIn()) { this.router.navigate(['/login']); return; }
    const wasFollowing = this.a.isFollowedByMe;
    this.followBusy = true;
    const req = wasFollowing ? this.api.unfollow(this.id) : this.api.follow(this.id);
    req.subscribe({
      next: () => {
        this.a!.isFollowedByMe = !wasFollowing;
        this.a!.followersCount += wasFollowing ? -1 : 1;
        this.followBusy = false;
      },
      error: () => this.followBusy = false
    });
  }
  submitReview() {
    this.reviewError = '';
    this.api.addReview(this.id, this.myRating, this.myComment).subscribe({
      next: () => this.load(),
      // Message de l'API traduit s'il figure dans le dictionnaire (i18n/*/api.ts).
      error: e => this.reviewError = apiError(e, t('Échec de l’envoi.'))
    });
  }
  async pickBa(ev: Event, k: string) {
    const input = ev.target as HTMLInputElement;
    const picked = input.files?.[0];
    input.value = '';
    if (!picked) return;
    // Réduite tout de suite : une photo de téléphone dépasse souvent la limite avant réduction.
    const f = await shrinkImage(picked);
    if (f.size > 5 * 1024 * 1024) { this.baError = t('Image trop volumineuse (5 Mo maximum).'); return; }
    if (this.baPreview[k]) URL.revokeObjectURL(this.baPreview[k]!);
    this.baFiles[k] = f;
    this.baPreview[k] = URL.createObjectURL(f);
    this.baError = '';
  }
  saveBa() {
    const b = this.baFiles['before'], af = this.baFiles['after'];
    if (!b || !af || !this.a) return;
    this.baBusy = true;
    this.baError = '';
    this.api.uploadFiles([b, af]).pipe(
      switchMap(r => this.api.addBeforeAfter(this.baTitle.trim(), this.baDesc.trim() || null, r.urls[0], r.urls[1]))
    ).subscribe({
      next: (it: PortfolioItem) => {
        this.baBusy = false;
        this.a!.beforeAfter = [it, ...this.a!.beforeAfter];
        for (const k of ['before', 'after']) { if (this.baPreview[k]) URL.revokeObjectURL(this.baPreview[k]!); this.baPreview[k] = null; this.baFiles[k] = null; }
        this.baTitle = ''; this.baDesc = '';
        this.toast.show(t('Réalisation ajoutée à votre profil.'));
      },
      error: e => { this.baBusy = false; this.baError = apiError(e, t('Envoi impossible.')); }
    });
  }
  deleteBa(it: PortfolioItem) {
    this.api.deleteBeforeAfter(it.id).subscribe(() => {
      if (this.a) this.a.beforeAfter = this.a.beforeAfter.filter(x => x.id !== it.id);
      this.toast.show(t('Réalisation supprimée.'));
    });
  }
  /** Métiers de l'artisan (traduits), sinon « Artisan ». */
  get tradesLabel(): string {
    return list((this.a?.trades ?? []).map(x => t(x))) || t('Artisan');
  }
  initials(name: string) {
    return (name || '?').split(' ').map(s => s[0]).slice(0, 2).join('').toUpperCase();
  }
  stars(n: number) { return '★'.repeat(Math.round(n)) + '☆'.repeat(5 - Math.round(n)); }
  firstName(name: string) { return (name || '').split(' ')[0]; }
  get isMe() { return this.auth.isLoggedIn() && this.auth.userId === this.id; }
  /** Toutes les images (hors vidéos) des réalisations, pour la grille « Photos ». */
  get photos(): string[] {
    return (this.a?.portfolio ?? []).flatMap(p => p.photos).filter(u => !/\.(mp4|webm|mov|ogg|m4v)(\?|$)/i.test(u));
  }
}
