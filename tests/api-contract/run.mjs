// Scénario déterministe du test de contrat : appelle les 158 endpoints HTTP de l'API YedPro
// (cas nominaux et cas d'erreur) et enregistre chaque réponse normalisée.
//
//   node run.mjs <apiUrl> <fichier de sortie> [dossier de la DLL lancée]
//
// Le dossier de la DLL sert à lire les SMS (App_Data/sms) et e-mails (App_Data/mails) simulés.
// Prévu pour tourner sur une base YedPro_Contract restaurée à neuf (voir contract.mjs).
import crypto from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import { httpRequest, multipart } from './http.mjs';
import { createNormalizer } from './normalize.mjs';

// ---------------------------------------------------------------------------------------------
// Les 158 endpoints du contrat (méthode + route) : la couverture est vérifiée en fin d'exécution.
// ---------------------------------------------------------------------------------------------
export const ENDPOINTS = `
GET /appointments
GET /artisans/{id}/availability
GET /artisans/{id}/slots
GET /cities
GET /push/public-key
GET /trades
GET /admin/artisans/pending
GET /admin/reports
GET /admin/reviews/reported
GET /admin/stats
GET /admin/verifications
GET /artisans
GET /artisans/following
GET /artisans/me/dashboard
GET /artisans/suggestions
GET /artisans/{id}
GET /conversations
GET /quotes/{quoteId}
GET /conversations/{id}/messages
GET /conversations/{id}/quotes
GET /calls/ice-servers
GET /hashtags
GET /hashtags/{tag}
GET /job-requests/mine
GET /job-requests/open
GET /job-requests/nearby
GET /job-requests/{id}
GET /notifications
GET /notifications/unread-count
GET /posts
GET /posts/saved
GET /posts/{id}
GET /posts/{id}/comments
GET /stories
GET /users/blocked
GET /users/presence
GET /users/search
GET /verification/documents/{id}/file
GET /verification/me
POST /appointments
POST /appointments/{id}/cancel
POST /appointments/{id}/confirm
POST /appointments/{id}/decline
PUT /artisans/me/availability
POST /artisans/{id}/reviews
POST /calls/decline
DELETE /push/subscriptions
POST /push/subscriptions
POST /reviews/{id}/report
POST /admin/artisans/{id}/reject
POST /admin/artisans/{id}/verify
POST /admin/reports/{id}/resolve
POST /admin/reviews/{id}/hide
POST /admin/users/{id}/reactivate
POST /admin/users/{id}/suspend
GET /admin/users
GET /admin/users/{id}
POST /admin/users/{id}/warn
GET /admin/listings
POST /admin/listings/{id}/withdraw
POST /admin/listings/{id}/restore
GET /admin/actions
GET /admin/dashboard
POST /artisans/me/avatar
POST /artisans/me/before-after
DELETE /artisans/me/before-after/{itemId}
DELETE /artisans/{artisanId}/follow
POST /artisans/{artisanId}/follow
PUT /artisans/{id}
POST /auth/forgot-password
POST /auth/login
POST /auth/register
POST /auth/reset-password
POST /conversations
PUT /quotes/{quoteId}
PUT /quotes/{quoteId}/progress
PUT /quotes/{quoteId}/content
POST /quotes/{quoteId}/cancel
GET /quotes/{quoteId}/revisions
GET /site/artisans/{id}
GET /site/publications/{id}
GET /site/metiers/plombier
GET /site/metiers/plombier/tunis
GET /site/robots.txt
POST /conversations/{id}/messages
POST /conversations/{id}/read
POST /conversations/{id}/quotes
POST /job-requests
POST /job-requests/{id}/close
POST /job-requests/{id}/reopen
POST /job-requests/{id}/respond
POST /media/upload
POST /notifications/read-all
POST /notifications/{id}/read
POST /posts
DELETE /posts/{id}
POST /posts/{id}/comments
DELETE /posts/{id}/hide
POST /posts/{id}/hide
POST /posts/{id}/like
POST /posts/{id}/photos
DELETE /posts/{id}/react
POST /posts/{id}/react
DELETE /posts/{id}/save
POST /posts/{id}/save
POST /posts/{id}/share
DELETE /posts/{postId}/comments/{commentId}
POST /reports
POST /stories
POST /stories/upload
PUT /users/me/language
DELETE /users/{id}/block
POST /users/{id}/block
POST /verification/documents
DELETE /verification/documents/{id}
POST /verification/phone/send
POST /verification/phone/verify
GET /marketplace
GET /marketplace/mine
GET /marketplace/saved
GET /marketplace/{id}
POST /marketplace
PUT /marketplace/{id}
PUT /marketplace/{id}/status
DELETE /marketplace/{id}
POST /marketplace/{id}/contact
POST /marketplace/{id}/save
DELETE /marketplace/{id}/save
GET /site/marketplace/{id}
GET /catalog
GET /admin/trades
POST /admin/trades
PUT /admin/trades/{id}
DELETE /admin/trades/{id}
GET /admin/categories
POST /admin/categories
PUT /admin/categories/{id}
DELETE /admin/categories/{id}
GET /admin/words
POST /admin/words
DELETE /admin/words/{id}
GET /admin/team
POST /admin/team
DELETE /admin/team/{id}
GET /admin/broadcasts
GET /admin/broadcasts/audience
POST /admin/broadcasts
POST /admin/artisans/{id}/feature
DELETE /admin/artisans/{id}/feature
GET /admin/exports/users
GET /admin/exports/quotes
GET /admin/exports/listings
GET /admin/support
POST /admin/support/{id}/reply
POST /admin/support/{id}/close
POST /support
GET /support/mine
POST /support/{id}/messages
GET /users/me/roles
`.trim().split('\n').map(l => l.trim());

const GUID_RE = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g;
const endpointKey = (method, path) =>
  `${method} ${path.split('?')[0].replace(GUID_RE, '{}').replace(/^(\/admin\/(?:trades|categories|words))\/\d+$/, '$1/{}').replace(/^\/hashtags\/.+/, '/hashtags/{}').replace(/\/+$/, '').toLowerCase()}`;
const ENDPOINT_KEYS = new Map(ENDPOINTS.map(e => {
  const [m, p] = e.split(' ');
  return [endpointKey(m, p.replace(/\{[^}]+\}/g, '00000000-0000-0000-0000-000000000000')), e];
}));

// ---------------------------------------------------------------------------------------------
// Données de test (inventées) et fichiers générés en mémoire (octets identiques à chaque fois).
// ---------------------------------------------------------------------------------------------
const DEMO_PASSWORD = 'Test#2026';
const ADMIN = { email: 'admin@yedpro.tn', password: 'Admin#2026' };
const NEW_PASSWORD = 'Contrat#2026';
const DOMAIN = 'contrat.yedpro.test';
const ABSENT = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'; // GUID qui n'existe nulle part
const PHONE = '29 000 101';                              // numéro inventé (format tunisien valide)

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function pngChunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
/** Petite image PNG unie (deflate niveau 0 : octets stables quelle que soit la version de zlib). */
function png(w, h, [r, g, b]) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const row = w * 3 + 1, raw = Buffer.alloc(row * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) raw.set([r, g, b], y * row + 1 + x * 3);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    pngChunk('IHDR', ihdr), pngChunk('IDAT', zlib.deflateSync(raw, { level: 0 })), pngChunk('IEND', Buffer.alloc(0))]);
}
const PNG_BLUE = png(4, 4, [24, 119, 242]);
const PNG_GREEN = png(4, 4, [66, 183, 42]);
const PDF = Buffer.from('%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[]/Count 0>>endobj\ntrailer<</Root 1 0 R>>\n%%EOF\n', 'latin1');
const FAKE_PDF = Buffer.from('<html>pas un pdf</html>', 'utf8');
const file = (name, filename, type, data) => ({ name, filename, type, data });

// ---------------------------------------------------------------------------------------------
// Enregistreur : chaque appel est conservé brut, puis normalisé en fin d'exécution.
// ---------------------------------------------------------------------------------------------
function createRecorder(api) {
  const steps = [];
  const unexpected = [];
  const covered = new Set();
  const unknown = new Set();

  async function call(label, method, path, { as = null, json, form, expect } = {}) {
    const headers = {};
    let body = null;
    if (as) headers.Authorization = 'Bearer ' + as;
    if (json !== undefined) { headers['Content-Type'] = 'application/json'; body = Buffer.from(JSON.stringify(json), 'utf8'); }
    if (form) { const m = multipart(form); headers['Content-Type'] = m.contentType; body = m.body; }

    const res = await httpRequest(api, method, path, { headers, body });
    const contentType = (res.headers['content-type'] || '').toLowerCase().replace(/\s+/g, '');
    let kind = 'empty', parsed = null;
    if (res.body.length) {
      if (contentType.includes('json')) { kind = 'json'; parsed = JSON.parse(res.body.toString('utf8')); }
      else if (contentType.startsWith('text/')) { kind = 'text'; parsed = res.body.toString('utf8'); }
      else { kind = 'binary'; parsed = { size: res.body.length, sha256: crypto.createHash('sha256').update(res.body).digest('hex') }; }
    }
    steps.push({ n: steps.length + 1, step: label, method, path, status: res.status, contentType, kind, body: parsed });

    const key = ENDPOINT_KEYS.get(endpointKey(method, path));
    if (key) covered.add(key); else unknown.add(`${method} ${path}`);
    const expected = expect === undefined ? null : [].concat(expect);
    if (expected && !expected.includes(res.status)) {
      unexpected.push({ n: steps.length, step: label, method, path, expected: expected.join('|'), status: res.status });
      console.warn(`  ! étape ${steps.length} « ${label} » : statut ${res.status} (attendu ${expected.join('|')})`
        + (kind === 'text' || kind === 'json' ? ' — ' + JSON.stringify(parsed).slice(0, 300) : ''));
    }
    return { status: res.status, body: parsed, kind };
  }
  return { call, steps, unexpected, covered, unknown };
}

// ---------------------------------------------------------------------------------------------
// Lecture des SMS / e-mails simulés écrits par l'API lancée.
// ---------------------------------------------------------------------------------------------
const listFiles = dir => (existsSync(dir) ? readdirSync(dir) : []);
function newFiles(dir, before) {
  const known = new Set(before);
  return listFiles(dir).filter(f => !known.has(f)).sort();
}
function decodeEml(raw) {
  const sep = raw.search(/\r?\n\r?\n/);
  const head = raw.slice(0, sep), body = raw.slice(sep).trim();
  const enc = (/^Content-Transfer-Encoding:\s*(\S+)/im.exec(head)?.[1] || '').toLowerCase();
  if (enc === 'base64') return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
  if (enc === 'quoted-printable') {
    const bytes = body.replace(/=\r?\n/g, '').replace(/=([0-9A-F]{2})/gi, (_, h) => String.fromCharCode(parseInt(h, 16)));
    return Buffer.from(bytes, 'latin1').toString('utf8');
  }
  return body;
}

