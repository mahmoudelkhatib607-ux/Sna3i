import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, shareReplay } from 'rxjs';
import { environment } from '../../../environments/environment';
import { City, Trade } from '../models/models';

@Injectable({ providedIn: 'root' })
export class ReferenceService {
  private api = environment.apiUrl;
  trades$: Observable<Trade[]>;
  cities$: Observable<City[]>;

  constructor(private http: HttpClient) {
    this.trades$ = this.http.get<Trade[]>(`${this.api}/trades`).pipe(shareReplay(1));
    this.cities$ = this.http.get<City[]>(`${this.api}/cities`).pipe(shareReplay(1));
  }
}
