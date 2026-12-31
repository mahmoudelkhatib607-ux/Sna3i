import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, shareReplay, switchMap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { City, Trade } from '../models/models';

@Injectable({ providedIn: 'root' })
export class ReferenceService {
  private api = environment.apiUrl;
  private changed = new BehaviorSubject<void>(undefined);
  trades$: Observable<Trade[]>;
  cities$: Observable<City[]>;

  constructor(private http: HttpClient) {
    this.trades$ = this.changed.pipe(switchMap(() => this.http.get<Trade[]>(`${this.api}/trades`)), shareReplay(1));
    this.cities$ = this.http.get<City[]>(`${this.api}/cities`).pipe(shareReplay(1));
  }

  /** L'administrateur vient de changer les métiers. */
  refreshTrades() { this.changed.next(); }
}
