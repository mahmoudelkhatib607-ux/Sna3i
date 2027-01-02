import { Component, ElementRef, OnInit, inject, ChangeDetectionStrategy } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/services/api.service';
import { ReferenceService } from '../../core/services/reference.service';
import { AuthService } from '../../core/services/auth.service';
import { City, Trade } from '../../core/models/models';
import { AvatarComponent } from '../../shared/avatar.component';
import { IconComponent } from '../../shared/icon.component';
import { PlacePickerComponent } from '../../shared/place-picker.component';
import { FieldErrorComponent, checkForm } from '../../shared/forms';
import { I18N } from '../../core/i18n/i18n.pipes';
import { initialsOf } from '../../shared/names';

@Component({
  selector: 'app-profile-edit',
  imports: [ReactiveFormsModule, FieldErrorComponent, PlacePickerComponent, RouterLink, AvatarComponent, IconComponent, I18N],
  template: `
  <div class="pf-page">
    <!-- Bannière + avatar façon Facebook -->
    <div class="pf-cover"></div>
    <div class="pf-head">
      <div class="pf-avatar-wrap">
        @if (avatarPreview) {
          <img class="pf-avatar" [src]="avatarPreview" alt="" />
        } @else {
          <div class="pf-avatar pf-avatar-fallback"><app-avatar [name]="auth.fullName()" [size]="152" /></div>
        }
        <label class="pf-cam" [title]="'Changer la photo de profil' | t">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 15.2a3.2 3.2 0 1 0 0-6.4 3.2 3.2 0 0 0 0 6.4z"/>
            <path d="M9 2l-1.8 2H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2h-3.2L15 2H9zm3 15a5 5 0 1 1 0-10 5 5 0 0 1 0 10z"/>
          </svg>
          <input type="file" accept="image/jpeg,image/png,image/webp,image/gif"
                 hidden (change)="onAvatarSelected($event)" />
        </label>
      </div>
      <div class="pf-id">
        <h1>{{ auth.fullName() }}</h1>
        <p class="muted">
          {{ form.value.tradeIds!.length | tn: '{n} métier' : '{n} métiers' }}
          @if (cityName) { · {{ cityName | t }} }
        </p>
        @if (avatarUploading) { <span class="small muted">{{ 'Envoi de la photo…' | t }}</span> }
      </div>
      <a class="btn btn-ghost pf-view" [routerLink]="['/artisans', auth.userId]">{{ 'Voir mon profil public' | t }}</a>
    </div>

    <!-- Carte d'édition -->
    <div class="pf-body">
      <form class="card pf-card" [formGroup]="form" (ngSubmit)="save()" novalidate>
        <h3>{{ 'Modifier les informations' | t }}</h3>

        <div class="field">
          <label for="pf-bio">{{ 'Bio' | t }}</label>
          <textarea id="pf-bio" formControlName="bio" rows="3" [placeholder]="'Présentez votre savoir-faire…' | t" dir="auto"></textarea>
        </div>

        <div class="row">
          <div class="field col">
            <label for="pf-years">{{ 'Années d’expérience' | t }}</label>
            <input id="pf-years" type="number" formControlName="years" min="0" max="70" />
            <app-field-error [control]="form.controls.years" [text]="'Indiquez un nombre d’années entre 0 et 70.' | t" />
          </div>
          <div class="field col">
            <label>{{ 'Ville' | t }}</label>
            <app-place-picker formControlName="cityId" [cities]="cities" [placeholder]="'— choisir —' | t" />
            <app-field-error [control]="form.controls.cityId" [text]="'Choisissez aussi la délégation.' | t" />
          </div>
        </div>

        <div class="field">
          <label>{{ 'Disponibilité' | t }}</label>
          <div class="pf-avail">
            <button type="button" class="pf-avail-opt" [class.active]="form.value.availability===0" (click)="form.controls.availability.setValue(0)">
              <span class="pf-dot" style="background:#31A24C"></span> {{ 'Disponible' | t }}
            </button>
            <button type="button" class="pf-avail-opt" [class.active]="form.value.availability===1" (click)="form.controls.availability.setValue(1)">
              <span class="pf-dot" style="background:#E41E3F"></span> {{ 'Occupé' | t }}
            </button>
          </div>
        </div>

        <div class="field">
          <label class="pf-switch">
            <input type="checkbox" formControlName="acceptsUrgent" />
            <span class="pf-switch-track" aria-hidden="true"></span>
            <span>
              <strong>{{ 'J’accepte les interventions urgentes' | t }}</strong>
              <span class="small muted pf-switch-help">{{ 'Vous apparaissez avec le filtre « Accepte les urgences » et recevez les demandes urgentes de votre métier.' | t }}</span>
            </span>
          </label>
        </div>

        <div class="field">
          <label>{{ 'Mes métiers' | t }}</label>
          <div class="chip-row">
            @for (t of trades; track t.id) {
              <button type="button" class="chip" [class.active]="form.value.tradeIds!.includes(t.id)" [attr.aria-pressed]="form.value.tradeIds!.includes(t.id)" (click)="toggle(t.id)">{{ t.name | t }}</button>
            }
          </div>
        </div>

        <div class="pf-actions">
          @if (saved) { <span class="badge badge-avail">✓ {{ 'Enregistré' | t }}</span> }
          <button type="submit" class="btn btn-primary" [disabled]="saving">
            {{ (saving ? 'Enregistrement…' : 'Enregistrer') | t }}
          </button>
        </div>
      </form>

      <div class="card pf-links">
        <a routerLink="/agenda" [queryParams]="{ onglet: 'horaires' }" class="pf-link">
          <app-icon name="calendarClock" [size]="22" />
          <span><strong>{{ 'Horaires et rendez-vous' | t }}</strong><span class="small muted">{{ 'Définissez les créneaux que les clients peuvent réserver.' | t }}</span></span>
          <app-icon name="chevronRight" [size]="18" class="rtl-flip" />
        </a>
        <a routerLink="/verification" class="pf-link">
          <app-icon name="idCard" [size]="22" />
          <span><strong>{{ 'Vérification du compte' | t }}</strong><span class="small muted">{{ 'Téléphone, CIN et patente pour obtenir le badge « vérifié ».' | t }}</span></span>
          <app-icon name="chevronRight" [size]="18" class="rtl-flip" />
        </a>
        <a routerLink="/tableau-de-bord" class="pf-link">
          <app-icon name="chart" [size]="22" />
          <span><strong>{{ 'Tableau de bord' | t }}</strong><span class="small muted">{{ 'Vues du profil, contacts, devis et temps de réponse.' | t }}</span></span>
          <app-icon name="chevronRight" [size]="18" class="rtl-flip" />
        </a>
      </div>
    </div>
  </div>
  `,
  changeDetection: ChangeDetectionStrategy.Eager,
  styles: [`
    .pf-page { max-width: 760px; margin: 0 auto; }
    .pf-cover {
      height: 220px; border-radius: 0 0 8px 8px;
      background: linear-gradient(120deg, #0B3F8C 0%, #1877F2 45%, #3FA2FF 75%, #F5A623 120%);
    }
    .pf-head {
      display: flex; align-items: flex-end; gap: 16px; padding: 0 20px; margin-top: -44px; flex-wrap: wrap;
    }
    .pf-avatar-wrap { position: relative; }
    .pf-avatar {
      width: 160px; height: 160px; border-radius: 50%; object-fit: cover;
      border: 4px solid #fff; box-shadow: var(--shadow); background: #5B4636;
    }
    .pf-avatar-fallback {
      display: flex; align-items: center; justify-content: center; background: #fff;
    }
    @media (max-width: 768px) { .pf-avatar-fallback app-avatar { transform: scale(.74); } }
    .pf-cam {
      position: absolute; bottom: 8px; inset-inline-end: 8px; width: 40px; height: 40px; border-radius: 50%;
      background: var(--hover); border: 2px solid #fff; cursor: pointer; color: var(--ink);
      display: flex; align-items: center; justify-content: center;
    }
    .pf-cam:hover { filter: brightness(.95); }
    .pf-id { flex: 1; padding-bottom: 12px; min-width: 200px; }
    .pf-id h1 { margin: 0; font-size: 28px; }
    .pf-view { margin-bottom: 12px; align-self: center; }

    .pf-body { padding: 20px; }
    .pf-card h3 { margin: 0 0 14px; font-size: 18px; }
    .pf-avail { display: flex; gap: 8px; }
    .pf-avail-opt {
      flex: 1; padding: 10px; border: 1px solid var(--line); border-radius: 10px; background: #fff;
      cursor: pointer; font-weight: 600; font-size: 14px;
    }
    .pf-avail-opt { display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
    .pf-dot { width: 10px; height: 10px; border-radius: 50%; flex-shrink: 0; }
    .pf-avail-opt.active { border-color: var(--blue); background: #e7f0fe; color: var(--blue); }
    .pf-actions { display: flex; align-items: center; justify-content: flex-end; gap: 12px; margin-top: 16px; }
    .pf-switch { display: flex; align-items: flex-start; gap: 12px; cursor: pointer; font-weight: 400; margin: 0; }
    .pf-switch input { position: absolute; opacity: 0; width: 1px; height: 1px; }
    .pf-switch-track { flex-shrink: 0; width: 40px; height: 22px; border-radius: 11px; background: #BCC0C4; position: relative; transition: background .15s; margin-top: 1px; }
    .pf-switch-track::after { content: ""; position: absolute; top: 2px; inset-inline-start: 2px; width: 18px; height: 18px; border-radius: 50%; background: #fff; box-shadow: 0 1px 2px rgba(0,0,0,.25); transition: transform .15s; }
    .pf-switch input:checked + .pf-switch-track { background: var(--blue); }
    .pf-switch input:checked + .pf-switch-track::after { transform: translateX(18px); }
    :host-context([dir=rtl]) .pf-switch input:checked + .pf-switch-track::after { transform: translateX(-18px); }
    .pf-switch input:focus-visible + .pf-switch-track { outline: 2px solid var(--blue); outline-offset: 2px; }
    .pf-switch-help { display: block; margin-top: 2px; }
    .pf-links { margin-top: 14px; padding: 6px; }
    .pf-link { display: flex; align-items: center; gap: 12px; padding: 10px; border-radius: 8px; color: var(--ink); text-decoration: none; }
    .pf-link:hover { background: var(--hover); text-decoration: none; }
    .pf-link > span { flex: 1; display: flex; flex-direction: column; }
    .pf-link app-icon:first-child { color: var(--blue); }

    @media (max-width: 640px) {
      .pf-avatar { width: 120px; height: 120px; }
      .pf-cover { height: 160px; }
      .pf-view { width: 100%; }
    }
    @media (max-width: 768px) {
      .pf-cover { height: 170px; border-radius: 0; }
      .pf-head { flex-direction: column; align-items: center; background: #fff; border-radius: 20px 20px 0 0; margin-top: -22px; padding: 0 12px 14px; gap: 6px; text-align: center; border-bottom: 6px solid var(--gap); }
      .pf-avatar-wrap { margin-top: -78px; }
      .pf-avatar { width: 132px; height: 132px; box-shadow: none; }
      .pf-avatar-fallback app-avatar { transform: scale(.82); }
      .pf-id { flex: none; padding: 0; }
      .pf-id h1 { font-size: 24px; }
      .pf-view { width: 100%; }
      .pf-body { padding: 0; }
      .pf-card, .pf-links { margin: 0; border-radius: 0; box-shadow: none; border-bottom: 6px solid var(--gap); }
      .pf-card { padding: 14px 12px; }
      .pf-actions { position: sticky; bottom: calc(var(--botnav-h) + env(safe-area-inset-bottom)); background: #fff; margin: 12px -12px -14px; padding: 10px 12px; border-top: 1px solid var(--line-soft); }
      .pf-actions .btn { flex: 1; }
    }
  `]
})
export class ProfileEditComponent implements OnInit {
  private fb = inject(NonNullableFormBuilder);
  private host = inject<ElementRef<HTMLElement>>(ElementRef);
  form = this.fb.group({
    bio: '',
    years: [0, [Validators.required, Validators.min(0), Validators.max(70), Validators.pattern(/^\d+$/)]],
    cityId: this.fb.control<number | null>(null),
    availability: this.fb.control<0 | 1>(0),
    acceptsUrgent: false,
    tradeIds: this.fb.control<number[]>([])
  });
  trades: Trade[] = []; cities: City[] = [];
  saved = false; saving = false;
  avatarPreview: string | null = null;
  avatarUploading = false;

