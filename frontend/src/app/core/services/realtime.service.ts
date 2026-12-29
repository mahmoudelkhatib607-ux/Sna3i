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

/** Attente avant chaque nouvel essai (ms) ; la dernière valeur se répète tant que la connexion n'est pas revenue. */
const RETRY_DELAYS = [0, 1_000, 2_000, 5_000, 10_000];
const retryDelay = (tries: number) => RETRY_DELAYS[Math.min(tries, RETRY_DELAYS.length - 1)];
/** Attente au plus avant de renoncer à une action (appel) quand la connexion revient. */
const READY_TIMEOUT_MS = 12_000;

/**
 * Connexions SignalR temps réel : hub de chat (messages, présence, "en train d'écrire")
 * et hub de notifications. Les composants s'abonnent aux Subjects exposés.
 * Une connexion perdue (veille du téléphone, réseau faible, serveur redémarré) est rétablie sans limite d'essais.
 */
@Injectable({ providedIn: 'root' })
export class RealtimeService {
  private chat?: signalR.HubConnection;
  private notif?: signalR.HubConnection;
  /** Vrai de connect() à disconnect() : les connexions doivent rester ouvertes. */
  private wanted = false;
  private retryTimer?: ReturnType<typeof setTimeout>;
  private tries = 0;
  /** Conversations rejointes, re-jouées après (re)connexion pour éviter les courses. */
  private joined = new Set<string>();

  readonly message$ = new Subject<Message>();
  readonly quote$ = new Subject<Quote>();
  readonly quoteUpdated$ = new Subject<{ quoteId: string; status: QuoteStatus }>();
  readonly typing$ = new Subject<{ conversationId: string; userId: string }>();
  /** Un participant a lu les messages reçus (« Vu »). */
  readonly messagesRead$ = new Subject<{ conversationId: string; readerId: string; readAt: string }>();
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
    // Retour sur la page, téléphone réveillé ou réseau revenu : on se reconnecte tout de suite.
    window.addEventListener('pageshow', () => this.wake());
    window.addEventListener('online', () => this.wake());
    document.addEventListener('visibilitychange', () => { if (!document.hidden) this.wake(); });
  }

  async connect(): Promise<void> {
    if (!this.auth.token || this.wanted) return;
    this.wanted = true;
    const opts = { accessTokenFactory: () => this.auth.token ?? '' };

    this.chat = new signalR.HubConnectionBuilder()
      .withUrl(`${environment.hubUrl}/chat`, opts)
      .withAutomaticReconnect({ nextRetryDelayInMilliseconds: c => retryDelay(c.previousRetryCount) })
      .build();
    // Les callbacks SignalR s'exécutent hors de la zone Angular : on réentre dans
    // NgZone pour déclencher la détection de changement (sinon l'UI ne se rafraîchit
    // qu'au prochain clic).
    this.chat.on('ReceiveMessage', (m: Message) => this.zone.run(() => this.message$.next(m)));
    this.chat.on('ReceiveQuote', (q: Quote) => this.zone.run(() => this.quote$.next(q)));
    this.chat.on('QuoteUpdated', (quoteId: string, status: QuoteStatus) => this.zone.run(() => this.quoteUpdated$.next({ quoteId, status })));
    this.chat.on('Typing', (conversationId: string, userId: string) => this.zone.run(() => this.typing$.next({ conversationId, userId })));
    this.chat.on('MessagesRead', (conversationId: string, readerId: string, readAt: string) =>
      this.zone.run(() => this.messagesRead$.next({ conversationId, readerId, readAt })));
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
    this.chat.onclose(() => { this.zone.run(() => this.call$.next({ type: 'lost' })); this.retryLater(); });
    // Après une reconnexion automatique, on réintègre les groupes de conversation.
    this.chat.onreconnected(() => { this.rejoinAll(); this.zone.run(() => this.chatConnected$.next()); });

    this.notif = new signalR.HubConnectionBuilder()
      .withUrl(`${environment.hubUrl}/notifications`, opts)
      .withAutomaticReconnect({ nextRetryDelayInMilliseconds: c => retryDelay(c.previousRetryCount) })
      .build();
    this.notif.on('ReceiveNotification', (n: AppNotification) => this.zone.run(() => {
      this.unread.update(v => v + 1);
      this.notification$.next(n);
    }));
    this.notif.onclose(() => this.retryLater());

    await this.open();
  }

  /** Ouvre les connexions fermées ; en cas d'échec, réessaie plus tard. */
  private async open(): Promise<void> {
    clearTimeout(this.retryTimer);
    if (!this.wanted) return;
    const results = await Promise.all([
      this.startHub(this.chat!, () => {
        // Rejoint les conversations demandées avant la fin de la connexion.
        this.rejoinAll();
        this.zone.run(() => this.chatConnected$.next());
      }),
      this.startHub(this.notif!)
    ]);
    if (results.every(Boolean)) this.tries = 0;
    else this.retryLater();
  }

  private async startHub(hub: signalR.HubConnection, opened?: () => void): Promise<boolean> {
    if (hub.state !== signalR.HubConnectionState.Disconnected) return true; // ouverte, ou déjà en train de s'ouvrir
    try {
      await hub.start();
      opened?.();
      return true;
    } catch (e) {
      console.warn('SignalR connexion échouée, nouvel essai à suivre', e);
      return false;
    }
  }

  private retryLater() {
    if (!this.wanted) return;
    clearTimeout(this.retryTimer);
    this.retryTimer = setTimeout(() => this.open(), retryDelay(++this.tries));
  }

  private wake() {
    if (!this.wanted) return;
    this.tries = 0;
    this.open();
  }

  /** Attend que le chat soit connecté (faux s'il ne revient pas à temps). */
  private async chatReady(): Promise<boolean> {
    if (this.wanted && !this.chatConnected) this.wake();
    for (const end = Date.now() + READY_TIMEOUT_MS; this.wanted && !this.chatConnected && Date.now() < end;)
      await new Promise(r => setTimeout(r, 200));
    return this.chatConnected;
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

  /** Appelle une méthode du hub de chat, en attendant d'abord que la connexion revienne (rejette si elle ne revient pas). */
  async invokeChat<T = unknown>(method: string, ...args: unknown[]): Promise<T> {
    if (!this.chatConnected && !await this.chatReady()) throw new Error('not-connected');
    return this.chat!.invoke<T>(method, ...args);
  }

  async disconnect() {
    this.wanted = false;
    clearTimeout(this.retryTimer);
    this.joined.clear();
    await Promise.all([this.chat?.stop(), this.notif?.stop()]);
  }
}
