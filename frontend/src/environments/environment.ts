export const environment = {
  production: false,
  // Doit pointer vers l'URL du backend .NET (voir launchSettings.json).
  apiUrl: 'https://localhost:7100',
  hubUrl: 'https://localhost:7100/hubs',
  // Serveurs ICE pour les appels audio/vidéo (WebRTC). Le STUN suffit sur un même
  // réseau ; en production, ajouter un serveur TURN (ex. coturn) pour les réseaux
  // d'entreprise / 4G : { urls: 'turn:turn.mondomaine.tn:3478', username: '…', credential: '…' }
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] as RTCIceServer[]
};
