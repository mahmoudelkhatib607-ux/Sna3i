import { Component, OnDestroy, OnInit, ChangeDetectionStrategy } from '@angular/core';
import { Subscription } from 'rxjs';
import { DatePipe } from '@angular/common';
import { Router } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { RealtimeService } from '../../core/services/realtime.service';
import { AppNotification } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';

@Component({
  selector: 'app-notifications',
  imports: [DatePipe, IconComponent, I18N],
  template: `
  <div class="np-page">
    <div class="card np-card">
      <div class="np-head">
        <h1 class="m-hide">{{ 'Notifications' | t }}</h1>
        <button class="btn btn-flat btn-sm" (click)="markAll()" [disabled]="!unreadCount">{{ 'Tout marquer comme lu' | t }}</button>
      </div>
      <div class="np-tabs">
        <button class="chip" [class.active]="tab==='all'" (click)="tab='all'">{{ 'Toutes' | t }}</button>
        <button class="chip" [class.active]="tab==='unread'" (click)="tab='unread'">
          {{ 'Non lues' | t }} @if (unreadCount) { ({{ unreadCount }}) }
        </button>
      </div>

      @for (n of visible; track n.id) {
        <button class="np-item" (click)="open(n)">
          <span class="np-ic" [style.background]="color(n.type)"><app-icon [name]="icon(n.type)" [size]="26" /></span>
          <span class="np-body">
            <!-- Titre et texte déjà traduits par le serveur -->
            <span class="np-title" [class.read]="n.isRead">{{ n.title }}</span>
            @if (n.body) { <span class="np-text" dir="auto">{{ n.body }}</span> }
            <span class="np-time" [class.read]="n.isRead">{{ n.createdAt | date:'EEEE d MMM, HH:mm' }}</span>
          </span>
          @if (!n.isRead) { <span class="np-dot"></span> }
        </button>
      }
      @if (!visible.length) {
        <div class="empty-state">
          <div class="empty-ic"><app-icon name="bell" [size]="36" /></div>
          <h3>{{ (tab === 'unread' ? 'Vous êtes à jour' : 'Aucune notification') | t }}</h3>
          <p>{{ (tab === 'unread' ? 'Aucune notification non lue.' : 'Vos messages, devis et avis apparaîtront ici.') | t }}</p>
        </div>
      }
    </div>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .np-page { max-width: 680px; margin: 0 auto; padding: 20px 16px 40px; }
    .np-card { padding: 12px 8px; }
    .np-head { display: flex; align-items: center; justify-content: space-between; padding: 0 8px; }
    .np-head h1 { margin: 0; font-size: 24px; font-weight: 700; }
    .np-tabs { display: flex; gap: 8px; padding: 12px 8px; }
    .np-item {
      display: flex; align-items: center; gap: 12px; width: 100%; padding: 8px; border: none; background: none;
      border-radius: 8px; cursor: pointer; text-align: start;
    }
    .np-item:hover { background: var(--hover); }
    .np-ic {
      width: 56px; height: 56px; border-radius: 50%; color: #fff; flex-shrink: 0;
      display: flex; align-items: center; justify-content: center;
    }
    .np-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
    .np-title { font-size: 15px; font-weight: 600; color: var(--ink); }
    .np-title.read { font-weight: 400; }
    .np-text { font-size: 15px; color: var(--muted); }
    .np-time { font-size: 13px; font-weight: 600; color: var(--blue); }
    .np-time.read { color: var(--muted); font-weight: 400; }
    .np-dot { width: 12px; height: 12px; border-radius: 50%; background: var(--blue); flex-shrink: 0; }
    @media (max-width: 768px) {
      .np-page { max-width: none; padding: 0; }
      .np-card { border-radius: 0; box-shadow: none; padding: 4px 4px 12px; min-height: calc(100dvh - var(--topbar-h) - var(--botnav-h)); }
      .np-head { justify-content: flex-end; }
      .np-tabs { padding: 0 8px 10px; }
      .np-item { align-items: flex-start; border-radius: 10px; }
      .np-item:hover { background: none; }
      .np-item:active { background: var(--hover); }
      .np-dot { align-self: center; }
      .np-title { font-size: 16px; }
    }
  `]
})
export class NotificationsComponent implements OnInit, OnDestroy {
  items: AppNotification[] = [];
  tab: 'all' | 'unread' = 'all';
  private sub?: Subscription;
  constructor(private api: ApiService, private rt: RealtimeService, private router: Router) {}

  get visible() { return this.tab === 'unread' ? this.items.filter(n => !n.isRead) : this.items; }
  get unreadCount() { return this.items.filter(n => !n.isRead).length; }

  ngOnInit() {
    this.reload();
    this.sub = this.rt.notification$.subscribe(() => this.reload());
  }
  ngOnDestroy() { this.sub?.unsubscribe(); }
  reload() {
    this.api.notifications().subscribe(n => this.items = n);
    this.api.unreadCount().subscribe(c => this.rt.unread.set(c));
  }
  markAll() {
    this.api.markAllRead().subscribe(() => {
      this.items.forEach(n => n.isRead = true);
      this.rt.unread.set(0);
    });
  }
  open(n: AppNotification) {
    if (!n.isRead) {
      this.api.markRead(n.id).subscribe(() => {
        n.isRead = true;
        this.rt.unread.update(v => Math.max(0, v - 1));
      });
    }
    if (n.linkUrl) this.router.navigateByUrl(n.linkUrl);
  }
  icon(type: number) {
    return ['chat', 'quote', 'star', 'personAdd', 'check', 'comment', 'work', 'clock', 'like', 'campaign', 'campaign', 'info'][type] ?? 'bell';
  }
  color(type: number) {
    return ['linear-gradient(135deg,#00B2FF,#006AFF)', '#F5A623', '#F7B928', '#1877F2', '#45BD62',
      '#9360F7', '#FB724B', '#2ABBA7', '#1877F2', '#C5162E', '#1877F2', '#2ABBA7'][type] ?? '#1877F2';
  }
}
