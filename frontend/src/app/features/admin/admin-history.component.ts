import { DatePipe, formatDate } from '@angular/common';
import { Component, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { ApiService } from '../../core/services/api.service';
import { AdminAction, AdminActionGroup, AdminActionsPage } from '../../core/models/models';
import { IconComponent } from '../../shared/icon.component';
import { I18N } from '../../core/i18n/i18n.pipes';
import { LANG_INFO, t } from '../../core/i18n/i18n';
import { actionKind, actionText } from './admin-action-text';

const PAGE = 30;

/** Historique : qui a fait quoi, et quand. Lecture seule, regroupé par jour. */
@Component({
  selector: 'app-admin-history',
  imports: [DatePipe, FormsModule, RouterLink, IconComponent, I18N],
  styleUrl: './admin.css',
  template: `
  <header class="a-head"><div><h1 class="m-hide">{{ 'Historique des actions' | t }}</h1><p>{{ 'Qui a fait quoi, et quand. Personne ne peut le modifier.' | t }}</p></div></header>
  <div class="card">
    <form class="a-filters" (ngSubmit)="load()">
      <input name="q" [(ngModel)]="q" [placeholder]="'Nom, annonce, motif…' | t" [attr.aria-label]="'Nom, annonce, motif…' | t" dir="auto" />
      <select name="admin" [(ngModel)]="adminId" (ngModelChange)="load()" [attr.aria-label]="'Administrateur' | t">
        <option value="">{{ 'Tous les administrateurs' | t }}</option>
        @for (a of page?.admins; track a.id) { <option [value]="a.id">{{ a.name }}</option> }
      </select>
      <select name="group" [(ngModel)]="group" (ngModelChange)="load()" [attr.aria-label]="'Action' | t">
        <option value="All">{{ 'Toutes les actions' | t }}</option>
        <option value="Suspensions">{{ 'Suspensions' | t }}</option>
        <option value="Warnings">{{ 'Avertissements' | t }}</option>
        <option value="Verifications">{{ 'Vérifications' | t }}</option>
        <option value="Contents">{{ 'Contenus retirés ou supprimés' | t }}</option>
        <option value="Reports">{{ 'Signalements rejetés' | t }}</option>
        <option value="Settings">{{ 'Réglages, équipe et messages' | t }}</option>
      </select>
      <button class="btn btn-secondary" type="submit"><app-icon name="search" [size]="18" /> {{ 'Rechercher' | t }}</button>
    </form>

    @for (day of days; track day.label) {
      <h2 class="day">{{ day.label }}</h2>
      @for (a of day.items; track a.id) {
        @let k = kind(a);
        <div class="a-log">
          <span class="a-ic" [class.red]="k.red"><app-icon [name]="k.icon" [size]="20" /></span>
          <div>
            @if (a.userId) { <a class="who" [routerLink]="['/admin/utilisateurs', a.userId]"><strong>{{ text(a) }}</strong></a> } @else { <strong>{{ text(a) }}</strong> }
            @if (a.subject) { <p dir="auto">« {{ a.subject | t }} »</p> }
            @if (a.reason) { <p>@if (a.kind !== 12) { {{ 'Motif :' | t }} }<span dir="auto">{{ a.reason | t }}</span></p> }
          </div>
          <time [attr.datetime]="a.createdAt">{{ a.createdAt | date:'HH:mm' }}</time>
        </div>
      }
    }
    @if (failed) { <p>{{ 'L’historique n’a pas pu être chargé.' | t }} <button class="btn btn-ghost btn-sm" (click)="load()">{{ 'Réessayer' | t }}</button></p> }
    @else if (loading && !items.length) { <p class="muted">{{ 'Chargement…' | t }}</p> }
    @else if (!items.length) { <p class="muted">{{ (filtered ? 'Aucune action ne correspond.' : 'Rien pour le moment. Chaque décision s’ajoutera ici.') | t }}</p> }
    @if (page && items.length < page.total) {
      <div class="a-more"><button class="btn btn-secondary" [disabled]="loading" (click)="load(true)">{{ (loading ? 'Chargement…' : 'Afficher la suite') | t }}</button></div>
    }
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    :host { display: block; }
    .day { font-size: 15px; margin: 16px 0 0; }
    .day::first-letter { text-transform: uppercase; }
    .who { color: var(--ink); }
  `]
})
export class AdminHistoryComponent implements OnInit {
  private api = inject(ApiService);
  readonly kind = actionKind;
  readonly text = actionText;
  q = '';
  adminId = '';
  group: AdminActionGroup = 'All';
  page: AdminActionsPage | null = null;
  items: AdminAction[] = [];
  days: { label: string; items: AdminAction[] }[] = [];
  loading = false;
  failed = false;
  filtered = false;
  private request?: Subscription;

  ngOnInit() { this.load(); }

  load(more = false) {
    this.request?.unsubscribe();
    this.loading = true;
    this.failed = false;
    this.filtered = !!(this.q.trim() || this.adminId || this.group !== 'All');
    this.request = this.api.adminActions({ q: this.q.trim(), adminId: this.adminId, group: this.group, skip: more ? this.items.length : 0, take: PAGE }).subscribe({
      next: p => {
        this.page = p;
        this.items = more ? [...this.items, ...p.items] : p.items;
        this.days = [];
        for (const a of this.items) {
          const label = dayLabel(a.createdAt), last = this.days[this.days.length - 1];
          if (last?.label === label) last.items.push(a); else this.days.push({ label, items: [a] });
        }
        this.loading = false;
      },
      error: () => { this.loading = false; this.failed = true; }
    });
  }
}

function dayLabel(at: string): string {
  const day = (d: string | number) => formatDate(d, 'yyyy-MM-dd', 'en-US', '+0100');
  if (day(at) === day(Date.now())) return t('Aujourd’hui');
  if (day(at) === day(Date.now() - 86_400_000)) return t('Hier');
  return formatDate(at, 'EEEE d MMMM y', LANG_INFO.locale, '+0100');
}
