// Contrôle du fil d'actualité : ordre des publications et demandes de clients montrées aux artisans.
//
//   node feed.mjs [chemin\YedPro.Api.dll]
//
// À lancer après contract.mjs sur la même DLL (même port, même base de test). Les comptes utilisés sont créés ici.
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { httpRequest } from './http.mjs';
import { CONTRACT_DB } from './db-reset.mjs';
import { startApi, DEFAULT_URL, DEFAULT_DLL } from './start-api.mjs';

const dll = resolve(process.argv[2] || DEFAULT_DLL);
const run = Date.now().toString(36);
const PLUMBER = 1, OTHER_TRADE = 2;
let ok = 0; const problems = [];
const check = (label, good, detail = '') => { if (good) ok++; else problems.push(`${label} ${detail}`); };
const same = (label, got, expected) => check(label, JSON.stringify(got) === JSON.stringify(expected), `→ ${JSON.stringify(got)} au lieu de ${JSON.stringify(expected)}`);

const call = async (method, path, token, json) => {
  const r = await httpRequest(DEFAULT_URL, method, path, {
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(json !== undefined && { 'Content-Type': 'application/json' }) },
    body: json === undefined ? null : Buffer.from(JSON.stringify(json)), timeoutMs: 30_000
  });
  const text = r.body.toString();
  let body = text; try { body = JSON.parse(text); } catch { /* texte */ }
  return { status: r.status, text, json: body };
};
const must = async (...args) => {
  const r = await call(...args);
  if (r.status >= 300) throw new Error(`${args[0]} ${args[1]} → ${r.status} ${r.text.slice(0, 200)}`);
  return r.json;
};
const register = async (name, role, cityId, tradeId = PLUMBER) => {
  const r = await must('POST', '/auth/register', null, {
    email: `fil-${name}-${run}@contrat.yedpro.test`, password: 'Contrat#2026', fullName: `Fil ${name}`, roles: [role], tradeIds: [tradeId], cityId
  });
  return { token: r.accessToken ?? r.token, id: r.userId ?? r.user?.id };
};
/** Écriture directe, dans la base de test seulement (ancienneté d'une publication). */
const sql = query => {
  const r = spawnSync('sqlcmd', ['-S', process.env.YEDPRO_SQL_SERVER || 'localhost', '-E', '-C', '-I', '-b', '-d', CONTRACT_DB, '-Q', query], { encoding: 'utf8', windowsHide: true });
  if (r.status !== 0) throw new Error(r.stdout + r.stderr);
};

