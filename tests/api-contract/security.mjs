// Contrôle de sécurité : droits d'accès, comptes suspendus, limites de requêtes et réglages de production.
//
//   node security.mjs [chemin\YedPro.Api.dll]
//
// À lancer après contract.mjs sur la même DLL (même port, même base de test) : le scénario y a laissé des
// conversations, devis, rendez-vous et pièces que des comptes étrangers essaient ici d'atteindre.
import { spawn, execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { httpRequest } from './http.mjs';
import { startApi, DEFAULT_URL, DEFAULT_DLL, CONTRACT_CONNECTION } from './start-api.mjs';

const dll = resolve(process.argv[2] || DEFAULT_DLL);
const db = /Database=([^;]+)/.exec(CONTRACT_CONNECTION)[1];
const sql = q => execFileSync('sqlcmd', ['-S', 'localhost', '-d', db, '-E', '-C', '-W', '-h', '-1', '-Q', 'set nocount on; ' + q], { encoding: 'utf8' })
  .split(/\r?\n/).map(s => s.trim()).filter(Boolean);
let ok = 0; const problems = [];
const check = (label, good, detail = '') => { if (good) ok++; else problems.push(`${label} ${detail}`); };
const call = (method, path, token, json) => httpRequest(DEFAULT_URL, method, path, {
  headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(json !== undefined && { 'Content-Type': 'application/json' }) },
  body: json === undefined ? undefined : Buffer.from(JSON.stringify(json)), timeoutMs: 20_000
});
const login = async (email, password = 'Test#2026') => {
  const r = await call('POST', '/auth/login', null, { email, password });
  if (r.status !== 200) throw new Error(`Connexion ${email} : ${r.status}`);
  return JSON.parse(r.body.toString());
};

const api = await startApi({ dll, limits: true });
try {
  const client = await login('client9990@demo.yedpro.tn'), artisan = await login('artisan5990@demo.yedpro.tn');
  const admin = await login('admin@yedpro.tn', 'Admin#2026');
  const one = q => sql(q)[0];
  const target = {
    conv: one("select top 1 Id from Conversations where Id in (select ConversationId from Quotes)"),
    quote: one("select top 1 Id from Quotes"),
    appt: one("select top 1 Id from Appointments where Status in (0,1)") ?? one('select top 1 Id from Appointments'),
    job: one("select top 1 Id from JobRequests order by CreatedAt desc"),
    post: one("select top 1 Id from Posts"), doc: one("select top 1 Id from VerificationDocuments"),
    before: one("select top 1 Id from PortfolioItems"), notif: one("select top 1 Id from Notifications"),
    user: one("select top 1 Id from AspNetUsers where Email='artisan10@demo.yedpro.tn'")
  };
  for (const [k, v] of Object.entries(target)) if (!v) throw new Error(`Aucune donnée « ${k} » : lancez d'abord contract.mjs.`);

  // 1. Données d'autrui : jamais de réponse 2xx.
  const line = { label: 'x', quantity: 1, unitPrice: 1, unit: 'u' };
  const foreign = [
    ['GET', `/conversations/${target.conv}/messages`], ['POST', `/conversations/${target.conv}/messages`, { body: 'intrus' }],
    ['GET', `/conversations/${target.conv}/quotes`], ['POST', `/conversations/${target.conv}/quotes`, { title: 'Intrus', lines: [line], vatRate: 19, validDays: 15, depositPercent: 0 }],
    ['GET', `/quotes/${target.quote}`], ['PUT', `/quotes/${target.quote}`, { accept: true }], ['PUT', `/quotes/${target.quote}/progress`, { status: 3 }],
    ...['confirm', 'decline', 'cancel'].map(a => ['POST', `/appointments/${target.appt}/${a}`]),
    ['POST', `/job-requests/${target.job}/close`], ['POST', `/job-requests/${target.job}/reopen`],
    ['DELETE', `/posts/${target.post}`], ['GET', `/verification/documents/${target.doc}/file`], ['DELETE', `/verification/documents/${target.doc}`],
    ['DELETE', `/artisans/me/before-after/${target.before}`], ['POST', `/notifications/${target.notif}/read`],
    ['PUT', `/artisans/${target.user}`, { bio: 'intrus', yearsExperience: 1, cityId: 1, availability: 0, tradeIds: [1] }]
  ];
  const adminOnly = [
    ['GET', '/admin/stats'], ['GET', '/admin/users'], ['GET', '/admin/reports'], ['GET', '/admin/verifications'], ['GET', '/admin/artisans/pending'],
    ['GET', '/admin/reviews/reported'], ['POST', `/admin/users/${target.user}/suspend`, { reason: 'x' }], ['POST', `/admin/users/${target.user}/reactivate`],
    ['POST', `/admin/artisans/${target.user}/verify`], ['POST', `/admin/artisans/${target.user}/reject`, { note: 'x' }]
  ];
  for (const [who, tok] of [['client', client.token], ['artisan', artisan.token], ['anonyme', null]])
    for (const [m, p, j] of [...foreign, ...adminOnly]) {
      const r = await call(m, p, tok, j);
      check(`${who} ${m} ${p}`, who === 'anonyme' ? r.status === 401 : [403, 404].includes(r.status), `→ ${r.status} ${r.body.toString().slice(0, 120)}`);
    }
  const reg = await call('POST', '/auth/register', null, { email: `pirate${Date.now()}@contrat.yedpro.test`, password: 'Pirate#2026', fullName: 'Pirate', roles: ['Admin', 'Client'] });
  check('inscription comme admin ignorée', reg.status === 200 && !JSON.parse(reg.body.toString()).roles.includes('Admin'), reg.status);

  // 2. Suspension : effet immédiat sur une session ouverte, puis réactivation.
  check('session avant suspension', (await call('GET', '/notifications', client.token)).status === 200);
  check('suspension', (await call('POST', `/admin/users/${client.userId}/suspend`, admin.token, { reason: 'Contrôle' })).status === 204);
  check('session d’un compte suspendu', (await call('GET', '/notifications', client.token)).status === 401);
  const list = JSON.parse((await call('GET', `/admin/users?q=client9990@&suspended=true`, admin.token)).body.toString());
  check('motif et auteur visibles', list.total === 1 && list.items[0].suspensionReason === 'Contrôle' && !!list.items[0].suspendedByName, JSON.stringify(list));
  check('réactivation', (await call('POST', `/admin/users/${client.userId}/reactivate`, admin.token)).status === 204);
  check('session après réactivation', (await call('GET', '/notifications', client.token)).status === 200);
  await call('POST', `/admin/users/${target.user}/suspend`, admin.token, { reason: 'Contrôle' });
  const name = one(`select FullName from AspNetUsers where Id='${target.user}'`);
  const found = JSON.parse((await call('GET', `/artisans?take=500&q=${encodeURIComponent(name)}`)).body.toString());
  check('artisan suspendu absent de la recherche', found.length < 500 && !found.some(a => a.userId === target.user.toLowerCase()));
  await call('POST', `/admin/users/${target.user}/reactivate`, admin.token);

  // 3. Limites : le premier refus arrive au bon moment, avec Retry-After.
  const burst = async (label, n, max, send) => {
    const rs = await Promise.all(Array.from({ length: n }, send));
    const refused = rs.filter(r => r.status === 429);
    check(`${label} : limite`, refused.length === n - max, `→ ${refused.length} refus sur ${n}, attendu ${n - max}`);
    check(`${label} : Retry-After et message`, !!refused[0]?.headers['retry-after'] && refused[0].body.toString().startsWith('Trop de tentatives'));
  };
  const started = await call('POST', '/conversations', client.token, { artisanId: target.user });
  check('conversation ouverte', started.status === 200, `→ ${started.status}`);
  const mine = started.status === 200 ? JSON.parse(started.body.toString()) : { id: target.conv };
  await burst('messages', 65, 58, () => call('POST', `/conversations/${mine.id}/messages`, client.token, { body: 'test' }));
  await burst('connexions', 40, 27, () => call('POST', '/auth/login', null, { email: 'inconnu@contrat.yedpro.test', password: 'x' }));
} finally { await api.stop(); }

