import { Injectable, computed, inject, signal } from '@angular/core';
import { catchError, firstValueFrom, of, timeout } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiService } from './api.service';
import { IncomingCall } from '../models/models';
import { CallEvent, RealtimeService } from './realtime.service';
import { t } from '../i18n/i18n';
import { shortNameOf } from '../../shared/names';

export type CallKind = 'audio' | 'video';
/**
 * idle → (outgoing | incoming) → connecting → connected → ended → idle
 * « ended » affiche brièvement la raison (pas de réponse, occupé, terminé…).
 */
export type CallPhase = 'idle' | 'outgoing' | 'incoming' | 'connecting' | 'connected' | 'ended';

export interface CallPeer {
  conversationId: string;
  name: string;
  avatarUrl?: string | null;
}

const RING_TIMEOUT_MS = 35_000;   // sonnerie sans réponse
const CONNECT_TIMEOUT_MS = 20_000; // négociation WebRTC
const DROP_TIMEOUT_MS = 10_000;   // coupure réseau en cours d'appel
const RELAY_TIMEOUT_MS = 4_000;   // réponse du serveur sur le relais d'appel

/**
 * Appels audio / vidéo 1-à-1 en WebRTC (pair-à-pair, chiffré DTLS-SRTP).
 * Le backend (ChatHub) ne relaie que la signalisation ; les flux passent
 * directement entre les navigateurs, ou par le relais TURN s'ils ne peuvent
 * pas se joindre (4G, réseau d'entreprise).
 */
@Injectable({ providedIn: 'root' })
export class CallService {
  private rt = inject(RealtimeService);
  private api = inject(ApiService);

  readonly phase = signal<CallPhase>('idle');
  readonly kind = signal<CallKind>('audio');
  readonly peer = signal<CallPeer | null>(null);
  /** Vrai quand le serveur a confirmé que ça sonne chez l'autre. */
  readonly ringing = signal(false);
  readonly localStream = signal<MediaStream | null>(null);
  readonly remoteStream = signal<MediaStream | null>(null);
  readonly micOn = signal(true);
  readonly camOn = signal(true);
  readonly remoteMicOn = signal(true);
  readonly remoteCamOn = signal(true);
  readonly remoteHasVideo = signal(false);
  readonly reconnecting = signal(false);
  readonly seconds = signal(0);
  readonly endMessage = signal('');
  /** Pour proposer « Rappeler » sur l'écran de fin. */
  readonly canRedial = signal(false);
  readonly active = computed(() => this.phase() !== 'idle');
  /** Caméras disponibles (pour basculer avant / arrière). */
  readonly cameras = signal<MediaDeviceInfo[]>([]);
  readonly localVideo = computed(() => (this.localStream()?.getVideoTracks().length ?? 0) > 0);
  readonly canSwitchCamera = computed(() => this.localVideo() && this.cameras().length > 1);
  /** Aperçu local en miroir (caméra avant) ; pas en caméra arrière. */
  readonly localMirror = signal(true);
  /** Message bref affiché sur l'écran d'appel (« Photo envoyée », erreurs caméra…). */
  readonly notice = signal('');

  private role: 'caller' | 'callee' | null = null;
  private incoming?: IncomingCall;
  private pc?: RTCPeerConnection;
  private pendingIce: RTCIceCandidateInit[] = [];
  private iceServers: RTCIceServer[] = environment.iceServers;
  private ringTimer?: ReturnType<typeof setTimeout>;
  private connectTimer?: ReturnType<typeof setTimeout>;
  private dropTimer?: ReturnType<typeof setTimeout>;
  private closeTimer?: ReturnType<typeof setTimeout>;
  private tick?: ReturnType<typeof setInterval>;
  private connectedAt = 0;
  private tone = new CallTone();
  private makingOffer = false;
  private renegotiateAfterAnswer = false;
  private noticeTimer?: ReturnType<typeof setTimeout>;
  /** Appli ouverte par « Répondre » sur une notification : décrocher dès que l'appel arrive. */
  private autoAnswerFor?: { conversationId: string; until: number };

  constructor() {
    this.rt.call$.subscribe(e => this.onEvent(e).catch(err => {
      console.warn('Appel : erreur de signalisation', err);
      this.failConnection(t('La connexion a échoué.'));
    }));
  }

  // ---------------------------------------------------------------- actions