  constructor(public auth: AuthService, private api: ApiService, private ref: ReferenceService) {}

  get initials() {
    return initialsOf(this.auth.fullName());
  }
  get cityName() { return this.cities.find(c => c.id === this.form.value.cityId)?.name ?? ''; }

  ngOnInit() {
    this.ref.trades$.subscribe(t => { this.trades = t; this.applyDetail(); });
    this.ref.cities$.subscribe(c => { this.cities = c; this.applyDetail(); });
    this.api.getArtisan(this.auth.userId!).subscribe(a => { this.detail = a; this.applyDetail(); });
  }

  private detail: any = null;
  /** Applique le profil chargé dès que métiers/villes de référence sont disponibles. */
  private applyDetail() {
    const a = this.detail;
    if (!a) return;
    this.form.patchValue({
      bio: a.bio ?? '', years: a.yearsExperience, availability: a.availability, acceptsUrgent: !!a.acceptsUrgent
    });
    if (a.avatarUrl) this.avatarPreview = a.avatarUrl;
    if (this.trades.length) this.form.controls.tradeIds.setValue(this.trades.filter(t => a.trades.includes(t.name)).map(t => t.id));
    if (a.cityId) this.form.controls.cityId.setValue(a.cityId);
  }

  onAvatarSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    this.avatarUploading = true;
    this.api.uploadAvatar(file).subscribe({
      next: r => {
        this.avatarPreview = r.avatarUrl;
        this.auth.setAvatar(r.avatarUrl); // met à jour la barre du haut immédiatement
        this.avatarUploading = false;
      },
      error: () => this.avatarUploading = false
    });
  }

  toggle(id: number) {
    const c = this.form.controls.tradeIds;
    c.setValue(c.value.includes(id) ? c.value.filter(x => x !== id) : [...c.value, id]);
  }

  save() {
    if (this.saving || !checkForm(this.form, this.host.nativeElement)) return;
    this.saved = false; this.saving = true;
    const v = this.form.getRawValue();
    this.api.updateProfile(this.auth.userId!, {
      bio: v.bio, yearsExperience: v.years, cityId: v.cityId,
      availability: v.availability, tradeIds: v.tradeIds, acceptsUrgent: v.acceptsUrgent
    }).subscribe({
      next: () => { this.saving = false; this.saved = true; setTimeout(() => this.saved = false, 2500); },
      error: () => this.saving = false
    });
  }
}
