/** Site et API à la même adresse (réglage App:SingleHost du backend) : l'API répond sous /api. */
export const environment = {
  production: true,
  apiUrl: '/api',
  hubUrl: '/api/hubs',
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] as RTCIceServer[]
};
