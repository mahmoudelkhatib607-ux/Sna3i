import { Injectable, NgZone, signal } from '@angular/core';
import * as signalR from '@microsoft/signalr';
import { Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';
import { AppNotification, IncomingCall, Message, Quote, QuoteStatus } from '../models/models';

/** Événements d'appel audio/vidéo reçus du hub de chat. */
export type CallEvent =
  | { type: 'incoming'; call: IncomingCall }
  | { type: 'accepted' | 'rejected' | 'ended' | 'handled'; conversationId: string }
  | { type: 'signal'; signal: string; payload: string }
  | { type: 'lost' };

/**
 * Connexions SignalR temps réel : hub de chat (messages, présence, "en train d'écrire")
 * et hub de notifications. Les composants s'abonnent aux Subjects exposés.
 */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private chat?: signalR.HubConnection;
  private notif?: signalR.HubConnection;
  /** Conversations rejointes, re-jouées après (re)connexion pour éviter les courses. */
  private joined = new Set<string>();

  readonly message$ = new Subject<Message>();
  readonly quote$ = new Subject<Quote>();
  readonly quoteUpdated$ = new Subject<{ quoteId: string; status: QuoteStatus }>();
  readonly typing$ = new Subject<{ conversationId: string; userId: string }>();
  readonly notification$ = new Subject<AppNotification>();
  readonly presence$ = new Subject<{ userId: string; online: boolean; lastSeenAt?: string | null }>();
  /** Connexion au hub de chat (re)établie : l'état de présence doit être relu. */
  readonly chatConnected$ = new Subject<void>();
  readonly unread = signal(0);
  /** Appels audio/vidéo : sonnerie, réponse, fin et signalisation WebRTC. */
  readonly call$ = new Subject<CallEvent>();

  constructor(private auth: AuthService, private zone: NgZone) {
    // Onglet fermé ou rechargé : on ferme proprement les connexions pour que le serveur
    // voie tout de suite le départ (sinon il attend l'expiration, ~30 s).
    window.addEventListener('pagehide', () => { this.chat?.stop(); this.notif?.stop(); });
  }

  async connect(): Promise<void> {
    if (!this.auth.token) return;
    const opts = { accessTokenFactory: () => this.auth.token ?? '' };

    this.chat = new signalR.HubConnectionBuilder()
      .withUrl(`${environment.hubUrl}/chat`, opts)
      .withAutomaticReconnect()
      .build();
    // Les callbacks SignalR s'exécutent hors de la zone Angular : on réentre dans
    // NgZone pour déclencher la détection de changement (sinon l'UI ne se rafraîchit
    // qu'au prochain clic).
    this.chat.on('ReceiveMessage', (m: Message) => this.zone.run(() => this.message$.next(m)));
    this.chat.on('ReceiveQuote', (q: Quote) => this.zone.run(() => this.quote$.next(q)));
    this.chat.on('QuoteUpdated', (quoteId: string, status: QuoteStatus) => this.zone.run(() => this.quoteUpdated$.next({ quoteId, status })));
    this.chat.on('Typing', (conversationId: string, userId: string) => this.zone.run(() => this.typing$.next({ conversationId, userId })));
    this.chat.on('PresenceChanged', (userId: string, online: boolean, lastSeenAt?: string | null) =>
      this.zone.run(() => this.presence$.next({ userId, online, lastSeenAt })));
    // Appels audio / vidéo
    this.chat.on('IncomingCall', (call: IncomingCall) => this.zone.run(() => this.call$.next({ type: 'incoming', call })));
    this.chat.on('CallAccepted', (conversationId: string) => this.zone.run(() => this.call$.next({ type: 'accepted', conversationId })));
    this.chat.on('CallRejected', (conversationId: string) => this.zone.run(() => this.call$.next({ type: 'rejected', conversationId })));
    this.chat.on('CallEnded', (conversationId: string) => this.zone.run(() => this.call$.next({ type: 'ended', conversationId })));
    this.chat.on('CallHandled', (conversationId: string) => this.zone.run(() => this.call$.next({ type: 'handled', conversationId })));
    this.chat.on('CallSignal', (signal: string, payload: string) => this.zone.run(() => this.call$.next({ type: 'signal', signal, payload })));
    // Une coupure change l'identifiant de connexion : le serveur termine l'appel en cours.
    this.chat.onreconnecting(() => this.zone.run(() => this.call$.next({ type: 'lost' })));
    this.chat.onclose(() => this.zone.run(() => this.call$.next({ type: 'lost' })));
    // Après une reconnexion automatique, on réintègre les groupes de conversation.
    this.chat.onreconnected(() => { this.rejoinAll(); this.zone.run(() => this.chatConnected$.next()); });

    this.notif = new signalR.HubConnectionBuilder()
      .withUrl(`${environment.hubUrl}/notifications`, opts)
      .withAutomaticReconnect()
      .build();
    this.notif.on('ReceiveNotification', (n: AppNotification) => this.zone.run(() => {
      this.unread.update(v => v + 1);
      this.notification$.next(n);
    }));

    try {
      await Promise.all([this.chat.start(), this.notif.start()]);
      // Rejoint les conversations demandées avant la fin de la connexion.
      this.rejoinAll();
      this.zone.run(() => this.chatConnected$.next());
    } catch (e) {
      console.warn('SignalR connexion échouée (le backend tourne ?)', e);
    }
  }

  private get chatConnected() {
    return this.chat?.state === signalR.HubConnectionState.Connected;
  }

  private rejoinAll() {
    if (!this.chatConnected) return;
    this.joined.forEach(id => this.chat!.invoke('JoinConversation', id).catch(() => {}));
  }

  joinConversation(id: string): Promise<void> {
    this.joined.add(id);
    return this.chatConnected
      ? this.chat!.invoke('JoinConversation', id).catch(() => {})
      : Promise.resolve();
  }

  leaveConversation(id: string): Promise<void> {
    this.joined.delete(id);
    return this.chatConnected
      ? this.chat!.invoke('LeaveConversation', id).catch(() => {})
      : Promise.resolve();
  }

  sendTyping(id: string): Promise<void> {
    return this.chatConnected
      ? this.chat!.invoke('Typing', id).catch(() => {})
      : Promise.resolve();
  }

  /** Appelle une méthode du hub de chat (rejette si la connexion n'est pas établie). */
  invokeChat<T = unknown>(method: string, ...args: unknown[]): Promise<T> {
    if (!this.chatConnected) return Promise.reject(new Error('not-connected'));
    return this.chat!.invoke<T>(method, ...args);
  }

  async disconnect() {
    this.joined.clear();
    await this.chat?.stop();
    await this.notif?.stop();
  }
}
