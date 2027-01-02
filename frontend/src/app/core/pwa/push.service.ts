import { Injectable, NgZone, effect, inject, signal, untracked } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { NavigationEnd, Router } from '@angular/router';
import { filter, firstValueFrom } from 'rxjs';
import { background } from '../http/api-error';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { CallService } from '../services/call.service';

/** Événement « beforeinstallprompt » (Chrome, Edge, Samsung Internet) : pas encore typé par TypeScript. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

const PROMPT_KEY = 'yedpro_push_prompt';

/**
 * Application installable et notifications push :
 *  - abonnement de l'appareil (messages, appels, notifications même appli fermée), resynchronisé à chaque ouverture ;
 *  - désabonnement à la déconnexion ;
 *  - bouton « Installer l'application » (ou explication sur iPhone) ;
 *  - navigation demandée par le service worker au clic sur une notification, et « Répondre » à un appel.
 */
@Injectable({ providedIn: 'root' })
export class PushService {
  private http = inject(HttpClient);
  private auth = inject(AuthService);
  private router = inject(Router);
  private call = inject(CallService);
  private zone = inject(NgZone);
  private api = environment.apiUrl;

  /** Le navigateur sait recevoir des push (sur iPhone : seulement une fois l'appli installée sur l'écran d'accueil). */
  readonly supported = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;
  readonly permission = signal<NotificationPermission>(this.supported ? Notification.permission : 'denied');
  readonly subscribed = signal(false);
  readonly busy = signal(false);

  readonly isIos = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  readonly installed = signal(matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone === true);
  /** Le navigateur propose l'installation (Android, ordinateur). */
  readonly canInstall = signal(false);
  private installEvent: InstallPromptEvent | null = null;
  /** Bandeau « recevoir les appels et messages appli fermée » déjà refusé. */
  readonly promptDismissed = signal(localStorage.getItem(PROMPT_KEY) === 'dismissed');
  private endpoint: string | null = null;

  constructor() {
    window.addEventListener('beforeinstallprompt', e => {
      e.preventDefault();
      this.zone.run(() => { this.installEvent = e as InstallPromptEvent; this.canInstall.set(true); });
    });
    window.addEventListener('appinstalled', () => this.zone.run(() => {
      this.installEvent = null; this.canInstall.set(false); this.installed.set(true);
    }));

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.addEventListener('message', e => this.zone.run(() => this.onWorkerMessage(e.data)));
      navigator.serviceWorker.startMessages();
    }

    // Connecté : l'abonnement de l'appareil est (re)lié au compte. Déconnecté : plus rien.
    effect(() => {
      const uid = this.auth.current()?.userId;
      untracked(() => { if (uid) this.sync().catch(() => {}); else this.subscribed.set(false); });
    });