  /** Appeler l'autre participant d'une conversation. */
  async start(peer: CallPeer, kind: CallKind) {
    if (this.phase() === 'ended') this.reset();
    if (this.phase() !== 'idle') return;
    this.role = 'caller';
    this.kind.set(kind);
    this.peer.set(peer);
    this.phase.set('outgoing');

    try {
      await Promise.all([this.openMedia(kind), this.loadRelay()]);
    } catch (e) {
      this.fail((e as Error).message);
      return;
    }
    if (this.phase() !== 'outgoing') { this.reset(); return; } // raccroché pendant l'autorisation

    let res: string;
    try {
      res = await this.rt.invokeChat<string>('StartCall', peer.conversationId, kind);
    } catch {
      this.fail(t('Connexion au serveur impossible. Réessayez dans un instant.'));
      return;
    }
    if (this.phase() !== 'outgoing') {
      // Raccroché avant la réponse du serveur : on annule côté serveur.
      if (res === 'ringing') this.rt.invokeChat('EndCall').catch(() => {});
      return;
    }

    const first = shortNameOf(peer.name);
    switch (res) {
      case 'ringing':
        this.ringing.set(true);
        this.tone.ringback();
        this.ringTimer = setTimeout(() => this.noAnswer(), RING_TIMEOUT_MS);
        break;
      case 'offline': this.fail(t("{name} n'est pas connecté(e) pour le moment.", { name: first }), true); break;
      case 'busy': this.fail(t('{name} est déjà en communication.', { name: first }), true); break;
      case 'self-busy': this.fail(t('Vous êtes déjà en communication.')); break;
      default: this.fail(t('Appel impossible.'));
    }
  }

  /** « Répondre » depuis une notification système : décroche l'appel de cette conversation (maintenant ou à son arrivée). */
  autoAnswer(conversationId: string) {
    if (this.phase() === 'incoming' && this.incoming?.conversationId === conversationId) { this.accept(); return; }
    this.autoAnswerFor = { conversationId, until: Date.now() + 45_000 };
  }

  /** Rappeler depuis l'écran de fin. */
  redial() {
    const p = this.peer(), k = this.kind();
    this.reset();
    if (p) this.start(p, k);
  }

  /** Décrocher un appel entrant. */
  async accept() {
    const call = this.incoming;
    if (this.phase() !== 'incoming' || !call) return;
    this.tone.stop();
    this.phase.set('connecting');
    try {
      await Promise.all([this.openMedia(call.kind), this.loadRelay()]);
    } catch (e) {
      this.rt.invokeChat('AnswerCall', call.callerConnectionId, false).catch(() => {});
      this.fail((e as Error).message);
      return;
    }
    if (this.phase() !== 'connecting') { this.reset(); return; }

    let ok = false;
    try { ok = await this.rt.invokeChat<boolean>('AnswerCall', call.callerConnectionId, true); } catch { /* ok = false */ }
    if (!ok) { this.fail(t("L'appel a été annulé.")); return; }
    // L'appelant envoie maintenant son offre SDP (cf. onSignal).
    this.connectTimer = setTimeout(() => this.failConnection(t("Impossible d'établir la connexion.")), CONNECT_TIMEOUT_MS);
  }

  /** Refuser un appel entrant. */
  decline() {
    const call = this.incoming;
    if (this.phase() !== 'incoming' || !call) return;
    this.rt.invokeChat('AnswerCall', call.callerConnectionId, false).catch(() => {});
    this.reset();
  }

  /** Raccrocher (ou annuler pendant la sonnerie). */
  hangUp() {
    if (this.phase() === 'idle') return;
    if (this.phase() === 'incoming') { this.decline(); return; }
    if (this.phase() !== 'ended') this.rt.invokeChat('EndCall').catch(() => {});
    this.reset();
  }

  toggleMic() {
    const on = !this.micOn();
    this.localStream()?.getAudioTracks().forEach(t => t.enabled = on);
    this.micOn.set(on);
    this.sendMediaState();
  }

  toggleCam() {
    const tracks = this.localStream()?.getVideoTracks() ?? [];
    if (!tracks.length) return;
    const on = !this.camOn();
    tracks.forEach(t => t.enabled = on);
    this.camOn.set(on);
    this.sendMediaState();
  }

