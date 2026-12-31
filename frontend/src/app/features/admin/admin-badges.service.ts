import { Injectable, inject, signal } from '@angular/core';
import { ApiService } from '../../core/services/api.service';

export interface AdminStats {
  users: number; artisans: number; verified: number; posts: number; conversations: number; quotes: number; acceptedQuotes: number;
  reviews: number; openReports: number; pendingVerifications: number; openJobRequests: number; upcomingAppointments: number; waitingSupport: number;
}

/** Compteurs de l'administration : pastilles du menu et « autres chiffres ». À relire après chaque décision. */
@Injectable({ providedIn: 'root' })
export class AdminBadgesService {
  private api = inject(ApiService);
  readonly stats = signal<AdminStats | null>(null);
  refresh() { this.api.adminStats().subscribe({ next: s => this.stats.set(s), error: () => {} }); }
}
