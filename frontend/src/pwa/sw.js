/*
 * YedPro : service worker de l'application installable.
 *  - Notifications push (messages, appels, cloche) même quand l'application est fermée.
 *  - Boutons « Répondre » / « Refuser » sur un appel entrant.
 *  - Démarrage hors connexion : la dernière version de l'application reste disponible.
 * Le contenu des notifications arrive déjà traduit dans la langue de l'utilisateur (serveur).
 */
const VERSION = 'yedpro-v3';
const SHELL = VERSION + '-shell';
const ASSETS = VERSION + '-assets';
const ICON = '/icons/icon-192.png';
const BADGE = '/icons/badge-96.png';
const RING_VIBRATION = [500, 250, 500, 250, 500, 250, 500, 250, 500];

self.addEventListener('install', event => {
  self.skipWaiting();
  event.waitUntil(caches.open(SHELL).then(c => c.addAll(['/', '/manifest.webmanifest', ICON])).catch(() => {}));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => OWN_CACHE.test(k) && !k.startsWith(VERSION)).map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

// ---------- Cache : pages en « réseau d'abord », fichiers à nom versionné en « cache d'abord » ----------

/** Nos caches, y compris ceux d'avant le changement de nom de l'application. */
const OWN_CACHE = /^(yedpro|sna3i)-/;

/**
 * Serveur de développement : un fichier peut y changer sans changer de nom (dépendances recalculées par Vite).
 * Servi depuis le cache, il chargerait une seconde copie d'Angular : on demande donc toujours le réseau d'abord.
 */
const IS_DEV = ['localhost', '127.0.0.1'].includes(self.location.hostname);

const HASHED = /-[A-Z0-9]{8}\.(js|css|woff2?|png|svg|jpg|webp)$/;

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  // API, cartes et autres sites : jamais interceptés. Outils du serveur de développement non plus.
  if (url.origin !== self.location.origin || url.pathname.startsWith('/@') || url.pathname.includes('ng-cli-ws')) return;

  if (req.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const res = await fetch(req);
        // Page complétée par le serveur (fiche d'un artisan…) : son contenu n'a pas sa place au démarrage hors connexion.
        if (res.ok && !res.headers.has('X-YedPro-Page')) (await caches.open(SHELL)).put('/', res.clone());
        return res;
      } catch {
        return (await caches.match('/')) || Response.error();
      }
    })());
    return;
  }

  if (!IS_DEV && HASHED.test(url.pathname)) {
    event.respondWith((async () => {
      const hit = await caches.match(req);
      if (hit) return hit;
      const res = await fetch(req);
      if (res.ok) (await caches.open(ASSETS)).put(req, res.clone());
      return res;
    })());
    return;
  }

  // Le reste (main.js en développement, icônes, manifeste) : réseau, puis copie en cache si hors ligne.
  event.respondWith((async () => {
    try {
      const res = await fetch(req);
      if (res.ok && (url.pathname.startsWith('/icons/') || url.pathname.endsWith('.webmanifest') || /\.(js|css)$/.test(url.pathname)))
        (await caches.open(ASSETS)).put(req, res.clone());
      return res;
    } catch {
      return (await caches.match(req)) || Response.error();
    }
  })());
});

// ---------- Notifications push ----------

/** Appels refusés depuis cet appareil : leur « fin d'appel » n'a pas besoin d'être affichée. */
const declinedHere = new Map();

self.addEventListener('push', event => {
  let d;
  try { d = event.data ? event.data.json() : {}; }
  catch { d = { title: 'YedPro', body: event.data ? event.data.text() : '' }; }
  event.waitUntil(handlePush(d || {}));
});

async function visibleWindow() {
  const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return wins.find(w => w.visibilityState === 'visible' && w.focused) || null;
}

async function handlePush(d) {
  const tag = d.tag || undefined;

  if (d.type === 'call-end') {
    // Appel pris ou refusé (sur un autre appareil ou depuis la notification) : la sonnerie s'arrête.
    const ringing = tag ? await self.registration.getNotifications({ tag }) : [];
    ringing.forEach(n => n.close());
    const declined = tag && declinedHere.has(tag) && Date.now() - declinedHere.get(tag) < 120000;
    if (declined) declinedHere.delete(tag);
    if (!ringing.length || declined || await visibleWindow()) return;
    // Chrome exige une notification visible pour chaque push : on remplace la sonnerie, sans son.
    return show(d, { silent: true, requireInteraction: false, actions: [] });
  }

  // Application ouverte et au premier plan : elle affiche déjà le message ou l'appel elle-même.
  if (await visibleWindow()) return;

  if (d.type === 'call') {
    return show(d, { requireInteraction: true, renotify: true, vibrate: RING_VIBRATION });
  }
  return show(d, { renotify: !!tag && d.type === 'message' });
}

function show(d, extra) {
  const options = {
    body: d.body || '',
    tag: d.tag || undefined,
    icon: d.icon || ICON,
    badge: BADGE,
    lang: d.lang || undefined,
    dir: d.dir || 'auto',
    timestamp: d.ts || Date.now(),
    requireInteraction: !!d.requireInteraction,
    actions: (d.actions || []).slice(0, 2).map(a => ({ action: a.action, title: a.title })),
    data: { url: d.url || '/', type: d.type || 'notification', declineUrl: d.declineUrl || null },
    ...extra,
  };
  if (!options.tag) delete options.renotify;
  return self.registration.showNotification(d.title || 'YedPro', options);
}

self.addEventListener('notificationclick', event => {
  const n = event.notification;
  const data = n.data || {};
  n.close();

  if (event.action === 'decline') {
    if (n.tag) declinedHere.set(n.tag, Date.now());
    if (data.declineUrl)
      event.waitUntil(fetch(data.declineUrl, { method: 'POST', mode: 'no-cors', credentials: 'omit', keepalive: true }).catch(() => {}));
    return;
  }

  let url = data.url || '/';
  if (event.action === 'answer') url += (url.includes('?') ? '&' : '?') + 'repondre=1';
  event.waitUntil(openApp(url));
});

/** Ramène l'application au premier plan (fenêtre existante) ou l'ouvre, puis va à la page demandée. */
async function openApp(url) {
  const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  const win = wins.find(w => new URL(w.url).origin === self.location.origin);
  if (win) {
    try { await win.focus(); } catch { /* le navigateur peut refuser le focus */ }
    win.postMessage({ type: 'navigate', url });
    return;
  }
  await self.clients.openWindow(url);
}

// Le navigateur a renouvelé l'abonnement push : on se réabonne, l'application l'enverra au serveur à sa prochaine ouverture.
self.addEventListener('pushsubscriptionchange', event => {
  const options = event.oldSubscription && event.oldSubscription.options;
  if (!options) return;
  event.waitUntil(self.registration.pushManager.subscribe(options).then(async () => {
    const wins = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    wins.forEach(w => w.postMessage({ type: 'push-resubscribed' }));
  }).catch(() => {}));
});