  /** Bascule vers la caméra suivante (avant ↔ arrière) sans couper l'appel. */
  async switchCamera() {
    const stream = this.localStream();
    const old = stream?.getVideoTracks()[0];
    if (!stream || !old) return;
    const cams = this.cameras();
    const idx = cams.findIndex(c => c.deviceId === old.getSettings().deviceId);
    const next = cams.length > 1 ? cams[(idx + 1) % cams.length] : null;
    const wantBack = old.getSettings().facingMode !== 'environment';
    const constraints: MediaTrackConstraints = next
      ? { deviceId: { exact: next.deviceId }, width: { ideal: 1280 }, height: { ideal: 720 } }
      : { facingMode: wantBack ? 'environment' : 'user' };
    let track: MediaStreamTrack;
    try {
      track = (await navigator.mediaDevices.getUserMedia({ video: constraints })).getVideoTracks()[0];
    } catch {
      // Certains téléphones n'ouvrent pas deux caméras à la fois : on libère l'ancienne puis on réessaie.
      old.stop();
      try { track = (await navigator.mediaDevices.getUserMedia({ video: constraints })).getVideoTracks()[0]; }
      catch { this.note(t('Impossible de changer de caméra.')); return; }
    }
    if (!this.active() || this.localStream() !== stream) { track.stop(); return; }
    track.enabled = this.camOn();
    await this.videoSender()?.replaceTrack(track);
    old.stop();
    this.localStream.set(new MediaStream([...stream.getAudioTracks(), track]));
    const facing = track.getSettings().facingMode;
    const label = (next?.label || track.label || '').toLowerCase();
    this.localMirror.set(facing ? facing !== 'environment' : !/(back|rear|arrière|environment)/.test(label));
  }

