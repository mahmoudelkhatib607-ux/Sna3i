/** Enregistrement d'un message vocal au micro (page Messages et fenêtres de discussion). */
export class VoiceRecorder {
  recording = false;
  seconds = 0;
  private recorder?: MediaRecorder;
  private stream?: MediaStream;
  private chunks: Blob[] = [];
  private timer?: ReturnType<typeof setInterval>;

  /** Durée affichée : « 0:07 ». */
  get label() {
    return `${Math.floor(this.seconds / 60)}:${(this.seconds % 60).toString().padStart(2, '0')}`;
  }

  /** Démarre l'enregistrement ; échoue si le micro est absent ou refusé. */
  async start(): Promise<void> {
    if (this.recording) return;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    this.chunks = [];
    this.recorder = new MediaRecorder(this.stream);
    this.recorder.ondataavailable = e => { if (e.data.size) this.chunks.push(e.data); };
    this.recorder.start();
    this.recording = true;
    this.seconds = 0;
    this.timer = setInterval(() => this.seconds++, 1000);
  }

  /** Abandonne l'enregistrement et libère le micro. */
  cancel() {
    if (this.recorder && this.recording) {
      this.recorder.onstop = null;
      try { this.recorder.stop(); } catch { /* déjà arrêté */ }
    }
    this.release();
  }

  /** Termine l'enregistrement et rend le fichier à envoyer (null s'il est vide). */
  stop(): Promise<File | null> {
    const mr = this.recorder;
    if (!mr || !this.recording) return Promise.resolve(null);
    return new Promise(resolve => {
      mr.onstop = () => {
        const type = mr.mimeType || 'audio/webm';
        const blob = new Blob(this.chunks, { type });
        this.release();
        resolve(blob.size ? new File([blob], `voice-${Date.now()}.${type.includes('ogg') ? 'ogg' : 'webm'}`, { type }) : null);
      };
      try { mr.stop(); } catch { this.release(); resolve(null); }
    });
  }

  private release() {
    this.recording = false;
    this.chunks = [];
    this.stream?.getTracks().forEach(t => t.stop());
    this.stream = undefined;
    clearInterval(this.timer);
  }
}