const api = await startApi({ dll });
try {
  const cities = await must('GET', '/cities');
  const governorates = [...new Set(cities.map(c => c.governorate))];
  const [home, neighbour] = cities.filter(c => c.governorate === governorates[0]);
  const far = cities.find(c => c.governorate === governorates[1]);

  // ---------- Ordre du fil ----------
  const [followed, near, region, distant] = await Promise.all([
    register('suivi', 'Artisan', far.id), register('ville', 'Artisan', home.id),
    register('region', 'Artisan', neighbour.id), register('loin', 'Artisan', far.id)]);
  const client = await register('client', 'Client', home.id);
  await must('POST', `/artisans/${followed.id}/follow`, client.token, {});

  // Les publications déjà présentes sont vieillies : seules celles créées ici sont récentes.
  sql('UPDATE Posts SET CreatedAt = DATEADD(day, -30, CreatedAt)');
  const names = {};
  const publish = async (label, author, city) => {
    const p = await must('POST', '/posts', author.token, { description: `${label} ${run}`, tradeId: PLUMBER, cityId: city.id });
    names[p.id] = label;
    return p.id;
  };
  // Publiées dans l'ordre inverse de celui attendu : la date seule donnerait le résultat contraire.
  const old = await publish('ancienne suivie', followed, far);
  sql(`UPDATE Posts SET CreatedAt = DATEADD(day, -4, SYSUTCDATETIME()) WHERE Id = '${old}'`);
  await publish('suivie 1', followed, far);
  await publish('suivie 2', followed, far);
  await publish('suivie 3', followed, far);
  await publish('ville 1', near, home);
  await publish('ville 2', near, home);
  await publish('région', region, neighbour);
  await publish('loin', distant, far);

  const feed = async (token, query = '') => {
    const seen = [];
    for (let page = 1; page <= 20; page++) {
      const list = await must('GET', `/posts?size=50&page=${page}${query}`, token);
      seen.push(...list.map(p => p.id));
      if (list.length < 50) break;
    }
    return seen;
  };
  const mine = ids => ids.filter(id => names[id]).map(id => names[id]);

  const clientFeed = await feed(client.token);
  same('client : suivi, ville, gouvernorat, autres, anciennes ; auteurs alternés', mine(clientFeed),
    ['suivie 3', 'ville 2', 'suivie 2', 'ville 1', 'suivie 1', 'région', 'loin', 'ancienne suivie']);
  check('client : aucune publication en double', new Set(clientFeed).size === clientFeed.length);
  same('visiteur : par date', mine(await feed(null)), ['loin', 'région', 'ville 2', 'ville 1', 'suivie 3', 'suivie 2', 'suivie 1', 'ancienne suivie']);
  check('mêmes publications pour le client et le visiteur', new Set(await feed(null)).size === clientFeed.length);
  same('artisan : sa publication en premier', mine(await feed(distant.token))[0], 'loin');
  const small = [];
  // 7 publications récentes : la 2e page de 5 est à cheval entre le classement et l'ordre des dates.
  for (let page = 1; page <= 3; page++) small.push(...(await must('GET', `/posts?size=5&page=${page}`, client.token)).map(p => p.id));
  same('pages de 5 : même ordre que la liste complète', small, clientFeed.slice(0, 15));

  // ---------- Demandes de clients ----------
  const electrician = await register('electricien', 'Artisan', home.id, OTHER_TRADE);
  const ask = (title, cityId, isUrgent = false, tradeId = PLUMBER) => must('POST', '/job-requests', client.token,
    { tradeId, cityId, title: `${title} ${run}`, description: 'Fuite sous l’évier de la cuisine.', isUrgent, photoUrls: [] });
  const urgent = await ask('Urgente', neighbour.id, true);
  const local = await ask('Proche', home.id);
  const anywhere = await ask('Sans ville', null);
  const remote = await ask('Loin', far.id);
  const ours = new Map([[urgent.id, 'urgente'], [local.id, 'proche'], [anywhere.id, 'sans ville'], [remote.id, 'loin']]);
  const nearby = async who => (await must('GET', '/job-requests/nearby', who.token)).filter(j => ours.has(j.id)).map(j => ours.get(j.id));

  same('plombier du gouvernorat', await nearby(near), ['urgente', 'sans ville', 'proche']);
  same('plombier d’ailleurs', await nearby(distant), ['loin', 'sans ville']);
  same('électricien : rien', await nearby(electrician), []);
  same('client : refusé', (await call('GET', '/job-requests/nearby', client.token)).status, 403);
  same('visiteur : refusé', (await call('GET', '/job-requests/nearby')).status, 401);

  await must('POST', `/job-requests/${local.id}/respond`, near.token, { message: 'Bonjour, je suis disponible.' });
  same('demande déjà répondue : retirée', await nearby(near), ['urgente', 'sans ville']);
  await must('POST', `/job-requests/${urgent.id}/close`, client.token, {});
  same('demande clôturée : retirée', await nearby(near), ['sans ville']);
  await must('POST', `/users/${client.id}/block`, near.token, {});
  same('client bloqué : rien', await nearby(near), []);
} finally {
  await api.stop();
}

console.log(`[fil] ${ok} contrôles réussis, ${problems.length} problème(s)`);
problems.forEach(p => console.log('  ! ' + p));
process.exit(problems.length ? 1 : 0);