// 4. Production : refus de démarrer avec des réglages dangereux.
const boot = env => new Promise(done => {
  const p = spawn('dotnet', [dll, 'migrate'], { cwd: dirname(dll), windowsHide: true, env: { ...process.env, ASPNETCORE_ENVIRONMENT: 'Production', ConnectionStrings__Default: CONTRACT_CONNECTION, ...env } });
  let out = ''; p.stdout.on('data', d => out += d); p.stderr.on('data', d => out += d);
  const timer = setTimeout(() => p.kill(), 40_000);
  p.on('exit', code => { clearTimeout(timer); done({ code, out }); });
});
const key = 'k'.repeat(40);
const [noKey, shortKey, publicPwd, oldAdmin] = await Promise.all([
  boot({}), boot({ Jwt__Key: 'courte' }), boot({ Jwt__Key: key, Admin__Password: 'Admin#2026' }), boot({ Jwt__Key: key, Admin__Password: 'Autre#Mot2passe' })
]);
check('production sans clé', noKey.code !== 0 && noKey.out.includes('Jwt__Key'), noKey.out.slice(0, 200));
check('production avec clé courte', shortKey.code !== 0 && shortKey.out.includes('trop courte'), shortKey.out.slice(0, 200));
check('production avec mot de passe public', publicPwd.code !== 0 && publicPwd.out.includes('mot de passe public'), publicPwd.out.slice(0, 200));
check('production avec admin de développement', oldAdmin.code !== 0 && oldAdmin.out.includes('encore le mot de passe public'), oldAdmin.out.slice(0, 200));

for (const p of problems) console.log('✗', p);
console.log(`[security] ${ok} contrôles réussis, ${problems.length} problème(s).`);
process.exit(problems.length ? 1 : 0);
