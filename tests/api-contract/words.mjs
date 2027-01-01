// Contrôle des mots interdits : une insulte n'est envoyée nulle part, un mot d'arnaque est publié puis signalé.
//
//   node words.mjs [chemin\YedPro.Api.dll]
//
// À lancer après contract.mjs sur la même DLL (même port, même base de test). Les comptes utilisés sont créés ici.
import { resolve } from 'node:path';
import { httpRequest } from './http.mjs';
import { startApi, DEFAULT_URL, DEFAULT_DLL } from './start-api.mjs';

const dll = resolve(process.argv[2] || DEFAULT_DLL);
const run = Date.now().toString(36);
const PASSWORD = 'Contrat#2026';
const INSULT = `zorglub${run}`, SCAM = `cadeau gratuit ${run}`;
const REFUSED = 'Votre texte contient un mot interdit. Modifiez-le pour continuer.';
let ok = 0; const problems = [];
const check = (label, good, detail = '') => { if (good) ok++; else problems.push(`${label} ${detail}`); };

const call = async (method, path, token, json) => {
  const r = await httpRequest(DEFAULT_URL, method, path, {
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(json !== undefined && { 'Content-Type': 'application/json' }) },
    body: json === undefined ? null : Buffer.from(JSON.stringify(json)), timeoutMs: 30_000
  });
  const text = r.body.toString();
  let body = text; try { body = JSON.parse(text); } catch { /* texte */ }
  return { ...r, text, json: body };
};
const status = async (label, expected, ...args) => {
  const r = await call(...args);
  check(label, r.status === expected, `→ ${r.status} ${r.text.slice(0, 160)}`);
  return r;
};
const refused = async (label, ...args) => {
  const r = await call(...args);
  check(`${label} : insulte refusée`, r.status === 400 && r.text.includes(REFUSED), `→ ${r.status} ${r.text.slice(0, 160)}`);
};
const register = async (name, role) => {
  const r = await call('POST', '/auth/register', null, { email: `${name}-${run}@contrat.yedpro.test`, password: PASSWORD, fullName: 'Karim Test', roles: [role], tradeIds: [1], cityId: 1 });
  return r.json;
};

const api = await startApi({ dll });
try {
  const admin = (await call('POST', '/auth/login', null, { email: 'admin@yedpro.tn', password: 'Admin#2026' })).json.token;
  check('administrateur connecté', !!admin);
  const artisan = await register('mots-artisan', 'Artisan'), client = await register('mots-client', 'Client');
  const A = artisan.token, C = client.token;
  const conversation = (await status('conversation', 200, 'POST', '/conversations', C, { artisanId: artisan.userId })).json.id;
  const post = (await status('publication', 200, 'POST', '/posts', A, { description: 'Mur repeint', tradeId: 1, cityId: 1 })).json.id;
  const job = text => ({ title: 'Peindre un salon', description: `Deux murs à repeindre. ${text}`, tradeId: 1, cityId: 1 });
  const openJob = (await status('demande', 200, 'POST', '/job-requests', C, job(''))).json.id;

  await status('insulte ajoutée', 204, 'POST', '/admin/words', admin, { text: INSULT, kind: 0 });
  await status('arnaque ajoutée', 204, 'POST', '/admin/words', admin, { text: SCAM, kind: 1 });
  const reports = async () => (await call('GET', '/admin/reports', admin)).json;
  const before = (await reports()).length;

  const bad = `Espèce de ${INSULT.toUpperCase()}S !`;
  await refused('message', 'POST', `/conversations/${conversation}/messages`, C, { body: bad });
  await refused('commentaire', 'POST', `/posts/${post}/comments`, C, { body: bad });
  await refused('publication', 'POST', '/posts', A, { description: bad, tradeId: 1, cityId: 1 });
  await refused('partage', 'POST', `/posts/${post}/share`, A, { description: bad });
  await refused('annonce', 'POST', '/marketplace', A, { title: 'Perceuse', description: bad, price: 50, category: 1, condition: 1, cityId: 1, photos: ['/uploads/x.png'] });
  await refused('demande', 'POST', '/job-requests', C, job(bad));
  await refused('réponse à une demande', 'POST', `/job-requests/${openJob}/respond`, A, { message: bad });
  await refused('avis', 'POST', `/artisans/${artisan.userId}/reviews`, C, { rating: 1, comment: bad });
  await refused('story', 'POST', '/stories', A, { mediaUrl: '/uploads/x.png', caption: bad });
  const messages = (await call('GET', `/conversations/${conversation}/messages`, C)).text;
  check('message refusé non enregistré', !messages.toLowerCase().includes(INSULT), messages.slice(0, 160));
  check('insultes refusées : aucun signalement', (await reports()).length === before);

  // Texte normal, puis mot d'arnaque.
  await status('message normal', 200, 'POST', `/conversations/${conversation}/messages`, C, { body: 'Bonjour, êtes-vous libre demain ?' });
  await status('message avec mot d’arnaque', 200, 'POST', `/conversations/${conversation}/messages`, C, { body: SCAM });
  check('message privé jamais signalé', (await reports()).length === before);
  const scam = (await status('demande avec mot d’arnaque', 200, 'POST', '/job-requests', C, job(SCAM))).json.id;
  const report = (await reports()).find(r => r.targetId === scam);
  check('demande signalée', report?.targetType === 4 && report.details === SCAM && report.targetUserId === client.userId, JSON.stringify(report));
  check('compte visé par un signalement', (await call('GET', `/admin/users/${client.userId}`, admin)).text.includes(SCAM));
  await status('demande supprimée par l’administrateur', 204, 'POST', `/admin/reports/${report?.id}/resolve`, admin, { action: 'delete' });
  await status('demande introuvable ensuite', 404, 'GET', `/job-requests/${scam}`, C);

  for (const w of (await call('GET', '/admin/words', admin)).json.filter(w => [INSULT, SCAM].includes(w.text)))
    await status('mot retiré', 204, 'DELETE', `/admin/words/${w.id}`, admin);
  await status('mot retiré : message accepté', 200, 'POST', `/conversations/${conversation}/messages`, C, { body: bad });
} finally { await api.stop(); }

for (const p of problems) console.log('✗', p);
console.log(`[mots] ${ok} contrôles réussis, ${problems.length} problème(s).`);
process.exit(problems.length ? 1 : 0);
