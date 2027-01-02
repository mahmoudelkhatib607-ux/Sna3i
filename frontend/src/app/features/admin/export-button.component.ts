import { Component, Input, inject, ChangeDetectionStrategy } from '@angular/core';
import { ApiService } from '../../core/services/api.service';
import { AuthService } from '../../core/services/auth.service';
import { apiError } from '../../core/http/api-error';
import { IconComponent } from '../../shared/icon.component';
import { ToastService } from '../../shared/toast.service';
import { I18N } from '../../core/i18n/i18n.pipes';
import { t } from '../../core/i18n/i18n';

const NAMES = { users: 'utilisateurs', quotes: 'devis', listings: 'annonces' };

/** « Excel » : télécharge une liste. Réservé à l'administrateur ; chaque export est noté dans l'historique. */
@Component({
  selector: 'app-export-button',
  imports: [IconComponent, I18N],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `@if (auth.isAdmin) {
    <button type="button" class="btn btn-ghost" [disabled]="busy" (click)="save()"><app-icon name="download" [size]="18" /> {{ busy ? ('Préparation…' | t) : label }}</button>
  }`
})
export class ExportButtonComponent {
  @Input({ required: true }) kind!: keyof typeof NAMES;
  @Input({ required: true }) label = '';
  /** Filtres de la liste affichée. */
  @Input() filters: Record<string, string> = {};
  readonly auth = inject(AuthService);
  private api = inject(ApiService);
  private toast = inject(ToastService);
  busy = false;

  save() {
    this.busy = true;
    this.api.adminExport(this.kind, this.filters).subscribe({
      next: file => {
        this.busy = false;
        const url = URL.createObjectURL(file), link = document.createElement('a');
        link.href = url;
        link.download = `yedpro-${NAMES[this.kind]}-${new Date().toLocaleDateString('en-CA')}.xlsx`;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 10_000);
      },
      error: e => { this.busy = false; this.toast.show(apiError(e, t('Le fichier n’a pas pu être préparé.'))); }
    });
  }
}
