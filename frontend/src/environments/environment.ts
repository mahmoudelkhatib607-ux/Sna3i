export const environment = {
  production: false,
  // Doit pointer vers l'URL du backend .NET (voir launchSettings.json).
  apiUrl: 'https://localhost:7100',
  hubUrl: 'https://localhost:7100/hubs',
  // Appels audio/vidéo (WebRTC) : le STUN permet l'appel direct. Le relais TURN, nécessaire en 4G et sur
  // les réseaux d'entreprise, se règle côté API (Calls:Turn) pour que ses identifiants restent hors du code.
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] as RTCIceServer[]
};