// ---------------------------------------------------------------------------------------------
// Scénario
// ---------------------------------------------------------------------------------------------
export async function runScenario({ api, out, apiDir, windowStart = Date.now() - 1000, log = console.log }) {
  const t0 = Date.now();
  const { call, steps, unexpected, covered, unknown } = createRecorder(api);
  const smsDir = join(apiDir, 'App_Data', 'sms');
  const mailDir = join(apiDir, 'App_Data', 'mails');
  const tok = {}, id = {};

  async function login(label, key, email, password, expect = 200) {
    const r = await call(label, 'POST', '/auth/login', { json: { email, password }, expect });
    if (r.status === 200) { tok[key] = r.body.token; id[key] = r.body.userId; }
    return r;
  }
  const idOf = (r, field = 'id') => (r && r.kind === 'json' && r.body && r.body[field]) || ABSENT;

  // ===== 1. Référentiels publics et connexion =====
  log('[run] référentiels, connexion, inscription');
  await call('Métiers', 'GET', '/trades', { expect: 200 });
  await call('Villes', 'GET', '/cities', { expect: 200 });
  await call('Clé publique push', 'GET', '/push/public-key', { expect: 200 });
  await call('Connexion : mauvais mot de passe', 'POST', '/auth/login', { json: { email: 'client6001@demo.yedpro.tn', password: 'Mauvais#1' }, expect: 401 });
  await call('Connexion : e-mail inconnu', 'POST', '/auth/login', { json: { email: `inconnu@${DOMAIN}`, password: DEMO_PASSWORD }, expect: 401 });
  await call('Connexion : mot de passe absent (validation)', 'POST', '/auth/login', { json: { email: 'client6001@demo.yedpro.tn' }, expect: 400 });
  await login('Connexion client démo (Khaled Haddad)', 'K', 'client6001@demo.yedpro.tn', DEMO_PASSWORD);
  await login('Connexion artisan démo (Rania Mejri)', 'R', 'artisan2@demo.yedpro.tn', DEMO_PASSWORD);
  await login('Connexion artisan démo 5', 'H', 'artisan5@demo.yedpro.tn', DEMO_PASSWORD);
  await login('Connexion admin', 'AD', ADMIN.email, ADMIN.password);

  // ===== 2. Inscriptions =====
  const reg = (email, fullName, roles, extra = {}) => ({ email, password: NEW_PASSWORD, fullName, roles, cityId: 1, ...extra });
  await call('Inscription : aucun rôle (validation)', 'POST', '/auth/register', { json: reg(`vide@${DOMAIN}`, 'Sans Rôle', []), expect: 400 });
  await call('Inscription : rôle Admin refusé', 'POST', '/auth/register', { json: reg(`admin@${DOMAIN}`, 'Faux Admin', ['Admin']), expect: 400 });
  await call('Inscription : mot de passe trop faible', 'POST', '/auth/register', { json: { ...reg(`faible@${DOMAIN}`, 'Mot Faible', ['Client']), password: 'abcdef' }, expect: 400 });
  await call('Inscription : e-mail invalide', 'POST', '/auth/register', { json: reg('pas-un-email', 'E-mail Invalide', ['Client']), expect: 400 });
  let r = await call('Inscription nouveau client', 'POST', '/auth/register', { json: reg(`client@${DOMAIN}`, 'Client Contrat', ['Client']), expect: 200 });
  tok.C = r.body?.token; id.C = r.body?.userId ?? ABSENT;
  await call('Inscription : e-mail déjà utilisé', 'POST', '/auth/register', { json: reg(`client@${DOMAIN}`, 'Client Contrat', ['Client']), expect: 409 });
  r = await call('Inscription nouvel artisan (plombier)', 'POST', '/auth/register', { json: reg(`artisan@${DOMAIN}`, 'Artisan Contrat', ['Artisan'], { tradeIds: [5] }), expect: 200 });
  tok.A = r.body?.token; id.A = r.body?.userId ?? ABSENT;
  r = await call('Inscription compte à suspendre (1)', 'POST', '/auth/register', { json: reg(`suspendu1@${DOMAIN}`, 'Suspendu Premier', ['Client']), expect: 200 });
  tok.S1 = r.body?.token; id.S1 = r.body?.userId ?? ABSENT;
  r = await call('Inscription compte à suspendre (2)', 'POST', '/auth/register', { json: reg(`suspendu2@${DOMAIN}`, 'Suspendu Second', ['Client']), expect: 200 });
  tok.S2 = r.body?.token; id.S2 = r.body?.userId ?? ABSENT;
  await login('Connexion nouveau client', 'C', `client@${DOMAIN}`, NEW_PASSWORD);

  // ===== 3. Accès refusés =====
  await call('Notifications sans jeton', 'GET', '/notifications', { expect: 401 });
  await call('Conversations sans jeton', 'GET', '/conversations', { expect: 401 });
  await call('Stats admin par un client', 'GET', '/admin/stats', { as: tok.C, expect: 403 });
  await call('Stats admin sans jeton', 'GET', '/admin/stats', { expect: 401 });
  await call('Upload sans jeton', 'POST', '/media/upload', { form: [file('files', 'a.png', 'image/png', PNG_BLUE)], expect: 401 });

  // ===== 4. Langue =====
  await call('Langue non prise en charge', 'PUT', '/users/me/language', { as: tok.C, json: { language: 'en' }, expect: 400 });
  await call('Langue du client : derja', 'PUT', '/users/me/language', { as: tok.C, json: { language: 'aeb' }, expect: 204 });
  await call('Langue sans jeton', 'PUT', '/users/me/language', { json: { language: 'fr' }, expect: 401 });

  // ===== 5. Téléversements =====
  log('[run] médias, profil artisan, recherche');
  await call('Upload sans fichier', 'POST', '/media/upload', { as: tok.A, form: [{ name: 'note', value: 'rien' }], expect: 400 });
  await call('Upload type non autorisé', 'POST', '/media/upload', { as: tok.A, form: [file('files', 'notes.txt', 'text/plain', Buffer.from('bonjour'))], expect: 400 });
  r = await call('Upload de deux photos', 'POST', '/media/upload', { as: tok.A, form: [file('files', 'avant.png', 'image/png', PNG_BLUE), file('files', 'apres.png', 'image/png', PNG_GREEN)], expect: 200 });
  const [U1, U2] = r.body?.urls ?? ['https://localhost/uploads/x.png', 'https://localhost/uploads/y.png'];
  await call('Upload de 11 fichiers (max 10)', 'POST', '/media/upload', { as: tok.A, form: Array.from({ length: 11 }, (_, i) => file('files', `p${i}.png`, 'image/png', PNG_BLUE)), expect: 400 });

  // ===== 6. Profil artisan =====
  await call('Profil du nouvel artisan (anonyme)', 'GET', `/artisans/${id.A}`, { expect: 200 });
  await call('Mise à jour du profil artisan', 'PUT', `/artisans/${id.A}`, { as: tok.A, json: { bio: 'Plombier chauffagiste, dépannage rapide sur le Grand Tunis.', yearsExperience: 7, cityId: 1, availability: 0, tradeIds: [5, 7], acceptsUrgent: true }, expect: 204 });
  await call("Mise à jour du profil d'un autre artisan", 'PUT', `/artisans/${id.R}`, { as: tok.A, json: { bio: 'x', yearsExperience: 1, availability: 0 }, expect: 403 });
  await call('Mise à jour de profil par un client', 'PUT', `/artisans/${id.A}`, { as: tok.C, json: { bio: 'x', yearsExperience: 1, availability: 0 }, expect: 403 });
  await call('Photo de profil', 'POST', '/artisans/me/avatar', { as: tok.A, form: [file('file', 'avatar.png', 'image/png', PNG_BLUE)], expect: 200 });
  await call('Photo de profil sans fichier', 'POST', '/artisans/me/avatar', { as: tok.A, form: [{ name: 'autre', value: 'x' }], expect: 400 });
  r = await call('Avant/après : ajout', 'POST', '/artisans/me/before-after', { as: tok.A, json: { title: 'Salle de bain rénovée', description: 'Remplacement complet de la tuyauterie.', beforeUrl: U1, afterUrl: U2 }, expect: 200 });
  await call('Avant/après : plusieurs médias', 'POST', '/artisans/me/before-after', { as: tok.A, json: { title: 'Terrasse', beforeUrl: U1, afterUrl: U2, moreBefore: [U2], moreAfter: [U1, U2] }, expect: 200 });
  await call('Avant/après : trop de médias', 'POST', '/artisans/me/before-after', { as: tok.A, json: { title: 'Terrasse', beforeUrl: U1, afterUrl: U2, moreBefore: Array(10).fill(U1) }, expect: 400 });
  await call('Avant/après : photo hors /uploads', 'POST', '/artisans/me/before-after', { as: tok.A, json: { title: 'Cuisine', beforeUrl: 'https://exemple.test/x.png', afterUrl: U2 }, expect: 400 });
  await call('Avant/après : par un client', 'POST', '/artisans/me/before-after', { as: tok.C, json: { title: 'Cuisine', beforeUrl: U1, afterUrl: U2 }, expect: 403 });
  r = await call('Avant/après : second ajout', 'POST', '/artisans/me/before-after', { as: tok.A, json: { title: 'Chauffe-eau', beforeUrl: U2, afterUrl: U1 }, expect: 200 });
  const BA2 = idOf(r);
  await call('Avant/après : suppression', 'DELETE', `/artisans/me/before-after/${BA2}`, { as: tok.A, expect: 204 });
  await call('Avant/après : suppression déjà faite', 'DELETE', `/artisans/me/before-after/${BA2}`, { as: tok.A, expect: 404 });
  await call('Profil du nouvel artisan (client)', 'GET', `/artisans/${id.A}`, { as: tok.C, expect: 200 });
  await call('Profil artisan inexistant', 'GET', `/artisans/${ABSENT}`, { expect: 404 });
  await call('Profil artisan démo (anonyme)', 'GET', `/artisans/${id.R}`, { expect: 200 });

  // ===== 7. Recherche d'artisans =====
  await call('Recherche : 5 premiers', 'GET', '/artisans?take=5', { expect: 200 });
  await call('Recherche : plombiers à Tunis', 'GET', '/artisans?tradeId=5&cityId=1&take=5', { as: tok.C, expect: 200 });
  await call('Recherche : gouvernorat de Manouba', 'GET', '/artisans?governorate=Manouba&take=5', { expect: 200 });
  await call('Fil : gouvernorat de Sfax', 'GET', '/posts?governorate=Sfax&size=3', { expect: 200 });
  await call('Recherche par nom', 'GET', '/artisans?q=Contrat', { expect: 200 });
  await call('Recherche près de Tunis (3 km)', 'GET', '/artisans?lat=36.8065&lng=10.1815&radiusKm=3&take=5', { expect: 200 });
  await call('Recherche mieux notés, urgence, dispo, pagination', 'GET', '/artisans?topRated=true&urgent=true&availability=0&skip=2&take=4', { expect: 200 });
  await call('Tableau de bord du nouvel artisan (7 j)', 'GET', '/artisans/me/dashboard?days=7', { as: tok.A, expect: 200 });
  await call('Tableau de bord par un client', 'GET', '/artisans/me/dashboard', { as: tok.C, expect: 403 });
  await call('Tableau de bord artisan démo (30 j)', 'GET', '/artisans/me/dashboard?days=30', { as: tok.R, expect: 200 });

  // ===== 8. Disponibilités, créneaux, rendez-vous =====
  log('[run] agenda');
  await call('Horaires par défaut', 'GET', `/artisans/${id.A}/availability`, { expect: 200 });
  await call('Horaires : artisan inexistant', 'GET', `/artisans/${ABSENT}/availability`, { expect: 404 });
  await call('Horaires définis par un client', 'PUT', '/artisans/me/availability', { as: tok.C, json: [{ dayOfWeek: 1, startMinute: 480, endMinute: 720 }], expect: 403 });
  await call('Horaires : plage de moins d’une heure', 'PUT', '/artisans/me/availability', { as: tok.A, json: [{ dayOfWeek: 1, startMinute: 600, endMinute: 630 }], expect: 400 });
  await call('Horaires : plages qui se chevauchent', 'PUT', '/artisans/me/availability', { as: tok.A, json: [{ dayOfWeek: 1, startMinute: 480, endMinute: 720 }, { dayOfWeek: 1, startMinute: 600, endMinute: 900 }], expect: 400 });
  await call('Horaires : trop de plages', 'PUT', '/artisans/me/availability', { as: tok.A, json: Array.from({ length: 29 }, (_, i) => ({ dayOfWeek: i % 7, startMinute: 60 * Math.floor(i / 7), endMinute: 60 * Math.floor(i / 7) + 60 })), expect: 400 });
  // Une plage 02:00–03:00 (heure de Tunis) chaque jour : le créneau du jour est toujours passé
  // (préavis de 2 h) et ceux des jours suivants toujours libres → résultat indépendant de l'heure
  // et du jour de lancement (éviter seulement de lancer à cheval sur minuit).
  await call('Horaires : une plage chaque jour', 'PUT', '/artisans/me/availability', { as: tok.A, json: Array.from({ length: 7 }, (_, d) => ({ dayOfWeek: d, startMinute: 120, endMinute: 180 })), expect: 204 });
  await call('Horaires définis', 'GET', `/artisans/${id.A}/availability`, { expect: 200 });
  r = await call('Créneaux libres sur 5 jours', 'GET', `/artisans/${id.A}/slots?days=5`, { expect: 200 });
  const slot = i => r.body?.[i]?.slots?.[0]?.startAt ?? '2000-01-01T00:00:00Z';
  const [D1, D2, D3, D4] = [slot(1), slot(2), slot(3), slot(4)];
  await call('Créneaux : artisan inexistant', 'GET', `/artisans/${ABSENT}/slots`, { expect: 404 });
  await call('Rendez-vous avec soi-même', 'POST', '/appointments', { as: tok.A, json: { artisanId: id.A, startAt: D1 }, expect: 400 });
  await call('Rendez-vous : artisan inexistant', 'POST', '/appointments', { as: tok.C, json: { artisanId: ABSENT, startAt: D1 }, expect: 404 });
  r = await call('Rendez-vous J+1', 'POST', '/appointments', { as: tok.C, json: { artisanId: id.A, startAt: D1, note: 'Fuite sous l’évier', address: '12 rue de Marseille, Tunis' }, expect: 200 });
  const AP1 = idOf(r);
  await call('Rendez-vous : créneau déjà pris', 'POST', '/appointments', { as: tok.C, json: { artisanId: id.A, startAt: D1 }, expect: 409 });
  const AP2 = idOf(await call('Rendez-vous J+2', 'POST', '/appointments', { as: tok.C, json: { artisanId: id.A, startAt: D2 }, expect: 200 }));
  const AP3 = idOf(await call('Rendez-vous J+3', 'POST', '/appointments', { as: tok.C, json: { artisanId: id.A, startAt: D3, note: 'Devis sur place' }, expect: 200 }));
  await call('Rendez-vous : 4e demande en attente', 'POST', '/appointments', { as: tok.C, json: { artisanId: id.A, startAt: D4 }, expect: 400 });
  await call('Créneaux après réservations', 'GET', `/artisans/${id.A}/slots?days=5`, { expect: 200 });
  await call('Confirmation par le client (interdit)', 'POST', `/appointments/${AP3}/confirm`, { as: tok.C, expect: 400 });
  await call('Confirmation par un tiers', 'POST', `/appointments/${AP3}/confirm`, { as: tok.H, expect: 403 });
  await call('Confirmation : rendez-vous inexistant', 'POST', `/appointments/${ABSENT}/confirm`, { as: tok.A, expect: 404 });
  await call('Confirmation par l’artisan', 'POST', `/appointments/${AP3}/confirm`, { as: tok.A, expect: 204 });
  await call('Refus par l’artisan', 'POST', `/appointments/${AP2}/decline`, { as: tok.A, expect: 204 });
  await call('Refus déjà traité', 'POST', `/appointments/${AP2}/decline`, { as: tok.A, expect: 400 });
  await call('Annulation par le client', 'POST', `/appointments/${AP1}/cancel`, { as: tok.C, expect: 204 });
  await call('Annulation déjà faite', 'POST', `/appointments/${AP1}/cancel`, { as: tok.C, expect: 400 });
  await call('Mes rendez-vous à venir (client)', 'GET', '/appointments', { as: tok.C, expect: 200 });
  await call('Mes rendez-vous passés (client)', 'GET', '/appointments?scope=past', { as: tok.C, expect: 200 });
  await call('Mes rendez-vous (artisan)', 'GET', '/appointments', { as: tok.A, expect: 200 });
  await call('Rendez-vous sans jeton', 'GET', '/appointments', { expect: 401 });

  // ===== 9. Conversation et messages =====
  log('[run] messagerie, demande de travaux, devis, avis');
  await call('Conversation avec soi-même', 'POST', '/conversations', { as: tok.A, json: { artisanId: id.A }, expect: 400 });
  await call('Conversation avec un non-artisan', 'POST', '/conversations', { as: tok.C, json: { artisanId: id.S1 }, expect: 404 });
  r = await call('Conversation client → artisan', 'POST', '/conversations', { as: tok.C, json: { artisanId: id.A }, expect: 200 });
  const CV = idOf(r);
  await call('Conversation retrouvée', 'POST', '/conversations', { as: tok.C, json: { artisanId: id.A }, expect: 200 });
  await call('Message vide', 'POST', `/conversations/${CV}/messages`, { as: tok.C, json: { body: '' }, expect: 400 });
  await call('Message : fausse carte « demande »', 'POST', `/conversations/${CV}/messages`, { as: tok.C, json: { body: '', attachmentUrl: ABSENT, attachmentType: 'job' }, expect: 400 });
  await call('Message : publication introuvable', 'POST', `/conversations/${CV}/messages`, { as: tok.C, json: { body: '', attachmentUrl: 'pas-un-id', attachmentType: 'post' }, expect: 400 });
  r = await call('Message du client', 'POST', `/conversations/${CV}/messages`, { as: tok.C, json: { body: 'Bonjour, j’ai une fuite sous l’évier, pouvez-vous passer cette semaine ?' }, expect: 200 });
  await call('Message par un tiers', 'POST', `/conversations/${CV}/messages`, { as: tok.S1, json: { body: 'Intrus' }, expect: 403 });
  await call('Message : conversation inexistante', 'POST', `/conversations/${ABSENT}/messages`, { as: tok.C, json: { body: 'x' }, expect: 404 });
  await call('Historique lu par l’artisan', 'GET', `/conversations/${CV}/messages`, { as: tok.A, expect: 200 });
  const M2 = idOf(await call('Réponse de l’artisan', 'POST', `/conversations/${CV}/messages`, { as: tok.A, json: { body: 'Bonjour, oui je peux passer jeudi matin.' }, expect: 200 }));
  await call('Photo envoyée par l’artisan', 'POST', `/conversations/${CV}/messages`, { as: tok.A, json: { body: '', attachmentUrl: U1 }, expect: 200 });
  await call('Historique : 2 derniers', 'GET', `/conversations/${CV}/messages?take=2`, { as: tok.C, expect: 200 });
  await call('Historique avant un message', 'GET', `/conversations/${CV}/messages?before=${M2}&take=10`, { as: tok.C, expect: 200 });
  await call('Historique : message de référence inconnu', 'GET', `/conversations/${CV}/messages?before=${ABSENT}`, { as: tok.C, expect: 400 });
  await call('Historique par un tiers', 'GET', `/conversations/${CV}/messages`, { as: tok.S1, expect: 403 });
  await call('Historique : conversation inexistante', 'GET', `/conversations/${ABSENT}/messages`, { as: tok.C, expect: 404 });
  await call('Conversation lue', 'POST', `/conversations/${CV}/read`, { as: tok.C, expect: 204 });
  await call('Conversation lue par un tiers', 'POST', `/conversations/${CV}/read`, { as: tok.S1, expect: 403 });
  await call('Mes conversations (client)', 'GET', '/conversations', { as: tok.C, expect: 200 });
  await call('Mes conversations (artisan)', 'GET', '/conversations', { as: tok.A, expect: 200 });

  // ===== 10. Demande de travaux =====
  const job = { tradeId: 5, cityId: 1, title: 'Remplacement chauffe-eau', description: 'Chauffe-eau électrique de 80 L en panne, à remplacer rapidement.', budget: 850, isUrgent: true, preferredDate: '2027-03-15', photoUrls: [U1] };
  await call('Demande : métier inconnu', 'POST', '/job-requests', { as: tok.C, json: { ...job, tradeId: 99 }, expect: 400 });
  await call('Demande : ville inconnue', 'POST', '/job-requests', { as: tok.C, json: { ...job, cityId: 999 }, expect: 400 });
  await call('Demande : photo externe', 'POST', '/job-requests', { as: tok.C, json: { ...job, photoUrls: ['https://exemple.test/x.jpg'] }, expect: 400 });
  await call('Demande : titre trop court (validation)', 'POST', '/job-requests', { as: tok.C, json: { ...job, title: 'x' }, expect: 400 });
  const J1 = idOf(await call('Demande de travaux', 'POST', '/job-requests', { as: tok.C, json: job, expect: 200 }));
  await call('Demandes ouvertes (artisan)', 'GET', '/job-requests/open', { as: tok.A, expect: 200 });
  await call('Demandes ouvertes filtrées', 'GET', '/job-requests/open?tradeId=5&cityId=1&urgent=true', { as: tok.A, expect: 200 });
  await call('Demandes près de chez moi (artisan)', 'GET', '/job-requests/nearby', { as: tok.A, expect: 200 });
  await call('Demandes près de chez moi par un client', 'GET', '/job-requests/nearby', { as: tok.C, expect: 403 });
  await call('Demandes ouvertes par un client', 'GET', '/job-requests/open', { as: tok.C, expect: 403 });
  await call('Détail de la demande (artisan)', 'GET', `/job-requests/${J1}`, { as: tok.A, expect: 200 });
  await call('Détail de la demande (autre client)', 'GET', `/job-requests/${J1}`, { as: tok.S1, expect: 404 });
  await call('Détail : demande inexistante', 'GET', `/job-requests/${ABSENT}`, { as: tok.C, expect: 404 });
  await call('Réponse à une demande par un client', 'POST', `/job-requests/${J1}/respond`, { as: tok.C, json: { message: 'Je peux le faire' }, expect: 403 });
  await call('Réponse trop courte (validation)', 'POST', `/job-requests/${J1}/respond`, { as: tok.A, json: { message: 'x' }, expect: 400 });
  await call('Réponse de l’artisan à la demande', 'POST', `/job-requests/${J1}/respond`, { as: tok.A, json: { message: 'Bonjour, je peux remplacer votre chauffe-eau demain.' }, expect: 200 });
  await call('Réponse déjà envoyée', 'POST', `/job-requests/${J1}/respond`, { as: tok.A, json: { message: 'Relance' }, expect: 200 });
  await call('Réponse : demande inexistante', 'POST', `/job-requests/${ABSENT}/respond`, { as: tok.A, json: { message: 'Bonjour' }, expect: 404 });
  await call('Mes demandes', 'GET', '/job-requests/mine', { as: tok.C, expect: 200 });
  await call('Clôture par l’artisan (interdit)', 'POST', `/job-requests/${J1}/close`, { as: tok.A, expect: 403 });
  await call('Clôture : demande inexistante', 'POST', `/job-requests/${ABSENT}/close`, { as: tok.C, expect: 404 });
  await call('Clôture par le client', 'POST', `/job-requests/${J1}/close`, { as: tok.C, expect: 204 });
  await call('Réponse à une demande clôturée', 'POST', `/job-requests/${J1}/respond`, { as: tok.R, json: { message: 'Bonjour' }, expect: 400 });
  await call('Réouverture par l’artisan (interdit)', 'POST', `/job-requests/${J1}/reopen`, { as: tok.A, expect: 403 });
  await call('Réouverture : demande inexistante', 'POST', `/job-requests/${ABSENT}/reopen`, { as: tok.C, expect: 404 });
  await call('Réouverture par le client', 'POST', `/job-requests/${J1}/reopen`, { as: tok.C, expect: 204 });
  await call('Demande rouverte', 'GET', `/job-requests/${J1}`, { as: tok.C, expect: 200 });

  // ===== 11. Devis =====
  const quote = {
    title: 'Remplacement chauffe-eau 80 L', vatRate: 19, validDays: 30, depositPercent: 30, notes: 'Pièces garanties 2 ans.',
    lines: [{ label: 'Chauffe-eau 80 L', amount: 0, quantity: 1, unit: 'u', unitPrice: 520 }, { label: "Main d'œuvre", amount: 0, quantity: 3, unit: 'h', unitPrice: 35 }]
  };
  await call('Devis créé par un client', 'POST', `/conversations/${CV}/quotes`, { as: tok.C, json: quote, expect: 403 });
  await call('Devis créé par un autre artisan', 'POST', `/conversations/${CV}/quotes`, { as: tok.H, json: quote, expect: 403 });
  await call('Devis : conversation inexistante', 'POST', `/conversations/${ABSENT}/quotes`, { as: tok.A, json: quote, expect: 404 });
  await call('Devis : TVA invalide', 'POST', `/conversations/${CV}/quotes`, { as: tok.A, json: { ...quote, vatRate: 10 }, expect: 400 });
  await call('Devis : ligne sans libellé', 'POST', `/conversations/${CV}/quotes`, { as: tok.A, json: { ...quote, lines: [{ label: ' ', amount: 10 }] }, expect: 400 });
  await call('Devis : total nul', 'POST', `/conversations/${CV}/quotes`, { as: tok.A, json: { ...quote, lines: [{ label: 'Gratuit', amount: 0 }] }, expect: 400 });
  const Q1 = idOf(await call('Devis principal (lié à la demande)', 'POST', `/conversations/${CV}/quotes`, { as: tok.A, json: quote, expect: 200 }));
  const Q2 = idOf(await call('Second devis sans validité', 'POST', `/conversations/${CV}/quotes`, { as: tok.A, json: { title: 'Détartrage', vatRate: 7, validDays: 0, lines: [{ label: 'Détartrage complet', amount: 120 }] }, expect: 200 }));
  await call('Devis de la conversation', 'GET', `/conversations/${CV}/quotes`, { as: tok.C, expect: 200 });
  await call('Devis de la conversation (tiers)', 'GET', `/conversations/${CV}/quotes`, { as: tok.S1, expect: 403 });
  await call('Devis : conversation inexistante (liste)', 'GET', `/conversations/${ABSENT}/quotes`, { as: tok.C, expect: 404 });
  await call('Document du devis (client)', 'GET', `/quotes/${Q1}`, { as: tok.C, expect: 200 });
  await call('Document du devis (tiers)', 'GET', `/quotes/${Q1}`, { as: tok.H, expect: 403 });
  await call('Document : devis inexistant', 'GET', `/quotes/${ABSENT}`, { as: tok.C, expect: 404 });
  // Modification, versions et annulation (devis à part : les suivants gardent leur version 1).
  const Q3 = idOf(await call('Devis à modifier', 'POST', `/conversations/${CV}/quotes`, { as: tok.A, json: { ...quote, title: 'Robinetterie' }, expect: 200 }));
  const changed = { title: 'Robinetterie de la cuisine', vatRate: 7, validDays: 15, depositPercent: 20, notes: 'Prix revu', lines: [{ label: 'Mitigeur', quantity: 2, unit: 'u', unitPrice: 95.5 }, { label: 'Pose', quantity: 1, unitPrice: 60 }] };
  await call('Devis modifié par le client', 'PUT', `/quotes/${Q3}/content`, { as: tok.C, json: changed, expect: 403 });
  await call('Devis modifié par un autre artisan', 'PUT', `/quotes/${Q3}/content`, { as: tok.H, json: changed, expect: 403 });
  await call('Modification : devis inexistant', 'PUT', `/quotes/${ABSENT}/content`, { as: tok.A, json: changed, expect: 404 });
  await call('Modification : TVA invalide', 'PUT', `/quotes/${Q3}/content`, { as: tok.A, json: { ...changed, vatRate: 10 }, expect: 400 });
  await call('Modification : ligne sans libellé', 'PUT', `/quotes/${Q3}/content`, { as: tok.A, json: { ...changed, lines: [{ label: ' ', amount: 10 }] }, expect: 400 });
  await call('Versions avant modification', 'GET', `/quotes/${Q3}/revisions`, { as: tok.C, expect: 200 });
  await call('Devis modifié', 'PUT', `/quotes/${Q3}/content`, { as: tok.A, json: changed, expect: 200 });
  await call('Versions précédentes (client)', 'GET', `/quotes/${Q3}/revisions`, { as: tok.C, expect: 200 });
  await call('Versions précédentes (tiers)', 'GET', `/quotes/${Q3}/revisions`, { as: tok.H, expect: 403 });
  await call('Versions : devis inexistant', 'GET', `/quotes/${ABSENT}/revisions`, { as: tok.C, expect: 404 });
  await call('Acceptation de l’ancienne version', 'PUT', `/quotes/${Q3}`, { as: tok.C, json: { accept: true, version: 1 }, expect: 409 });
  await call('Refus sans indiquer la version', 'PUT', `/quotes/${Q3}`, { as: tok.C, json: { accept: false }, expect: 409 });
  await call('Document du devis modifié', 'GET', `/quotes/${Q3}`, { as: tok.C, expect: 200 });
  await call('Annulation par le client', 'POST', `/quotes/${Q3}/cancel`, { as: tok.C, expect: 403 });
  await call('Annulation par un autre artisan', 'POST', `/quotes/${Q3}/cancel`, { as: tok.H, expect: 403 });
  await call('Annulation : devis inexistant', 'POST', `/quotes/${ABSENT}/cancel`, { as: tok.A, expect: 404 });
  await call('Devis annulé', 'POST', `/quotes/${Q3}/cancel`, { as: tok.A, expect: 204 });
  await call('Devis annulé (déjà)', 'POST', `/quotes/${Q3}/cancel`, { as: tok.A, expect: 400 });
  await call('Acceptation d’un devis annulé', 'PUT', `/quotes/${Q3}`, { as: tok.C, json: { accept: true, version: 2 }, expect: 400 });
  await call('Modification d’un devis annulé', 'PUT', `/quotes/${Q3}/content`, { as: tok.A, json: changed, expect: 400 });
  await call('Devis de la conversation après annulation', 'GET', `/conversations/${CV}/quotes`, { as: tok.A, expect: 200 });
  const Q4 = idOf(await call('Autre devis à modifier', 'POST', `/conversations/${CV}/quotes`, { as: tok.A, json: { ...quote, title: 'Chauffe-bain' }, expect: 200 }));
  await call('Autre devis modifié', 'PUT', `/quotes/${Q4}/content`, { as: tok.A, json: { ...changed, title: 'Chauffe-bain' }, expect: 200 });
  await call('Refus de la nouvelle version', 'PUT', `/quotes/${Q4}`, { as: tok.C, json: { accept: false, version: 2 }, expect: 204 });
  await call('Avis avant devis accepté', 'POST', `/artisans/${id.A}/reviews`, { as: tok.C, json: { rating: 5, comment: 'Trop tôt' }, expect: 403 });
  await call('Réponse au devis par l’artisan (interdit)', 'PUT', `/quotes/${Q1}`, { as: tok.A, json: { accept: true }, expect: 403 });
  await call('Réponse : devis inexistant', 'PUT', `/quotes/${ABSENT}`, { as: tok.C, json: { accept: true }, expect: 404 });
  await call('Refus du second devis', 'PUT', `/quotes/${Q2}`, { as: tok.C, json: { accept: false }, expect: 204 });
  await call('Devis déjà traité', 'PUT', `/quotes/${Q2}`, { as: tok.C, json: { accept: true }, expect: 400 });
  await call('Avancement d’un devis en attente', 'PUT', `/quotes/${Q1}/progress`, { as: tok.A, json: { status: 3 }, expect: 400 });
  await call('Acceptation du devis principal', 'PUT', `/quotes/${Q1}`, { as: tok.C, json: { accept: true }, expect: 204 });
  await call('Avancement par un client', 'PUT', `/quotes/${Q1}/progress`, { as: tok.C, json: { status: 3 }, expect: 403 });
  await call('Avancement par un autre artisan', 'PUT', `/quotes/${Q1}/progress`, { as: tok.H, json: { status: 3 }, expect: 403 });
  await call('Avancement : devis inexistant', 'PUT', `/quotes/${ABSENT}/progress`, { as: tok.A, json: { status: 3 }, expect: 404 });
  await call('Travaux démarrés', 'PUT', `/quotes/${Q1}/progress`, { as: tok.A, json: { status: 3 }, expect: 204 });
  await call('Travaux démarrés (déjà)', 'PUT', `/quotes/${Q1}/progress`, { as: tok.A, json: { status: 3 }, expect: 400 });
  await call('Travaux terminés', 'PUT', `/quotes/${Q1}/progress`, { as: tok.A, json: { status: 4 }, expect: 204 });
  await call('Document du devis terminé (artisan)', 'GET', `/quotes/${Q1}`, { as: tok.A, expect: 200 });
  await call('Demande attribuée puis clôturée', 'GET', `/job-requests/${J1}`, { as: tok.C, expect: 200 });
  await call('Réouverture d’une demande attribuée (sans effet)', 'POST', `/job-requests/${J1}/reopen`, { as: tok.C, expect: 204 });
  await call('Mes demandes après devis', 'GET', '/job-requests/mine', { as: tok.C, expect: 200 });

  // ===== 12. Avis =====
  await call('Avis sur soi-même', 'POST', `/artisans/${id.A}/reviews`, { as: tok.A, json: { rating: 5 }, expect: 400 });
  await call('Avis : artisan inexistant', 'POST', `/artisans/${ABSENT}/reviews`, { as: tok.C, json: { rating: 5 }, expect: 404 });
  await call('Avis : note hors limites (validation)', 'POST', `/artisans/${id.A}/reviews`, { as: tok.C, json: { rating: 6 }, expect: 400 });
  const RV = idOf(await call('Avis vérifié du client', 'POST', `/artisans/${id.A}/reviews`, { as: tok.C, json: { rating: 5, comment: 'Travail propre et rapide, je recommande.' }, expect: 200 }));
  await call('Avis en double', 'POST', `/artisans/${id.A}/reviews`, { as: tok.C, json: { rating: 4 }, expect: 409 });
  await call('Avis sans jeton', 'POST', `/artisans/${id.A}/reviews`, { json: { rating: 4 }, expect: 401 });
  await call('Profil avec avis', 'GET', `/artisans/${id.A}`, { as: tok.C, expect: 200 });
  await call('Signalement de l’avis', 'POST', `/reviews/${RV}/report`, { as: tok.A, expect: 204 });
  await call('Signalement : avis inexistant', 'POST', `/reviews/${ABSENT}/report`, { as: tok.A, expect: 404 });
  await call('Avis signalés (admin)', 'GET', '/admin/reviews/reported', { as: tok.AD, expect: 200 });
  await call('Avis signalés (client)', 'GET', '/admin/reviews/reported', { as: tok.C, expect: 403 });
  await call('Masquage de l’avis', 'POST', `/admin/reviews/${RV}/hide`, { as: tok.AD, expect: 204 });
  await call('Masquage : avis inexistant', 'POST', `/admin/reviews/${ABSENT}/hide`, { as: tok.AD, expect: 404 });
  await call('Profil après masquage de l’avis', 'GET', `/artisans/${id.A}`, { expect: 200 });
  await call('Avis signalés après masquage', 'GET', '/admin/reviews/reported', { as: tok.AD, expect: 200 });

  // ===== 13. Publications =====
  log('[run] publications, stories, abonnements, blocages');
  await call('Publication par un client', 'POST', '/posts', { as: tok.C, json: { description: 'x', tradeId: 5, cityId: 1 }, expect: 403 });
  await call('Publication sans texte (validation)', 'POST', '/posts', { as: tok.A, json: { tradeId: 5, cityId: 1 }, expect: 400 });
  const P1 = idOf(await call('Publication avec photos et mention', 'POST', '/posts', { as: tok.A, json: { description: `Salle de bain refaite à Tunis 🚿 merci @[Rania Mejri](${id.R}) pour le carrelage !`, tradeId: 5, cityId: 1, photoUrls: [U1, U2] }, expect: 200 }));
  const P2 = idOf(await call('Publication sur fond coloré', 'POST', '/posts', { as: tok.A, json: { description: 'Disponible cette semaine pour vos urgences.', tradeId: 5, cityId: 1, background: 'linear-gradient(135deg,#1877f2,#42b72a)' }, expect: 200 }));
  const P3 = idOf(await call('Publication à modérer', 'POST', '/posts', { as: tok.A, json: { description: 'Promo exceptionnelle !!!', tradeId: 5, cityId: 1 }, expect: 200 }));
  await call('Publication (lien permanent, anonyme)', 'GET', `/posts/${P1}`, { expect: 200 });
  await call('Publication inexistante', 'GET', `/posts/${ABSENT}`, { expect: 404 });
  await call('Fil d’actualité (client)', 'GET', '/posts?page=1&size=5', { as: tok.C, expect: 200 });
  await call('Fil filtré (anonyme)', 'GET', '/posts?tradeId=5&cityId=1&size=3', { expect: 200 });
  await call('Ajout de photo à la publication', 'POST', `/posts/${P1}/photos`, { as: tok.A, form: [file('files', 'detail.png', 'image/png', PNG_GREEN)], expect: 200 });
  await call('Ajout de photo par un autre artisan', 'POST', `/posts/${P1}/photos`, { as: tok.R, form: [file('files', 'x.png', 'image/png', PNG_GREEN)], expect: 403 });
  await call('Ajout de photo : publication inexistante', 'POST', `/posts/${ABSENT}/photos`, { as: tok.A, form: [file('files', 'x.png', 'image/png', PNG_GREEN)], expect: 404 });
  await call('Ajout de photo sans fichier', 'POST', `/posts/${P1}/photos`, { as: tok.A, form: [{ name: 'x', value: 'y' }], expect: 400 });
  await call('Réaction « J’adore » (client)', 'POST', `/posts/${P1}/react`, { as: tok.C, json: { reaction: 1 }, expect: 200 });
  await call('Réaction inconnue (validation)', 'POST', `/posts/${P1}/react`, { as: tok.C, json: { reaction: 9 }, expect: 400 });
  await call('Réaction « Bravo » (artisan démo)', 'POST', `/posts/${P1}/react`, { as: tok.R, json: { reaction: 2 }, expect: 200 });
  await call('Même réaction : retirée', 'POST', `/posts/${P1}/react`, { as: tok.C, json: { reaction: 1 }, expect: 200 });
  await call('J’aime (client)', 'POST', `/posts/${P1}/like`, { as: tok.C, expect: 200 });
  await call('J’aime (artisan 5)', 'POST', `/posts/${P1}/like`, { as: tok.H, expect: 200 });
  await call('Retrait de réaction', 'DELETE', `/posts/${P1}/react`, { as: tok.H, expect: 200 });
  await call('Réaction : publication inexistante', 'POST', `/posts/${ABSENT}/react`, { as: tok.C, json: { reaction: 0 }, expect: 404 });
  await call('Commentaire vide', 'POST', `/posts/${P1}/comments`, { as: tok.C, json: { body: '   ' }, expect: 400 });
  await call('Commentaire trop long', 'POST', `/posts/${P1}/comments`, { as: tok.C, json: { body: 'a'.repeat(2001) }, expect: 400 });
  const CM1 = idOf(await call('Commentaire du client', 'POST', `/posts/${P1}/comments`, { as: tok.C, json: { body: 'Très beau travail, bravo !' }, expect: 200 }));
  const CM2 = idOf(await call('Commentaire avec mention de l’auteur', 'POST', `/posts/${P1}/comments`, { as: tok.R, json: { body: `Superbe chantier @[Artisan Contrat](${id.A})` }, expect: 200 }));
  await call('Commentaire : publication inexistante', 'POST', `/posts/${ABSENT}/comments`, { as: tok.C, json: { body: 'Bonjour' }, expect: 404 });
  await call('Commentaires de la publication', 'GET', `/posts/${P1}/comments`, { expect: 200 });
  await call('Suppression du commentaire par un tiers', 'DELETE', `/posts/${P1}/comments/${CM1}`, { as: tok.H, expect: 403 });
  await call('Suppression : commentaire inexistant', 'DELETE', `/posts/${P1}/comments/${ABSENT}`, { as: tok.C, expect: 404 });
  await call('Partage par un client (interdit)', 'POST', `/posts/${P1}/share`, { as: tok.C, json: { description: 'x' }, expect: 403 });
  const SH1 = idOf(await call('Partage avec texte', 'POST', `/posts/${P1}/share`, { as: tok.R, json: { description: 'À voir absolument !' }, expect: 200 }));
  await call('Partage d’un partage (= l’original)', 'POST', `/posts/${SH1}/share`, { as: tok.H, json: { description: null }, expect: 200 });
  await call('Partage : publication inexistante', 'POST', `/posts/${ABSENT}/share`, { as: tok.R, json: {}, expect: 404 });
  await call('Partage : texte trop long', 'POST', `/posts/${P1}/share`, { as: tok.R, json: { description: 'b'.repeat(5001) }, expect: 400 });
  await call('Enregistrement de la publication 1', 'POST', `/posts/${P1}/save`, { as: tok.C, expect: 204 });
  await call('Enregistrement de la publication 2', 'POST', `/posts/${P2}/save`, { as: tok.C, expect: 204 });
  await call('Enregistrement : publication inexistante', 'POST', `/posts/${ABSENT}/save`, { as: tok.C, expect: 404 });
  await call('Publications enregistrées', 'GET', '/posts/saved', { as: tok.C, expect: 200 });
  await call('Retrait d’un enregistrement', 'DELETE', `/posts/${P2}/save`, { as: tok.C, expect: 204 });
  await call('Publications enregistrées (page 1)', 'GET', '/posts/saved?page=1&size=10', { as: tok.C, expect: 200 });
  await call('Enregistrées sans jeton', 'GET', '/posts/saved', { expect: 401 });
  await call('Masquage d’une publication', 'POST', `/posts/${P2}/hide`, { as: tok.C, expect: 204 });
  await call('Masquage : publication inexistante', 'POST', `/posts/${ABSENT}/hide`, { as: tok.C, expect: 404 });
  await call('Fil sans la publication masquée', 'GET', '/posts?size=4', { as: tok.C, expect: 200 });
  await call('Annulation du masquage', 'DELETE', `/posts/${P2}/hide`, { as: tok.C, expect: 204 });
  await call('Suppression par un autre artisan', 'DELETE', `/posts/${P2}`, { as: tok.R, expect: 403 });
  await call('Suppression par un client', 'DELETE', `/posts/${P2}`, { as: tok.C, expect: 403 });
  await call('Suppression par l’auteur', 'DELETE', `/posts/${P2}`, { as: tok.A, expect: 204 });
  await call('Suppression déjà faite', 'DELETE', `/posts/${P2}`, { as: tok.A, expect: 404 });
  await call('Publication supprimée', 'GET', `/posts/${P2}`, { expect: 404 });
  await call('Suppression de son commentaire', 'DELETE', `/posts/${P1}/comments/${CM1}`, { as: tok.C, expect: 204 });
  await call('Publication après réactions, partages, commentaires', 'GET', `/posts/${P1}`, { as: tok.C, expect: 200 });

  // ===== 14. Stories =====
  await call('Story sans média', 'POST', '/stories', { as: tok.A, json: { mediaUrl: '' }, expect: 400 });
  await call('Story (média déjà téléversé)', 'POST', '/stories', { as: tok.A, json: { mediaUrl: U1, caption: 'Chantier du jour' }, expect: 200 });
  await call('Story avec envoi de fichier', 'POST', '/stories/upload', { as: tok.C, form: [file('file', 'story.png', 'image/png', PNG_GREEN), { name: 'caption', value: 'Ma nouvelle cuisine' }], expect: 200 });
  await call('Story avec envoi sans fichier', 'POST', '/stories/upload', { as: tok.C, form: [{ name: 'caption', value: 'Rien' }], expect: 400 });
  await call('Story sans jeton', 'POST', '/stories', { json: { mediaUrl: U1 }, expect: 401 });
  await call('Stories (anonyme)', 'GET', '/stories', { expect: 200 });
  await call('Stories (client)', 'GET', '/stories', { as: tok.C, expect: 200 });

  // ===== 14 bis. Pages publiques (aperçu des liens, moteurs de recherche) =====
  await call('Page publique d’un artisan', 'GET', `/site/artisans/${id.A}`, { expect: 200 });
  await call('Page publique : client, pas artisan', 'GET', `/site/artisans/${id.S1}`, { expect: 404 });
  await call('Page publique : adresse invalide', 'GET', '/site/artisans/pas-un-id', { expect: 404 });
  await call('Page publique d’une publication', 'GET', `/site/publications/${P1}`, { expect: 200 });
  await call('Page publique : publication absente', 'GET', `/site/publications/${ABSENT}`, { expect: 404 });
  await call('Page d’un métier', 'GET', '/site/metiers/plombier', { expect: 200 });
  await call('Page d’un métier dans un gouvernorat', 'GET', '/site/metiers/plombier/tunis', { expect: 200 });
  await call('Page d’un métier inconnu', 'GET', '/site/metiers/astronaute', { expect: 404 });
  await call('Page d’un gouvernorat inconnu', 'GET', '/site/metiers/plombier/paris', { expect: 404 });
  await call('Fichier robots.txt', 'GET', '/site/robots.txt', { expect: 200 });

  // ===== 15. Abonnements =====
  await call('S’abonner à soi-même', 'POST', `/artisans/${id.A}/follow`, { as: tok.A, expect: 400 });
  await call('S’abonner à un non-artisan', 'POST', `/artisans/${id.S1}/follow`, { as: tok.C, expect: 404 });
  await call('Abonnement au nouvel artisan', 'POST', `/artisans/${id.A}/follow`, { as: tok.C, expect: 204 });
  await call('Abonnement (idempotent)', 'POST', `/artisans/${id.A}/follow`, { as: tok.C, expect: 204 });
  await call('Abonnement à l’artisan démo', 'POST', `/artisans/${id.R}/follow`, { as: tok.C, expect: 204 });
  await call('Mes abonnements', 'GET', '/artisans/following', { as: tok.C, expect: 200 });
  await call('Suggestions d’artisans', 'GET', '/artisans/suggestions', { as: tok.C, expect: 200 });
  await call('Désabonnement', 'DELETE', `/artisans/${id.R}/follow`, { as: tok.C, expect: 204 });
  await call('Désabonnement (idempotent)', 'DELETE', `/artisans/${id.R}/follow`, { as: tok.C, expect: 204 });
  await call('Mes abonnements après désabonnement', 'GET', '/artisans/following', { as: tok.C, expect: 200 });
  await call('Abonnements sans jeton', 'GET', '/artisans/following', { expect: 401 });

  // ===== 16. Présence, recherche de personnes, blocages =====
  await call('Présence', 'GET', `/users/presence?ids=${id.A},${id.C},${id.R},${ABSENT},pas-un-id`, { as: tok.C, expect: 200 });
  await call('Présence sans identifiant', 'GET', '/users/presence', { as: tok.C, expect: 200 });
  await call('Recherche de personnes « Contrat »', 'GET', '/users/search?q=Contrat', { as: tok.C, expect: 200 });
  await call('Recherche de personnes « Contrat » (sans lien)', 'GET', '/users/search?q=Contrat', { as: tok.H, expect: 200 });
  await call('Recherche de personnes vide', 'GET', '/users/search?q=', { as: tok.C, expect: 200 });
  await call('Se bloquer soi-même', 'POST', `/users/${id.C}/block`, { as: tok.C, expect: 400 });
  await call('Bloquer un inconnu', 'POST', `/users/${ABSENT}/block`, { as: tok.C, expect: 404 });
  await call('Blocage de l’artisan 5', 'POST', `/users/${id.H}/block`, { as: tok.C, expect: 204 });
  await call('Personnes bloquées', 'GET', '/users/blocked', { as: tok.C, expect: 200 });
  await call('Profil d’un artisan bloqué', 'GET', `/artisans/${id.H}`, { as: tok.C, expect: 200 });
  await call('Blocage du nouvel artisan', 'POST', `/users/${id.A}/block`, { as: tok.C, expect: 204 });
  await call('Conversation avec un artisan bloqué', 'POST', '/conversations', { as: tok.C, json: { artisanId: id.A }, expect: 403 });
  await call('Message vers un client qui m’a bloqué', 'POST', `/conversations/${CV}/messages`, { as: tok.A, json: { body: 'Bonjour ?' }, expect: 403 });
  await call('Devis vers un client qui m’a bloqué', 'POST', `/conversations/${CV}/quotes`, { as: tok.A, json: quote, expect: 403 });
  await call('Devis modifié vers un client qui m’a bloqué', 'PUT', `/quotes/${Q3}/content`, { as: tok.A, json: changed, expect: 403 });
  await call('Rendez-vous avec un artisan bloqué', 'POST', '/appointments', { as: tok.C, json: { artisanId: id.A, startAt: D4 }, expect: 403 });
  await call('Conversations avec blocage', 'GET', '/conversations', { as: tok.C, expect: 200 });
  await call('Présence d’une personne bloquée', 'GET', `/users/presence?ids=${id.A}`, { as: tok.C, expect: 200 });
  await call('Déblocage du nouvel artisan', 'DELETE', `/users/${id.A}/block`, { as: tok.C, expect: 204 });
  await call('Déblocage de l’artisan 5', 'DELETE', `/users/${id.H}/block`, { as: tok.C, expect: 204 });
  await call('Personnes bloquées après déblocage', 'GET', '/users/blocked', { as: tok.C, expect: 200 });

  // ===== Marketplace =====
  log('[run] Marketplace');
  const ad = { title: 'Porte en bois massif', price: 300, category: 7, condition: 1, cityId: 1, description: 'Porte et son cadre, à venir chercher.', photos: [U1, U2] };
  await call('Annonce : visiteur', 'POST', '/marketplace', { json: ad, expect: 401 });
  await call('Annonce : sans photo', 'POST', '/marketplace', { as: tok.A, json: { ...ad, photos: [] }, expect: 400 });
  await call('Annonce : photo hors /uploads', 'POST', '/marketplace', { as: tok.A, json: { ...ad, photos: ['https://exemple.test/x.png'] }, expect: 400 });
  await call('Annonce : prix négatif', 'POST', '/marketplace', { as: tok.A, json: { ...ad, price: -1 }, expect: 400 });
  await call('Annonce : ville inconnue', 'POST', '/marketplace', { as: tok.A, json: { ...ad, cityId: 999999 }, expect: 400 });
  r = await call('Annonce : publication', 'POST', '/marketplace', { as: tok.A, json: ad, expect: 200 });
  const AD = r.body?.id ?? ABSENT;
  r = await call('Annonce : vendue par un client', 'POST', '/marketplace', { as: tok.C, json: { ...ad, title: 'Sac de ciment', price: 0, category: 1 }, expect: 200 });
  const AD2 = r.body?.id ?? ABSENT;
  await call('Marketplace : liste publique', 'GET', '/marketplace?q=porte%20massif&category=7&maxPrice=300&sort=1&sellerId=' + id.A, { expect: 200 });
  await call('Marketplace : catégorie inconnue', 'GET', '/marketplace?category=99', { expect: 200 });
  await call('Annonce : fiche publique', 'GET', `/marketplace/${AD}`, { expect: 200 });
  await call('Annonce : page du site', 'GET', `/site/marketplace/${AD}`, { expect: 200 });
  await call('Annonce : fiche inexistante', 'GET', `/marketplace/${ABSENT}`, { expect: 404 });
  await call('Annonce : modification par un autre', 'PUT', `/marketplace/${AD}`, { as: tok.C, json: { ...ad, price: 1 }, expect: 403 });
  await call('Annonce : prix baissé', 'PUT', `/marketplace/${AD}`, { as: tok.A, json: { ...ad, price: 250 }, expect: 204 });
  await call('Annonce : enregistrer', 'POST', `/marketplace/${AD}/save`, { as: tok.C, expect: 204 });
  await call('Annonces enregistrées', 'GET', '/marketplace/saved', { as: tok.C, expect: 200 });
  await call('Annonce : ne plus enregistrer', 'DELETE', `/marketplace/${AD}/save`, { as: tok.C, expect: 204 });
  await call('Annonce : écrire à soi-même', 'POST', `/marketplace/${AD}/contact`, { as: tok.A, json: { message: 'Bonjour' }, expect: 400 });
  await call('Annonce : écrire au vendeur', 'POST', `/marketplace/${AD}/contact`, { as: tok.C, json: { message: 'Bonjour, est-ce toujours disponible ?' }, expect: 200 });
  await call('Annonce : écrire une deuxième fois', 'POST', `/marketplace/${AD}/contact`, { as: tok.C, json: { message: 'Bonjour' }, expect: 200 });
  await call('Annonce : signaler', 'POST', '/reports', { as: tok.C, json: { targetType: 3, targetId: AD, reason: 'Annonce trompeuse' }, expect: 204 });
  await call('Annonce : statut par un autre', 'PUT', `/marketplace/${AD}/status`, { as: tok.C, json: { status: 2 }, expect: 403 });
  await call('Annonce : vendue', 'PUT', `/marketplace/${AD}/status`, { as: tok.A, json: { status: 2 }, expect: 204 });
  await call('Annonce vendue : écrire', 'POST', `/marketplace/${AD}/contact`, { as: tok.S1, json: { message: 'Bonjour' }, expect: 400 });
  await call('Marketplace : mes annonces', 'GET', '/marketplace/mine', { as: tok.A, expect: 200 });
  await call('Annonce : suppression par un autre', 'DELETE', `/marketplace/${AD2}`, { as: tok.A, expect: 403 });
  await call('Annonce : suppression', 'DELETE', `/marketplace/${AD2}`, { as: tok.C, expect: 204 });
  await call('Annonce : déjà supprimée', 'DELETE', `/marketplace/${AD2}`, { as: tok.C, expect: 404 });

  // Annonces vues par l'administration : retrait (motif envoyé au vendeur), puis remise en ligne
  await call('Annonces (admin)', 'GET', '/admin/listings?q=porte%20massif', { as: tok.AD, expect: 200 });
  await call('Annonces (admin) par un artisan', 'GET', '/admin/listings', { as: tok.A, expect: 403 });
  await call('Retrait par un client', 'POST', `/admin/listings/${AD}/withdraw`, { as: tok.C, json: { reason: 'Test' }, expect: 403 });
  await call('Retrait sans motif', 'POST', `/admin/listings/${AD}/withdraw`, { as: tok.AD, json: { reason: ' ' }, expect: 400 });
  await call('Retrait : annonce inexistante', 'POST', `/admin/listings/${ABSENT}/withdraw`, { as: tok.AD, json: { reason: 'Test' }, expect: 404 });
  await call('Remise en ligne : pas retirée', 'POST', `/admin/listings/${AD}/restore`, { as: tok.AD, expect: 400 });
  await call('Retrait de l’annonce', 'POST', `/admin/listings/${AD}/withdraw`, { as: tok.AD, json: { reason: 'Annonce trompeuse' }, expect: 204 });
  await call('Annonce retirée : visiteur', 'GET', `/marketplace/${AD}`, { expect: 404 });
  await call('Annonce retirée : page du site', 'GET', `/site/marketplace/${AD}`, { expect: 404 });
  await call('Annonce retirée : vendeur', 'GET', `/marketplace/${AD}`, { as: tok.A, expect: 200 });
  await call('Annonce retirée : administrateur', 'GET', `/marketplace/${AD}`, { as: tok.AD, expect: 200 });
  await call('Annonce retirée : statut', 'PUT', `/marketplace/${AD}/status`, { as: tok.A, json: { status: 0 }, expect: 400 });
  await call('Annonces retirées (admin)', 'GET', '/admin/listings?state=Withdrawn', { as: tok.AD, expect: 200 });
  await call('Remise en ligne', 'POST', `/admin/listings/${AD}/restore`, { as: tok.AD, expect: 204 });
  await call('Annonce remise : visiteur', 'GET', `/marketplace/${AD}`, { expect: 200 });

  // ===== 17. Signalements et modération =====
  log('[run] signalements, modération, vérification');
  await call('Signalement : type inconnu', 'POST', '/reports', { as: tok.C, json: { targetType: 7, targetId: P1, reason: 'Spam' }, expect: 400 });
  await call('Signalement : motif vide (validation)', 'POST', '/reports', { as: tok.C, json: { targetType: 0, targetId: P1, reason: '' }, expect: 400 });
  await call('Signalement : publication inexistante', 'POST', '/reports', { as: tok.C, json: { targetType: 0, targetId: ABSENT, reason: 'Spam' }, expect: 404 });
  await call('Signalement de soi-même', 'POST', '/reports', { as: tok.C, json: { targetType: 1, targetId: id.C, reason: 'Test' }, expect: 404 });
  await call('Signalement d’une publication', 'POST', '/reports', { as: tok.C, json: { targetType: 0, targetId: P1, reason: 'Contenu trompeur', details: 'Photos d’un autre chantier.' }, expect: 204 });
  await call('Signalement en double (ignoré)', 'POST', '/reports', { as: tok.C, json: { targetType: 0, targetId: P1, reason: 'Contenu trompeur' }, expect: 204 });
  await call('Second signalement de la publication', 'POST', '/reports', { as: tok.H, json: { targetType: 0, targetId: P1, reason: 'Spam' }, expect: 204 });
  await call('Signalement d’une publication à supprimer', 'POST', '/reports', { as: tok.C, json: { targetType: 0, targetId: P3, reason: 'Publicité' }, expect: 204 });
  await call('Signalement d’un commentaire', 'POST', '/reports', { as: tok.A, json: { targetType: 2, targetId: CM2, reason: 'Propos déplacés' }, expect: 204 });
  await call('Signalement d’un compte', 'POST', '/reports', { as: tok.C, json: { targetType: 1, targetId: id.S2, reason: 'Faux profil' }, expect: 204 });
  await call('Signalement de l’administrateur', 'POST', '/reports', { as: tok.C, json: { targetType: 1, targetId: id.AD, reason: 'Test' }, expect: 204 });
  r = await call('Signalements ouverts (admin)', 'GET', '/admin/reports', { as: tok.AD, expect: 200 });
  const reports = Array.isArray(r.body) ? r.body : [];
  const reportOn = (target, type) => reports.find(x => x.targetId === target && x.targetType === type)?.id ?? ABSENT;
  await call('Comptes signalés', 'GET', '/admin/users?status=Reported&sort=MostReported', { as: tok.AD, expect: 200 });
  await call('Signalements par un artisan', 'GET', '/admin/reports', { as: tok.A, expect: 403 });
  await call('Traitement : signalement inexistant', 'POST', `/admin/reports/${ABSENT}/resolve`, { as: tok.AD, json: { action: 'dismiss' }, expect: 404 });
  await call('Traitement : action inconnue', 'POST', `/admin/reports/${reportOn(P1, 0)}/resolve`, { as: tok.AD, json: { action: 'bannir' }, expect: 400 });
  await call('Traitement : rejet (publication)', 'POST', `/admin/reports/${reportOn(P1, 0)}/resolve`, { as: tok.AD, json: { action: 'dismiss' }, expect: 204 });
  await call('Traitement : suppression de la publication', 'POST', `/admin/reports/${reportOn(P3, 0)}/resolve`, { as: tok.AD, json: { action: 'delete' }, expect: 204 });
  await call('Publication supprimée par la modération', 'GET', `/posts/${P3}`, { expect: 404 });
  await call('Traitement : suppression du commentaire', 'POST', `/admin/reports/${reportOn(CM2, 2)}/resolve`, { as: tok.AD, json: { action: 'delete' }, expect: 204 });
  await call('Commentaires après modération', 'GET', `/posts/${P1}/comments`, { expect: 200 });
  await call('Traitement : suspension du compte signalé', 'POST', `/admin/reports/${reportOn(id.S2, 1)}/resolve`, { as: tok.AD, json: { action: 'suspend' }, expect: 204 });
  await call('Traitement : suspension d’un admin refusée', 'POST', `/admin/reports/${reportOn(id.AD, 1)}/resolve`, { as: tok.AD, json: { action: 'suspend' }, expect: 400 });
  await call('Traitement : rejet (admin)', 'POST', `/admin/reports/${reportOn(id.AD, 1)}/resolve`, { as: tok.AD, json: { action: 'dismiss' }, expect: 204 });
  await call('Signalements ouverts après traitement', 'GET', '/admin/reports', { as: tok.AD, expect: 200 });
  await call('Connexion d’un compte suspendu (signalement)', 'POST', '/auth/login', { json: { email: `suspendu2@${DOMAIN}`, password: NEW_PASSWORD }, expect: 403 });
  await call('Suspension directe d’un compte', 'POST', `/admin/users/${id.S1}/suspend`, { as: tok.AD, json: { reason: 'Test' }, expect: 204 });
  await call('Suspension : compte inexistant', 'POST', `/admin/users/${ABSENT}/suspend`, { as: tok.AD, json: { reason: 'Test' }, expect: 404 });
  await call('Suspension par un client', 'POST', `/admin/users/${id.S2}/suspend`, { as: tok.C, json: { reason: 'Test' }, expect: 403 });
  await call('Connexion d’un compte suspendu', 'POST', '/auth/login', { json: { email: `suspendu1@${DOMAIN}`, password: NEW_PASSWORD }, expect: 403 });
  await call('Ancien jeton d’un compte suspendu', 'GET', '/notifications', { as: tok.S1, expect: 401 });
  await call('Suspension sans motif', 'POST', `/admin/users/${id.S2}/suspend`, { as: tok.AD, json: { reason: ' ' }, expect: 400 });
  await call('Un admin ne se suspend pas lui-même', 'POST', `/admin/users/${id.AD}/suspend`, { as: tok.AD, json: { reason: 'Test' }, expect: 400 });
  await call('Comptes suspendus', 'GET', '/admin/users?q=Suspendu&suspended=true', { as: tok.AD, expect: 200 });
  await call('Comptes : filtres d’artisan', 'GET', '/admin/users?role=Artisan&governorate=Tunis&tradeId=1&badge=NotVerified&rating=High&sort=BestRated&take=3', { as: tok.AD, expect: 200 });
  await call('Comptes : filtres d’activité', 'GET', '/admin/users?content=Posts&visit=Never&joined=365&status=Active&sort=MostActive&take=3', { as: tok.AD, expect: 200 });
  await call('Comptes : filtre inconnu', 'GET', '/admin/users?status=Banni', { as: tok.AD, expect: 400 });
  await call('Comptes par un client', 'GET', '/admin/users', { as: tok.C, expect: 403 });
  await call('Réactivation par un client', 'POST', `/admin/users/${id.S1}/reactivate`, { as: tok.C, expect: 403 });
  await call('Réactivation', 'POST', `/admin/users/${id.S1}/reactivate`, { as: tok.AD, expect: 204 });
  await call('Réactivation : compte inexistant', 'POST', `/admin/users/${ABSENT}/reactivate`, { as: tok.AD, expect: 404 });
  await call('Connexion d’un compte réactivé', 'POST', '/auth/login', { json: { email: `suspendu1@${DOMAIN}`, password: NEW_PASSWORD }, expect: 200 });
  await call('Nouvelle suspension', 'POST', `/admin/users/${id.S1}/suspend`, { as: tok.AD, json: { reason: 'Récidive' }, expect: 204 });
  await call('Recherche de personnes suspendues', 'GET', '/users/search?q=Suspendu', { as: tok.C, expect: 200 });

  await call('Avertissement sans motif', 'POST', `/admin/users/${id.C}/warn`, { as: tok.AD, json: { reason: '' }, expect: 400 });
  await call('Avertissement d’un admin', 'POST', `/admin/users/${id.AD}/warn`, { as: tok.AD, json: { reason: 'Test' }, expect: 400 });
  await call('Avertissement : compte inexistant', 'POST', `/admin/users/${ABSENT}/warn`, { as: tok.AD, json: { reason: 'Test' }, expect: 404 });
  await call('Avertissement par un artisan', 'POST', `/admin/users/${id.C}/warn`, { as: tok.A, json: { reason: 'Test' }, expect: 403 });
  await call('Avertissement', 'POST', `/admin/users/${id.C}/warn`, { as: tok.AD, json: { reason: 'Propos insultants' }, expect: 204 });
  await call('Fiche d’un compte (admin)', 'GET', `/admin/users/${id.C}`, { as: tok.AD, expect: 200 });
  await call('Fiche : compte inexistant', 'GET', `/admin/users/${ABSENT}`, { as: tok.AD, expect: 404 });
  await call('Fiche par un client', 'GET', `/admin/users/${id.C}`, { as: tok.C, expect: 403 });
  await call('Historique (admin)', 'GET', '/admin/actions', { as: tok.AD, expect: 200 });
  await call('Historique par un client', 'GET', '/admin/actions', { as: tok.C, expect: 403 });
  await call('Tableau de bord (admin)', 'GET', '/admin/dashboard?days=7', { as: tok.AD, expect: 200 });
  await call('Tableau de bord sans jeton', 'GET', '/admin/dashboard', { expect: 401 });

  // ===== 17 bis. Réglages de l'administration =====
  log('[run] réglages de l’administration, aide');
  const nb = async (label, path, as = tok.AD) => (await call(label, 'GET', path, { as, expect: 200 })).body;
  await call('Suspension : durée inconnue', 'POST', `/admin/users/${id.H}/suspend`, { as: tok.AD, json: { reason: 'Test', days: 5 }, expect: 400 });
  await call('Suspension de 7 jours', 'POST', `/admin/users/${id.H}/suspend`, { as: tok.AD, json: { reason: 'Test', days: 7 }, expect: 204 });
  await call('Suspension levée', 'POST', `/admin/users/${id.H}/reactivate`, { as: tok.AD, expect: 204 });

  await call('Catalogue public', 'GET', '/catalog', { expect: 200 });
  await call('Métier : ajout par un client', 'POST', '/admin/trades', { as: tok.C, json: { name: 'Vitrier' }, expect: 403 });
  await call('Métier : nom trop court', 'POST', '/admin/trades', { as: tok.AD, json: { name: 'ab' }, expect: 400 });
  const TR = (await call('Métier : ajout', 'POST', '/admin/trades', { as: tok.AD, json: { name: 'Vitrier', nameAr: 'بلّار' }, expect: 200 })).body;
  await call('Métier : nom déjà pris', 'POST', '/admin/trades', { as: tok.AD, json: { name: 'vitrier' }, expect: 409 });
  await call('Métier : masqué', 'PUT', `/admin/trades/${TR}`, { as: tok.AD, json: { name: 'Vitrier', nameAr: 'بلّار', isArchived: true }, expect: 204 });
  await call('Métiers proposés (sans le masqué)', 'GET', '/trades', { expect: 200 });
  await call('Demande dans un métier masqué', 'POST', '/job-requests', { as: tok.C, json: { title: 'Changer une vitre', description: 'Vitre cassée dans la cuisine.', tradeId: TR, cityId: 1 }, expect: 400 });
  await call('Métiers (admin)', 'GET', '/admin/trades', { as: tok.AD, expect: 200 });
  await call('Métier utilisé : suppression refusée', 'DELETE', '/admin/trades/1', { as: tok.AD, expect: 409 });
  await call('Métier : suppression', 'DELETE', `/admin/trades/${TR}`, { as: tok.AD, expect: 204 });
  await call('Métier : déjà supprimé', 'DELETE', `/admin/trades/${TR}`, { as: tok.AD, expect: 404 });

  const CT = (await call('Catégorie : ajout', 'POST', '/admin/categories', { as: tok.AD, json: { name: 'Jardin', nameAr: 'حديقة', icon: 'tree' }, expect: 200 })).body;
  await call('Catégorie : nom déjà pris', 'POST', '/admin/categories', { as: tok.AD, json: { name: 'Jardin' }, expect: 409 });
  await call('Catégorie : masquée', 'PUT', `/admin/categories/${CT}`, { as: tok.AD, json: { name: 'Jardin et piscine', icon: 'tree', isArchived: true }, expect: 204 });
  await call('Annonce dans une catégorie masquée', 'POST', '/marketplace', { as: tok.A, json: { ...ad, category: CT }, expect: 400 });
  await call('Catégories (admin)', 'GET', '/admin/categories', { as: tok.AD, expect: 200 });
  await call('Catégorie utilisée : suppression refusée', 'DELETE', '/admin/categories/7', { as: tok.AD, expect: 409 });
  await call('Catégorie : suppression', 'DELETE', `/admin/categories/${CT}`, { as: tok.AD, expect: 204 });

  await call('Mot interdit : trop court', 'POST', '/admin/words', { as: tok.AD, json: { text: 'a', kind: 0 }, expect: 400 });
  await call('Mot interdit : ajout', 'POST', '/admin/words', { as: tok.AD, json: { text: 'Chèque volé', kind: 1 }, expect: 204 });
  await call('Mot interdit : déjà là', 'POST', '/admin/words', { as: tok.AD, json: { text: 'cheque VOLE', kind: 1 }, expect: 409 });
  const word = (await nb('Mots interdits', '/admin/words')).find(w => w.text === 'Chèque volé')?.id ?? 0;
  const PW = idOf(await call('Publication avec un mot interdit', 'POST', '/posts', { as: tok.A, json: { description: 'Paiement par CHEQUE VOLE accepté', tradeId: 1, cityId: 1 }, expect: 200 }));
  const auto = (await nb('Signalement automatique', '/admin/reports')).find(x => x.targetId === PW);
  if (!auto) unexpected.push({ step: 'Signalement automatique', expected: 'un signalement', got: 'aucun' });
  await call('Signalement automatique traité', 'POST', `/admin/reports/${auto?.id ?? ABSENT}/resolve`, { as: tok.AD, json: { action: 'delete' }, expect: 204 });
  await call('Mot interdit : retrait', 'DELETE', `/admin/words/${word}`, { as: tok.AD, expect: 204 });

  await call('Équipe : compte inconnu', 'POST', '/admin/team', { as: tok.AD, json: { email: `personne@${DOMAIN}`, role: 'Moderator' }, expect: 404 });
  await call('Équipe : rôle inconnu', 'POST', '/admin/team', { as: tok.AD, json: { email: `client@${DOMAIN}`, role: 'Chef' }, expect: 400 });
  await call('Équipe : nouveau modérateur', 'POST', '/admin/team', { as: tok.AD, json: { email: `client@${DOMAIN}`, role: 'Moderator' }, expect: 204 });
  await call('Équipe', 'GET', '/admin/team', { as: tok.AD, expect: 200 });
  await call('Mes rôles (modérateur)', 'GET', '/users/me/roles', { as: tok.C, expect: 200 });
  await call('Modérateur : signalements', 'GET', '/admin/reports', { as: tok.C, expect: 200 });
  await call('Modérateur : comptes', 'GET', '/admin/users', { as: tok.C, expect: 403 });
  await call('Équipe : retrait', 'DELETE', `/admin/team/${id.C}`, { as: tok.AD, expect: 204 });
  await call('Ancien modérateur : signalements', 'GET', '/admin/reports', { as: tok.C, expect: 403 });
  await call('Équipe : se retirer soi-même', 'DELETE', `/admin/team/${id.AD}`, { as: tok.AD, expect: 400 });

  await call('Mise en avant : durée inconnue', 'POST', `/admin/artisans/${id.A}/feature`, { as: tok.AD, json: { days: 8 }, expect: 400 });
  await call('Mise en avant', 'POST', `/admin/artisans/${id.A}/feature`, { as: tok.AD, json: { days: 30 }, expect: 204 });
  await call('Comptes mis en avant', 'GET', '/admin/users?badge=Featured', { as: tok.AD, expect: 200 });
  r = await call('Recherche : mis en avant d’abord', 'GET', '/artisans?take=2', { expect: 200 });
  if (r.body?.[0]?.userId !== id.A || !r.body[0].isFeatured) unexpected.push({ step: 'Recherche : mis en avant d’abord', expected: id.A, got: r.body?.[0]?.userId });
  await call('Fin de la mise en avant', 'DELETE', `/admin/artisans/${id.A}/feature`, { as: tok.AD, expect: 204 });

  await call('Message à tous : destinataires', 'GET', '/admin/broadcasts/audience?tradeId=5&governorate=Sfax', { as: tok.AD, expect: 200 });
  await call('Message à tous : vide', 'POST', '/admin/broadcasts', { as: tok.AD, json: { title: ' ', body: 'x' }, expect: 400 });
  await call('Message à tous : par un client', 'POST', '/admin/broadcasts', { as: tok.C, json: { title: 'x', body: 'x' }, expect: 403 });
  await call('Message à tous : clients de Tunis', 'POST', '/admin/broadcasts', { as: tok.AD, json: { title: 'Nouveau', body: 'La marketplace est ouverte.', titleAr: 'جديد', bodyAr: 'السوق مفتوح.', role: 'Client', governorate: 'Tunis' }, expect: 200 });
  await call('Messages envoyés', 'GET', '/admin/broadcasts', { as: tok.AD, expect: 200 });

  await call('Export Excel : devis', 'GET', '/admin/exports/quotes', { as: tok.AD, expect: 200 });
  await call('Export Excel : comptes filtrés', 'GET', '/admin/exports/users?role=Artisan&governorate=Tunis', { as: tok.AD, expect: 200 });
  await call('Export Excel : annonces', 'GET', '/admin/exports/listings', { as: tok.AD, expect: 200 });
  await call('Export inconnu', 'GET', '/admin/exports/secrets', { as: tok.AD, expect: 404 });

  await call('Aide : sans compte ni e-mail', 'POST', '/support', { json: { topic: 0, message: 'Je ne peux plus entrer.' }, expect: 400 });
  await call('Aide : sans compte', 'POST', '/support', { json: { topic: 0, message: 'Je ne peux plus entrer.', name: 'Visiteur', email: `visiteur@${DOMAIN}` }, expect: 204 });
  await call('Aide : demande', 'POST', '/support', { as: tok.C, json: { topic: 1, message: 'La photo ne part pas.' }, expect: 204 });
  const HELP = (await nb('Mes demandes d’aide', '/support/mine', tok.C))[0]?.id ?? ABSENT;
  await call('Aide : compléter la demande d’un autre', 'POST', `/support/${HELP}/messages`, { as: tok.A, json: { message: 'intrus' }, expect: 404 });
  await call('Aide : compléter', 'POST', `/support/${HELP}/messages`, { as: tok.C, json: { message: 'Sur téléphone.' }, expect: 204 });
  await call('Demandes d’aide par un client', 'GET', '/admin/support', { as: tok.C, expect: 403 });
  const guest = (await nb('Demandes d’aide (équipe)', '/admin/support?status=Waiting')).items.find(x => !x.userId)?.id ?? ABSENT;
  await call('Aide : répondre à un visiteur', 'POST', `/admin/support/${guest}/reply`, { as: tok.AD, json: { message: 'Bonjour' }, expect: 400 });
  await call('Aide : réponse', 'POST', `/admin/support/${HELP}/reply`, { as: tok.AD, json: { message: 'C’est réparé.' }, expect: 204 });
  await call('Aide : réponse reçue', 'GET', '/support/mine', { as: tok.C, expect: 200 });
  await call('Aide : fermée', 'POST', `/admin/support/${guest}/close`, { as: tok.AD, expect: 204 });
  await call('Historique des réglages', 'GET', '/admin/actions?group=Settings', { as: tok.AD, expect: 200 });

  // ===== 18. Vérification (téléphone, pièces, badge) =====
  await call('Langue de l’artisan : arabe', 'PUT', '/users/me/language', { as: tok.A, json: { language: 'ar' }, expect: 204 });
  await call('État de vérification initial', 'GET', '/verification/me', { as: tok.A, expect: 200 });
  await call('Code SMS : numéro invalide', 'POST', '/verification/phone/send', { as: tok.A, json: { phone: '123' }, expect: 400 });
  let smsBefore = listFiles(smsDir);
  await call('Code SMS envoyé', 'POST', '/verification/phone/send', { as: tok.A, json: { phone: PHONE }, expect: 204 });
  const smsFile = newFiles(smsDir, smsBefore).filter(f => f.includes('21629000101')).pop();
  const code = smsFile ? /\b(\d{6})\b/.exec(readFileSync(join(smsDir, smsFile), 'utf8'))?.[1] ?? '000000' : '000000';
  await call('Code SMS redemandé trop tôt', 'POST', '/verification/phone/send', { as: tok.A, json: { phone: PHONE }, expect: 429 });
  await call('Code SMS incorrect', 'POST', '/verification/phone/verify', { as: tok.A, json: { phone: PHONE, code: String((Number(code) + 1) % 1e6).padStart(6, '0') }, expect: 400 });
  await call('Code SMS : numéro invalide', 'POST', '/verification/phone/verify', { as: tok.A, json: { phone: 'abc', code }, expect: 400 });
  await call('Code SMS correct', 'POST', '/verification/phone/verify', { as: tok.A, json: { phone: PHONE, code }, expect: 204 });
  await call('Numéro déjà vérifié par un autre compte', 'POST', '/verification/phone/send', { as: tok.C, json: { phone: PHONE }, expect: 409 });
  await call('Pièce : faux PDF', 'POST', '/verification/documents', { as: tok.A, form: [file('file', 'patente.pdf', 'application/pdf', FAKE_PDF), { name: 'type', value: '2' }], expect: 400 });
  await call('Pièce : type inconnu', 'POST', '/verification/documents', { as: tok.A, form: [file('file', 'patente.pdf', 'application/pdf', PDF), { name: 'type', value: '9' }], expect: 400 });
  await call('Pièce : sans fichier', 'POST', '/verification/documents', { as: tok.A, form: [{ name: 'type', value: '2' }], expect: 400 });
  const DOC1 = idOf(await call('Pièce : patente (PDF)', 'POST', '/verification/documents', { as: tok.A, form: [file('file', 'patente.pdf', 'application/pdf', PDF), { name: 'type', value: '2' }], expect: 200 }));
  const DOC2 = idOf(await call('Pièce : CIN recto (PNG)', 'POST', '/verification/documents', { as: tok.A, form: [file('file', 'cin-recto.png', 'image/png', PNG_BLUE), { name: 'type', value: '0' }], expect: 200 }));
  const DOC3 = idOf(await call('Pièce : CIN recto remplacée', 'POST', '/verification/documents', { as: tok.A, form: [file('file', 'cin-recto-2.png', 'image/png', PNG_GREEN), { name: 'type', value: '0' }], expect: 200 }));
  await call('État de vérification avec pièces', 'GET', '/verification/me', { as: tok.A, expect: 200 });
  await call('Fichier de la pièce (propriétaire)', 'GET', `/verification/documents/${DOC1}/file`, { as: tok.A, expect: 200 });
  await call('Fichier de la pièce (autre utilisateur)', 'GET', `/verification/documents/${DOC1}/file`, { as: tok.C, expect: 404 });
  await call('Fichier de la pièce (admin)', 'GET', `/verification/documents/${DOC3}/file`, { as: tok.AD, expect: 200 });
  await call('Fichier d’une pièce remplacée', 'GET', `/verification/documents/${DOC2}/file`, { as: tok.A, expect: 404 });
  await call('Retrait d’une pièce par un tiers', 'DELETE', `/verification/documents/${DOC3}`, { as: tok.C, expect: 404 });
  await call('Retrait d’une pièce', 'DELETE', `/verification/documents/${DOC3}`, { as: tok.A, expect: 204 });
  await call('File de vérification (admin)', 'GET', '/admin/verifications', { as: tok.AD, expect: 200 });
  await call('Artisans non vérifiés (admin)', 'GET', '/admin/artisans/pending', { as: tok.AD, expect: 200 });
  await call('Refus : artisan inexistant', 'POST', `/admin/artisans/${ABSENT}/reject`, { as: tok.AD, json: { note: null }, expect: 404 });
  await call('Refus de vérification (motif par défaut)', 'POST', `/admin/artisans/${id.A}/reject`, { as: tok.AD, json: { note: null }, expect: 204 });
  await call('Refus de vérification avec motif (artisan démo)', 'POST', `/admin/artisans/${id.H}/reject`, { as: tok.AD, json: { note: 'Photo de la CIN floue.' }, expect: 204 });
  await call('État après refus', 'GET', '/verification/me', { as: tok.A, expect: 200 });
  const DOC4 = idOf(await call('Nouvelle patente', 'POST', '/verification/documents', { as: tok.A, form: [file('file', 'patente-2.pdf', 'application/pdf', PDF), { name: 'type', value: '2' }], expect: 200 }));
  await call('Vérification par un artisan (interdit)', 'POST', `/admin/artisans/${id.A}/verify`, { as: tok.A, expect: 403 });
  await call('Vérification : artisan inexistant', 'POST', `/admin/artisans/${ABSENT}/verify`, { as: tok.AD, expect: 404 });
  await call('Badge vérifié attribué', 'POST', `/admin/artisans/${id.A}/verify`, { as: tok.AD, expect: 204 });
  await call('Retrait d’une pièce validée', 'DELETE', `/verification/documents/${DOC4}`, { as: tok.A, expect: 400 });
  await call('Retrait : pièce inexistante', 'DELETE', `/verification/documents/${ABSENT}`, { as: tok.A, expect: 404 });
  await call('État après vérification', 'GET', '/verification/me', { as: tok.A, expect: 200 });
  await call('File de vérification après badge', 'GET', '/admin/verifications', { as: tok.AD, expect: 200 });
  await call('État de vérification (client)', 'GET', '/verification/me', { as: tok.C, expect: 200 });
  await call('Statistiques (admin)', 'GET', '/admin/stats', { as: tok.AD, expect: 200 });

  // ===== 19. Notifications =====
  log('[run] notifications, push, appels, mot de passe');
  r = await call('Notifications de l’artisan', 'GET', '/notifications', { as: tok.A, expect: 200 });
  const firstNotif = Array.isArray(r.body) && r.body[0]?.id || ABSENT;
  await call('Non lues (artisan)', 'GET', '/notifications/unread-count', { as: tok.A, expect: 200 });
  await call('Notification lue', 'POST', `/notifications/${firstNotif}/read`, { as: tok.A, expect: 204 });
  await call('Notification d’un autre utilisateur', 'POST', `/notifications/${firstNotif}/read`, { as: tok.C, expect: 404 });
  await call('Notification inexistante', 'POST', `/notifications/${ABSENT}/read`, { as: tok.A, expect: 404 });
  await call('Non lues après lecture', 'GET', '/notifications/unread-count', { as: tok.A, expect: 200 });
  await call('Tout marquer comme lu', 'POST', '/notifications/read-all', { as: tok.A, expect: 204 });
  await call('Non lues après tout lu', 'GET', '/notifications/unread-count', { as: tok.A, expect: 200 });
  await call('Notifications du client (derja)', 'GET', '/notifications', { as: tok.C, expect: 200 });
  await call('Notifications de l’artisan démo', 'GET', '/notifications', { as: tok.R, expect: 200 });
  await call('Notifications de l’artisan 5', 'GET', '/notifications', { as: tok.H, expect: 200 });
  await call('Langue du client : français', 'PUT', '/users/me/language', { as: tok.C, json: { language: 'fr' }, expect: 204 });

  // ===== 20. Abonnements push =====
  // Abonnement pris par l'admin (qui ne reçoit aucune notification dans ce scénario) puis supprimé
  // aussitôt : aucune notification n'est envoyée vers le service push (vérifié dans le journal de l'API).
  const ecdh = crypto.createECDH('prime256v1'); ecdh.generateKeys();
  const keys = { p256dh: ecdh.getPublicKey().toString('base64url'), auth: crypto.randomBytes(16).toString('base64url') };
  const endpoint = 'https://fcm.googleapis.com/fcm/send/contract-test';
  await call('Abonnement push sans jeton', 'POST', '/push/subscriptions', { json: { endpoint, keys }, expect: 401 });
  await call('Abonnement push : adresse http', 'POST', '/push/subscriptions', { as: tok.AD, json: { endpoint: 'http://fcm.googleapis.com/fcm/send/x', keys }, expect: 400 });
  await call('Abonnement push : hôte non autorisé', 'POST', '/push/subscriptions', { as: tok.AD, json: { endpoint: 'https://push.exemple.test/abc', keys }, expect: 400 });
  await call('Abonnement push : clés invalides', 'POST', '/push/subscriptions', { as: tok.AD, json: { endpoint, keys: { p256dh: 'abc', auth: 'def' } }, expect: 400 });
  await call('Abonnement push', 'POST', '/push/subscriptions', { as: tok.AD, json: { endpoint, keys }, expect: 204 });
  await call('Abonnement push mis à jour', 'POST', '/push/subscriptions', { as: tok.AD, json: { endpoint, keys }, expect: 204 });
  await call('Désabonnement push', 'DELETE', '/push/subscriptions', { as: tok.AD, json: { endpoint }, expect: 204 });
  await call('Désabonnement push (idempotent)', 'DELETE', '/push/subscriptions', { as: tok.AD, json: { endpoint }, expect: 204 });
  await call('Désabonnement push sans jeton', 'DELETE', '/push/subscriptions', { json: { endpoint }, expect: 401 });

  // ===== 21. Refus d'appel depuis une notification =====
  await call('Refus d’appel : jeton invalide', 'POST', '/calls/decline?token=jeton-invalide', { expect: 400 });
  await call('Refus d’appel : sans jeton', 'POST', '/calls/decline', { expect: 400 });

  // ===== 22. Mot de passe oublié =====
  await call('Mot de passe oublié : compte inconnu', 'POST', '/auth/forgot-password', { json: { email: `inconnu@${DOMAIN}` }, expect: 204 });
  await call('Mot de passe oublié : e-mail invalide', 'POST', '/auth/forgot-password', { json: { email: 'pas-un-email' }, expect: 400 });
  const mailBefore = listFiles(mailDir);
  await call('Mot de passe oublié', 'POST', '/auth/forgot-password', { json: { email: `client@${DOMAIN}` }, expect: 204 });
  let link = null;
  for (const f of newFiles(mailDir, mailBefore)) {
    const raw = readFileSync(join(mailDir, f), 'utf8');
    if (!raw.includes(`client@${DOMAIN}`)) continue;
    const href = /href="([^"]*reinitialiser-mot-de-passe[^"]*)"/.exec(decodeEml(raw))?.[1];
    if (href) link = new URL(href.replace(/&amp;/g, '&'));
  }
  const resetToken = link?.searchParams.get('token') ?? 'absent';
  const resetEmail = link?.searchParams.get('email') ?? `client@${DOMAIN}`;
  await call('Réinitialisation : jeton illisible', 'POST', '/auth/reset-password', { json: { email: resetEmail, token: 'invalide!!', newPassword: 'Nouveau#2027' }, expect: 400 });
  await call('Réinitialisation : compte inconnu', 'POST', '/auth/reset-password', { json: { email: `inconnu@${DOMAIN}`, token: resetToken, newPassword: 'Nouveau#2027' }, expect: 400 });
  await call('Réinitialisation : mot de passe trop faible', 'POST', '/auth/reset-password', { json: { email: resetEmail, token: resetToken, newPassword: 'abcdef' }, expect: 400 });
  await call('Réinitialisation du mot de passe', 'POST', '/auth/reset-password', { json: { email: resetEmail, token: resetToken, newPassword: 'Nouveau#2027' }, expect: 204 });
  await call('Réinitialisation : lien déjà utilisé', 'POST', '/auth/reset-password', { json: { email: resetEmail, token: resetToken, newPassword: 'Autre#2027' }, expect: 400 });
  await call('Connexion avec l’ancien mot de passe', 'POST', '/auth/login', { json: { email: `client@${DOMAIN}`, password: NEW_PASSWORD }, expect: 401 });
  await call('Connexion avec le nouveau mot de passe', 'POST', '/auth/login', { json: { email: `client@${DOMAIN}`, password: 'Nouveau#2027' }, expect: 200 });

  // ===== Réponses aux commentaires et hashtags =====
  // Publication à part, en fin de scénario : les étapes précédentes restent comparables d'une version à l'autre.
  log('[run] réponses et hashtags');
  const count = async (label, expected) => {
    const post = (await call(label, 'GET', `/posts/${P9}`, { expect: 200 })).body;
    if (post?.commentsCount !== expected) unexpected.push({ step: label, expected, got: post?.commentsCount });
  };
  const P9 = idOf(await call('Publication avec hashtags', 'POST', '/posts', { as: tok.A, json: { description: 'Pose de #ZelligeContrat et #Rénovation_Contrat à Tunis, appartement #3', tradeId: 5, cityId: 1 }, expect: 200 }));
  await call('Publication avec hashtag arabe', 'POST', '/posts', { as: tok.R, json: { description: 'خدمة نظيفة #زليج_تونس #zelligecontrat', tradeId: 5, cityId: 1 }, expect: 200 });
  await call('Fil d’un hashtag (majuscules ignorées)', 'GET', '/posts?hashtag=ZELLIGECONTRAT', { expect: 200 });
  await call('Fil d’un hashtag (accents ignorés)', 'GET', '/posts?hashtag=renovation_contrat', { as: tok.R, expect: 200 });
  await call('Fil d’un hashtag arabe', 'GET', `/posts?hashtag=${encodeURIComponent('زليج_تونس')}`, { expect: 200 });
  await call('Fil d’un hashtag inconnu', 'GET', '/posts?hashtag=inconnu_contrat', { expect: 200 });
  await call('Fil d’un hashtag non valable', 'GET', `/posts?hashtag=${encodeURIComponent('deux mots')}`, { expect: 200 });
  await call('Hashtag : nombre de publications', 'GET', '/hashtags/zelligecontrat', { expect: 200 });
  await call('Hashtag pas encore utilisé', 'GET', '/hashtags/inconnu_contrat', { expect: 200 });
  await call('Hashtag non valable', 'GET', '/hashtags/2026', { expect: 404 });
  await call('Hashtags : recherche par le début', 'GET', '/hashtags?q=zelligecon', { expect: 200 });
  await call('Hashtags : recherche sans résultat', 'GET', `/hashtags?q=${encodeURIComponent('%_')}`, { expect: 200 });
  await call('Hashtags les plus utilisés', 'GET', '/hashtags', { as: tok.R, expect: 200 });

  const CR = idOf(await call('Commentaire à qui répondre', 'POST', `/posts/${P9}/comments`, { as: tok.R, json: { body: 'Combien pour 12 m² ?' }, expect: 200 }));
  const RP1 = idOf(await call('Réponse de l’auteur', 'POST', `/posts/${P9}/comments`, { as: tok.A, json: { body: 'Environ 800 DT', replyToId: CR }, expect: 200 }));
  await call('Réponse à une réponse (même fil)', 'POST', `/posts/${P9}/comments`, { as: tok.H, json: { body: `@[Artisan Contrat](${id.A}) c’est un bon prix`, replyToId: RP1 }, expect: 200 });
  const CO = idOf(await call('Autre commentaire', 'POST', `/posts/${P9}/comments`, { as: tok.H, json: { body: 'Bravo' }, expect: 200 }));
  await call('Réponse vide', 'POST', `/posts/${P9}/comments`, { as: tok.A, json: { body: ' ', replyToId: CR }, expect: 400 });
  await call('Réponse : commentaire inexistant', 'POST', `/posts/${P9}/comments`, { as: tok.A, json: { body: 'Bonjour', replyToId: ABSENT }, expect: 404 });
  await call('Réponse : commentaire d’une autre publication', 'POST', `/posts/${P1}/comments`, { as: tok.A, json: { body: 'Bonjour', replyToId: CR }, expect: 404 });
  await call('Commentaires et réponses', 'GET', `/posts/${P9}/comments`, { expect: 200 });
  await count('Quatre commentaires au compteur', 4);
  await call('Notifications après réponses (auteur du commentaire)', 'GET', '/notifications', { as: tok.R, expect: 200 });
  await call('Notifications après réponses (auteur de la publication)', 'GET', '/notifications', { as: tok.A, expect: 200 });
  await call('Blocage : ses commentaires disparaissent', 'POST', `/users/${id.R}/block`, { as: tok.H, expect: 204 });
  await call('Commentaires sans le fil d’une personne bloquée', 'GET', `/posts/${P9}/comments`, { as: tok.H, expect: 200 });
  await call('Réponse à une personne bloquée', 'POST', `/posts/${P9}/comments`, { as: tok.H, json: { body: 'Bonjour', replyToId: CR }, expect: 404 });
  await call('Déblocage', 'DELETE', `/users/${id.R}/block`, { as: tok.H, expect: 204 });
  await call('Suppression d’une réponse par un tiers', 'DELETE', `/posts/${P9}/comments/${RP1}`, { as: tok.H, expect: 403 });
  await call('Suppression d’un commentaire et de ses réponses', 'DELETE', `/posts/${P9}/comments/${CR}`, { as: tok.R, expect: 204 });
  await count('Compteur sans le commentaire ni ses réponses', 1);
  await call('Commentaires restants', 'GET', `/posts/${P9}/comments`, { expect: 200 });
  await call('Réponse avant modération', 'POST', `/posts/${P9}/comments`, { as: tok.A, json: { body: 'Merci', replyToId: CO }, expect: 200 });
  await call('Signalement d’un commentaire avec réponse', 'POST', '/reports', { as: tok.A, json: { targetType: 2, targetId: CO, reason: 'Test' }, expect: 204 });
  const open = (await call('Signalements ouverts (commentaire avec réponse)', 'GET', '/admin/reports', { as: tok.AD, expect: 200 })).body;
  const rid = (Array.isArray(open) ? open : []).find(x => x.targetId === CO)?.id ?? ABSENT;
  await call('Modération : commentaire et réponses supprimés', 'POST', `/admin/reports/${rid}/resolve`, { as: tok.AD, json: { action: 'delete' }, expect: 204 });
  await count('Compteur après modération', 0);
  await call('Réponse avant suppression de la publication', 'POST', `/posts/${P9}/comments`, { as: tok.R, json: { body: 'Bonjour' }, expect: 200 })
    .then(c => call('Réponse à garder', 'POST', `/posts/${P9}/comments`, { as: tok.A, json: { body: 'Bonjour', replyToId: idOf(c) }, expect: 200 }));
  await call('Suppression d’une publication avec réponses et hashtags', 'DELETE', `/posts/${P9}`, { as: tok.A, expect: 204 });
  await call('Hashtag après suppression', 'GET', '/hashtags/zelligecontrat', { expect: 200 });

  await call('Relais d’appel sans jeton', 'GET', '/calls/ice-servers', { expect: 401 });
  await call('Relais d’appel (non réglé)', 'GET', '/calls/ice-servers', { as: tok.A, expect: 200 });

  // ===== Normalisation et écriture =====
  const windowEnd = Date.now();
  const norm = createNormalizer({ windowStart, windowEnd, createdUserIds: [id.C, id.A, id.S1, id.S2] });
  const normalized = steps.map(s => ({
    n: s.n, step: s.step, method: s.method, path: norm.string(s.path), status: s.status,
    contentType: s.contentType, kind: s.kind, body: norm.body(s.status, s.kind, s.body)
  }));
  const uncovered = ENDPOINTS.filter(e => !covered.has(e));
  const result = {
    meta: {
      api, apiDir, startedAt: new Date(t0).toISOString(), utcDate: new Date(t0).toISOString().slice(0, 10),
      tunisDate: new Date(t0 + 3600_000).toISOString().slice(0, 10), durationSeconds: Math.round((Date.now() - t0) / 100) / 10,
      steps: steps.length, endpointsCovered: covered.size, endpointsTotal: ENDPOINTS.length, uncovered,
      unknownCalls: [...unknown], unexpectedStatuses: unexpected, normalization: norm.stats()
    },
    steps: normalized
  };
  writeFileSync(out, JSON.stringify(result, null, 2) + '\n', 'utf8');
  log(`[run] ${steps.length} étapes, ${covered.size}/${ENDPOINTS.length} endpoints couverts, `
    + `${unexpected.length} statut(s) inattendu(s), ${result.meta.durationSeconds} s → ${out}`);
  if (uncovered.length) log('[run] Endpoints NON couverts :\n  ' + uncovered.join('\n  '));
  if (unknown.size) log('[run] Appels hors liste :\n  ' + [...unknown].join('\n  '));
  return result;
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === resolve(process.argv[1]).toLowerCase()) {
  const [api = 'https://localhost:7200', out = 'contract-run.json', apiDirArg] = process.argv.slice(2);
  const { DEFAULT_DLL } = await import('./start-api.mjs');
  const apiDir = resolve(apiDirArg || dirname(DEFAULT_DLL));
  runScenario({ api, out: resolve(out), apiDir })
    .then(r => process.exit(r.meta.uncovered.length || r.meta.unexpectedStatuses.length ? 2 : 0))
    .catch(e => { console.error(e); process.exit(1); });
}