  /**
   * Passe un appel vocal en vidéo (ou active la caméra si l'appel vidéo a démarré
   * sans) : ajoute la piste vidéo puis renégocie la connexion WebRTC.
   */
  async enableVideo() {
    const pc = this.pc;
    if (this.phase() !== 'connected' || !pc) return;
    const stream = this.localStream();
    if (stream?.getVideoTracks().length) { if (!this.camOn()) this.toggleCam(); return; }
    let track: MediaStreamTrack;
    try {
      track = (await navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }
      })).getVideoTracks()[0];
    } catch {
      this.note(t('Caméra indisponible ou autorisation refusée.'));
      return;
    }
    if (this.pc !== pc || this.phase() !== 'connected') { track.stop(); return; }
    const next = new MediaStream([...(stream?.getAudioTracks() ?? []), track]);
    this.localStream.set(next);
    this.camOn.set(true);
    this.localMirror.set(true);
    this.kind.set('video');
    // Transceiver vidéo déjà négocié mais sans piste (appel vidéo lancé sans caméra) : on le réutilise.
    const tr = pc.getTransceivers().find(t => t.currentDirection !== 'stopped' && t.receiver.track?.kind === 'video' && !t.sender.track);
    if (tr) {
      await tr.sender.replaceTrack(track);
      tr.sender.setStreams?.(next);
      if (tr.direction !== 'sendrecv') tr.direction = 'sendrecv';
    } else {
      pc.addTrack(track, next);
    }
    await this.renegotiate();
    this.sendMediaState();
    this.refreshCameras();
  }

  /** Affiche un court message sur l'écran d'appel. */
  note(text: string) {
    clearTimeout(this.noticeTimer);
    this.notice.set(text);
    this.noticeTimer = setTimeout(() => this.notice.set(''), 3500);
  }

  /** Ferme l'écran de fin. */
  dismiss() { if (this.phase() === 'ended') this.reset(); }

  get hasLocalVideo() { return (this.localStream()?.getVideoTracks().length ?? 0) > 0; }

  // ---------------------------------------------------------------- signalisation

  private async onEvent(e: CallEvent) {
    const convId = this.peer()?.conversationId;
    switch (e.type) {
      case 'incoming': {
        if (this.phase() === 'ended') this.reset();
        if (this.phase() !== 'idle') return; // déjà occupé (le serveur filtre aussi)
        this.role = 'callee';
        this.incoming = e.call;
        this.kind.set(e.call.kind);
        this.peer.set({ conversationId: e.call.conversationId, name: e.call.callerName, avatarUrl: e.call.callerAvatarUrl });
        this.phase.set('incoming');
        this.tone.ring();
        const auto = this.autoAnswerFor;
        if (auto && auto.conversationId === e.call.conversationId) {
          this.autoAnswerFor = undefined;
          if (Date.now() < auto.until) this.accept();
        }
        return;
      }
      case 'handled': // décroché / refusé depuis un autre onglet
        if (this.phase() === 'incoming' && e.conversationId === convId) this.reset();
        return;
      case 'accepted':
        if (this.role !== 'caller' || this.phase() !== 'outgoing' || e.conversationId !== convId) return;
        clearTimeout(this.ringTimer);
        this.tone.stop();
        this.ringing.set(false);
        this.phase.set('connecting');
        this.connectTimer = setTimeout(() => this.failConnection(t("Impossible d'établir la connexion.")), CONNECT_TIMEOUT_MS);
        await this.sendOffer();
        return;
      case 'rejected':
        if (this.role === 'caller' && this.phase() === 'outgoing' && e.conversationId === convId) {
          this.fail(t("{name} n'est pas disponible.", { name: this.firstName() }), true);
        }
        return;
      case 'ended':
        if (e.conversationId !== convId) return;
        if (this.phase() === 'incoming') { this.reset(); return; } // appel manqué
        if (this.phase() !== 'idle' && this.phase() !== 'ended') {
          this.fail(this.phase() === 'connected' ? t('Appel terminé') : t("L'appel a été annulé."));
        }
        return;
      case 'lost':
        if (this.phase() !== 'idle' && this.phase() !== 'ended') this.fail(t('Connexion au serveur perdue.'));
        return;
      case 'signal':
        await this.onSignal(e.signal, e.payload);
        return;
    }
  }

  private async onSignal(type: string, payload: string) {
    if (this.phase() !== 'connecting' && this.phase() !== 'connected') return;
    const data = JSON.parse(payload);

    if (type === 'offer' && this.pc?.remoteDescription) {
      // Renégociation en cours d'appel (vidéo ajoutée par l'autre).
      const pc = this.pc;
      const collision = this.makingOffer || pc.signalingState !== 'stable';
      if (collision) {
        if (this.role === 'caller') return; // l'appelant garde son offre, l'appelé cède
        await pc.setLocalDescription({ type: 'rollback' });
        this.renegotiateAfterAnswer = true;
      }
      await pc.setRemoteDescription(data);
      await pc.setLocalDescription(await pc.createAnswer());
      this.signal('answer', pc.localDescription);
      await this.flushIce();
      if (this.renegotiateAfterAnswer) { this.renegotiateAfterAnswer = false; await this.renegotiate(); }
    } else if (type === 'offer' && this.role === 'callee') {
      const pc = this.createPeer();
      await pc.setRemoteDescription(data);
      // Pistes ajoutées APRÈS l'offre pour réutiliser ses transceivers (audio / vidéo).
      this.addLocalTracks(pc);
      await pc.setLocalDescription(await pc.createAnswer());
      this.signal('answer', pc.localDescription);
      await this.flushIce();
      this.sendMediaState();
    } else if (type === 'answer' && this.pc?.signalingState === 'have-local-offer') {
      await this.pc.setRemoteDescription(data);
      await this.flushIce();
      this.sendMediaState();
    } else if (type === 'ice') {
      if (this.pc?.remoteDescription) await this.pc.addIceCandidate(data).catch(() => {});
      else this.pendingIce.push(data);
    } else if (type === 'media') {
      this.remoteMicOn.set(data.mic !== false);
      this.remoteCamOn.set(data.cam !== false);
    }
  }

  private async sendOffer() {
    const pc = this.createPeer();
    this.addLocalTracks(pc);
    // Appel vidéo sans caméra locale : on veut quand même recevoir la vidéo de l'autre.
    if (this.kind() === 'video' && !this.hasLocalVideo) pc.addTransceiver('video', { direction: 'recvonly' });
    await pc.setLocalDescription(await pc.createOffer());
    this.signal('offer', pc.localDescription);
  }

  private createPeer(): RTCPeerConnection {
    this.pc?.close();
    const pc = new RTCPeerConnection({ iceServers: this.iceServers });
    this.pc = pc;
    pc.onicecandidate = ev => { if (ev.candidate) this.signal('ice', ev.candidate.toJSON()); };
    pc.ontrack = ev => {
      const tracks = [...(this.remoteStream()?.getTracks() ?? []).filter(t => t.id !== ev.track.id), ev.track];
      // Nouvel objet pour que les <video>/<audio> rattachent toutes les pistes.
      this.remoteStream.set(new MediaStream(tracks));
      if (ev.track.kind === 'video') {
        this.remoteHasVideo.set(true);
        // L'autre a activé sa caméra pendant un appel vocal : on passe en affichage vidéo.
        if (this.phase() === 'connected' && this.kind() === 'audio') {
          this.kind.set('video');
          this.note(t('{name} a activé sa caméra.', { name: this.firstName() }));
        }
      }
    };
    const onState = () => {
      if (this.pc !== pc) return;
      const s = pc.connectionState ?? pc.iceConnectionState;
      if (s === 'connected' || pc.iceConnectionState === 'connected' || pc.iceConnectionState === 'completed') this.onConnected();
      else if (s === 'disconnected') this.onDropped();
      else if (s === 'failed') this.failConnection(t('La connexion a échoué.'));
    };
    pc.onconnectionstatechange = onState;
    pc.oniceconnectionstatechange = onState;
    return pc;
  }

  private async renegotiate() {
    const pc = this.pc;
    if (!pc) return;
    try {
      this.makingOffer = true;
      await pc.setLocalDescription(await pc.createOffer());
      this.signal('offer', pc.localDescription);
    } catch (e) {
      console.warn('Renégociation impossible', e);
    } finally {
      this.makingOffer = false;
    }
  }

  private videoSender(): RTCRtpSender | undefined {
    return this.pc?.getSenders().find(s => s.track?.kind === 'video');
  }

  private refreshCameras() {
    navigator.mediaDevices?.enumerateDevices?.()
      .then(d => this.cameras.set(d.filter(x => x.kind === 'videoinput' && !!x.deviceId)))
      .catch(() => this.cameras.set([]));
  }

  private addLocalTracks(pc: RTCPeerConnection) {
    const stream = this.localStream();
    stream?.getTracks().forEach(t => pc.addTrack(t, stream));
  }

  private async flushIce() {
    const list = this.pendingIce;
    this.pendingIce = [];
    for (const c of list) await this.pc?.addIceCandidate(c).catch(() => {});
  }

  private onConnected() {
    clearTimeout(this.connectTimer);
    clearTimeout(this.dropTimer);
    this.reconnecting.set(false);
    if (this.phase() === 'connected') return;
    this.phase.set('connected');
    this.connectedAt = Date.now();
    this.seconds.set(0);
    this.tick = setInterval(() => this.seconds.set(Math.floor((Date.now() - this.connectedAt) / 1000)), 1000);
  }

  private onDropped() {
    if (this.phase() !== 'connected' || this.dropTimer) return;
    this.reconnecting.set(true);
    this.dropTimer = setTimeout(() => {
      this.dropTimer = undefined;
      if (this.pc?.connectionState !== 'connected') {
        this.failConnection(t('Connexion perdue.'));
      }
    }, DROP_TIMEOUT_MS);
  }

  private noAnswer() {
    if (this.phase() !== 'outgoing') return;
    this.rt.invokeChat('EndCall').catch(() => {});
    this.fail(t('{name} ne répond pas.', { name: this.firstName() }), true);
  }

  private signal(type: string, data: unknown) {
    this.rt.invokeChat('SendSignal', type, JSON.stringify(data)).catch(() => {});
  }

  private sendMediaState() {
    if (this.pc) this.signal('media', { mic: this.micOn(), cam: this.camOn() });
  }

  // ---------------------------------------------------------------- médias

  /** Relais d'appel donné par le serveur ; sans réponse, on tente l'appel direct. */
  private async loadRelay() {
    const relay = await firstValueFrom(this.api.iceServers().pipe(timeout(RELAY_TIMEOUT_MS), catchError(() => of([]))));
    this.iceServers = [...environment.iceServers, ...relay];
  }

  private async openMedia(kind: CallKind) {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error(t('Les appels nécessitent une connexion sécurisée (HTTPS ou localhost).'));
    }
    const audio: MediaTrackConstraints = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio,
        video: kind === 'video' ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' } : false
      });
    } catch (e) {
      if (kind !== 'video') throw new Error(t('Micro indisponible ou autorisation refusée.'));
      // Pas de caméra (ou refusée) : on bascule en audio seul plutôt que d'échouer.
      try { stream = await navigator.mediaDevices.getUserMedia({ audio }); }
      catch { throw new Error(t('Micro et caméra indisponibles ou autorisation refusée.')); }
    }
    this.micOn.set(true);
    this.camOn.set(stream.getVideoTracks().length > 0);
    this.localMirror.set(true);
    this.localStream.set(stream);
    this.refreshCameras();
  }

  // ---------------------------------------------------------------- fin d'appel

  /** Échec après avoir décroché : le serveur termine aussi l'appel, sinon les deux personnes resteraient « occupées ». */
  private failConnection(message: string) {
    if (this.phase() === 'idle' || this.phase() === 'ended') return;
    this.rt.invokeChat('EndCall').catch(() => {});
    this.fail(message);
  }

  /** Coupe les médias et affiche la raison de fin quelques secondes. */
  private fail(message: string, redial = false) {
    if (this.phase() === 'idle') return;
    const keepPeer = this.peer(), keepKind = this.kind();
    this.teardown();
    this.peer.set(keepPeer);
    this.kind.set(keepKind);
    this.endMessage.set(message);
    this.canRedial.set(redial && this.role === 'caller');
    this.phase.set('ended');
    this.closeTimer = setTimeout(() => { if (this.phase() === 'ended') this.reset(); }, 4000);
  }

  private reset() {
    this.teardown();
    this.role = null;
    this.peer.set(null);
    this.endMessage.set('');
    this.canRedial.set(false);
    this.phase.set('idle');
  }

  private teardown() {
    this.tone.stop();
    [this.ringTimer, this.connectTimer, this.dropTimer, this.closeTimer].forEach(t => clearTimeout(t));
    this.dropTimer = undefined;
    clearInterval(this.tick);
    if (this.pc) {
      this.pc.onicecandidate = this.pc.ontrack = this.pc.onconnectionstatechange = this.pc.oniceconnectionstatechange = null;
      this.pc.close();
      this.pc = undefined;
    }
    this.localStream()?.getTracks().forEach(t => t.stop());
    this.localStream.set(null);
    this.remoteStream.set(null);
    this.pendingIce = [];
    this.incoming = undefined;
    this.ringing.set(false);
    this.reconnecting.set(false);
    this.remoteHasVideo.set(false);
    this.remoteMicOn.set(true);
    this.remoteCamOn.set(true);
    this.seconds.set(0);
    this.cameras.set([]);
    this.makingOffer = false;
    this.renegotiateAfterAnswer = false;
    clearTimeout(this.noticeTimer);
    this.notice.set('');
  }

  private firstName() { return shortNameOf(this.peer()?.name) || t('Votre contact'); }
}