    // Ouverture depuis une notification d'appel : /messages/{id}?appel=1[&repondre=1]
    this.router.events.pipe(filter(e => e instanceof NavigationEnd)).subscribe(() => this.handleCallLink());
  }

  /** Bandeau d'activation : connecté, push possibles, pas encore décidé. */
  get shouldPrompt(): boolean {
    return this.supported && this.auth.isLoggedIn() && this.permission() === 'default' && !this.promptDismissed();
  }

  /** Sur iPhone dans Safari : il faut d'abord ajouter YedPro à l'écran d'accueil. */
  get needsIosInstall(): boolean { return this.isIos && !this.installed(); }

  dismissPrompt() {
    localStorage.setItem(PROMPT_KEY, 'dismissed');
    this.promptDismissed.set(true);
  }

  /** Demande l'autorisation (à appeler depuis un clic) puis abonne l'appareil. */
  async enable(): Promise<boolean> {
    if (!this.supported) return false;
    this.busy.set(true);
    try {
      const p = await Notification.requestPermission();
      this.permission.set(p);
      if (p !== 'granted') return false;
      await this.sync();
      return this.subscribed();
    } catch (err) {
      // Service push du navigateur injoignable, serveur indisponible… : l'appelant affiche un message.
      console.warn('Abonnement aux notifications impossible', err);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  /** Arrête les notifications sur cet appareil. */
  async disable(): Promise<void> {
    this.busy.set(true);
    try {
      const sub = await this.currentSubscription();
      if (sub) {
        await firstValueFrom(this.http.request('DELETE', `${this.api}/push/subscriptions`, { body: { endpoint: sub.endpoint }, context: background() })).catch(() => {});
        await sub.unsubscribe().catch(() => false);
      }
      this.endpoint = null;
      this.subscribed.set(false);
    } finally {
      this.busy.set(false);
    }
  }

  /**
   * À la déconnexion, avant d'effacer la session : le serveur oublie l'appareil (avec le jeton encore valide)
   * et l'abonnement local est supprimé. Le compte suivant sur ce téléphone se réabonnera.
   */
  forgetDevice() {
    const token = this.auth.token;
    const endpoint = this.endpoint;
    this.endpoint = null;
    this.subscribed.set(false);
    if (token && endpoint) {
      fetch(`${this.api}/push/subscriptions`, {
        method: 'DELETE', keepalive: true,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ endpoint })
      }).catch(() => {});
    }
    this.currentSubscription().then(s => s?.unsubscribe()).catch(() => {});
  }

  async install(): Promise<void> {
    const ev = this.installEvent;
    if (!ev) return;
    await ev.prompt();
    const choice = await ev.userChoice.catch(() => null);
    this.installEvent = null;
    this.canInstall.set(false);
    if (choice?.outcome === 'accepted') this.installed.set(true);
  }

  // ------------------------------------------------------------------ interne

  private async currentSubscription(): Promise<PushSubscription | null> {
    if (!this.supported) return null;
    const reg = await navigator.serviceWorker.getRegistration('/');
    return reg ? reg.pushManager.getSubscription() : null;
  }

  /** Abonne l'appareil si l'autorisation est donnée et envoie l'abonnement au serveur (il le rattache au compte). */
  private async sync(): Promise<void> {
    if (!this.supported || Notification.permission !== 'granted' || !this.auth.isLoggedIn()) {
      this.permission.set(this.supported ? Notification.permission : 'denied');
      return;
    }
    this.permission.set('granted');
    const reg = await navigator.serviceWorker.ready;
    const { publicKey } = await firstValueFrom(this.http.get<{ publicKey: string }>(`${this.api}/push/public-key`, { context: background() }));
    const serverKey = fromB64Url(publicKey);

    let sub = await reg.pushManager.getSubscription();
    // Clés du serveur changées : l'ancien abonnement ne peut plus recevoir, on le refait.
    if (sub && !sameKey(sub.options.applicationServerKey, serverKey)) {
      await sub.unsubscribe().catch(() => false);
      sub = null;
    }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: serverKey });

    // Format standard du navigateur : { endpoint, keys: { p256dh, auth } }
    const json = sub.toJSON();
    await firstValueFrom(this.http.post(`${this.api}/push/subscriptions`, { endpoint: sub.endpoint, keys: json.keys }, { context: background() }));
    this.endpoint = sub.endpoint;
    this.subscribed.set(true);
  }

  private onWorkerMessage(data: any) {
    if (data?.type === 'navigate' && typeof data.url === 'string' && data.url.startsWith('/')) {
      this.router.navigateByUrl(data.url);
    } else if (data?.type === 'push-resubscribed') {
      this.sync().catch(() => {});
    }
  }

  private handleCallLink() {
    const tree = this.router.parseUrl(this.router.url);
    const qp = tree.queryParams;
    if (!('appel' in qp) && !('repondre' in qp) && !('source' in qp)) return;
    const conv = /^\/messages\/([^/?#]+)/.exec(this.router.url)?.[1];
    if (conv && qp['repondre'] === '1') this.call.autoAnswer(conv);
    // Sans « repondre » : la sonnerie s'affiche d'elle-même (le serveur renvoie l'appel en cours à la connexion).
    this.router.navigate([], { queryParams: { appel: null, repondre: null, source: null }, queryParamsHandling: 'merge', replaceUrl: true });
  }
}

function fromB64Url(s: string): Uint8Array<ArrayBuffer> {
  const b64 = s.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - b64.length % 4) % 4));
  return Uint8Array.from(bin, c => c.charCodeAt(0));
}

function sameKey(a: ArrayBuffer | null, b: Uint8Array): boolean {
  if (!a) return false;
  const x = new Uint8Array(a);
  return x.length === b.length && x.every((v, i) => v === b[i]);
}