/** Sonnerie d'appel entrant et tonalité de retour d'appel, générées en Web Audio (aucun fichier). */
class CallTone {
  private ctx?: AudioContext;
  private timer?: ReturnType<typeof setInterval>;
  private live = new Set<OscillatorNode>();

  /** Appel entrant : petite mélodie répétée. */
  ring() {
    this.loop(() => {
      [[784, 0], [988, .2], [784, .55], [988, .75]].forEach(([f, at]) => this.beep(f, at, .16, .09));
    }, 2400);
  }

  /** Appel sortant : tonalité « ça sonne » (425 Hz, 1 s / 3 s). */
  ringback() { this.loop(() => this.beep(425, 0, 1, .05), 4000); }

  stop() {
    clearInterval(this.timer);
    this.timer = undefined;
    this.live.forEach(o => { try { o.stop(); } catch { /* déjà arrêté */ } });
    this.live.clear();
  }

  private loop(play: () => void, every: number) {
    this.stop();
    try {
      this.ctx ??= new AudioContext();
      this.ctx.resume().catch(() => {});
    } catch { return; } // Web Audio indisponible : appel silencieux
    play();
    this.timer = setInterval(play, every);
  }

  private beep(freq: number, at: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    const t = ctx.currentTime + at;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + .02);
    gain.gain.setValueAtTime(vol, t + dur - .04);
    gain.gain.linearRampToValueAtTime(0, t + dur);
    osc.connect(gain).connect(ctx.destination);
    osc.onended = () => this.live.delete(osc);
    this.live.add(osc);
    osc.start(t);
    osc.stop(t + dur + .02);
  }
}
