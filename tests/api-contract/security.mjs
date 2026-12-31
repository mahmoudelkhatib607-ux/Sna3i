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
const sql = q => execFileSync('sqlcmd', ['-S', 'localhost', '-d', db, '-E', '-C', '-l', '30', '-W', '-I', '-h', '-1', '-Q', 'set nocount on; ' + q], { encoding: 'utf8' })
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
  // Conversations d'autres personnes (celles que ce contrôle crée plus bas ne comptent pas, s'il est relancé).
  const others = `ClientId<>'${client.userId}' and ArtisanId<>'${artisan.userId}'`;
  const target = {
    conv: one(`select top 1 Id from Conversations where Id in (select ConversationId from Quotes) and ${others}`),
    quote: one(`select top 1 Id from Quotes where ConversationId in (select Id from Conversations where ${others})`),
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
    ['PUT', `/quotes/${target.quote}/content`, { title: 'Intrus', lines: [line], vatRate: 19, validDays: 15, depositPercent: 0 }],
    ['POST', `/quotes/${target.quote}/cancel`], ['GET', `/quotes/${target.quote}/revisions`],
    ...['confirm', 'decline', 'cancel'].map(a => ['POST', `/appointments/${target.appt}/${a}`]),
    ['POST', `/job-requests/${target.job}/close`], ['POST', `/job-requests/${target.job}/reopen`],
    ['DELETE', `/posts/${target.post}`], ['GET', `/verification/documents/${target.doc}/file`], ['DELETE', `/verification/documents/${target.doc}`],
    ['DELETE', `/artisans/me/before-after/${target.before}`], ['POST', `/notifications/${target.notif}/read`],
    ['PUT', `/artisans/${target.user}`, { bio: 'intrus', yearsExperience: 1, cityId: 1, availability: 0, tradeIds: [1] }]
  ];
  const adminOnly = [
    ['GET', '/admin/stats'], ['GET', '/admin/dashboard'], ['GET', '/admin/listings'], ['GET', '/admin/actions'], ['GET', `/admin/users/${target.user}`],
    ['POST', `/admin/users/${target.user}/warn`, { reason: 'x' }], ['POST', `/admin/listings/${target.post}/withdraw`, { reason: 'x' }], ['POST', `/admin/listings/${target.post}/restore`],
    ['GET', '/admin/users'], ['GET', '/admin/reports'], ['GET', '/admin/verifications'], ['GET', '/admin/artisans/pending'],
    ['GET', '/admin/reviews/reported'], ['POST', `/admin/users/${target.user}/suspend`, { reason: 'x' }], ['POST', `/admin/users/${target.user}/reactivate`],
    ['POST', `/admin/artisans/${target.user}/verify`], ['POST', `/admin/artisans/${target.user}/reject`, { note: 'x' }],
    ['GET', '/admin/support'], ['POST', `/admin/support/${target.post}/reply`, { message: 'x' }], ['POST', `/admin/support/${target.post}/close`]
  ];
  // Refusé aussi à un modérateur.
  const administratorOnly = [
    ['GET', '/admin/actions'], ['GET', '/admin/users'], ['POST', `/admin/users/${target.user}/suspend`, { reason: 'x' }], ['POST', `/admin/users/${target.user}/reactivate`],
    ['GET', '/admin/broadcasts'], ['GET', '/admin/broadcasts/audience'], ['POST', '/admin/broadcasts', { title: 'x', body: 'x' }],
    ['GET', '/admin/trades'], ['POST', '/admin/trades', { name: 'Pirate' }], ['PUT', '/admin/trades/1', { name: 'Pirate' }], ['DELETE', '/admin/trades/1'],
    ['GET', '/admin/categories'], ['POST', '/admin/categories', { name: 'Pirate' }], ['PUT', '/admin/categories/1', { name: 'Pirate' }], ['DELETE', '/admin/categories/1'],
    ['GET', '/admin/team'], ['POST', '/admin/team', { email: 'client9990@demo.yedpro.tn', role: 'Admin' }], ['DELETE', `/admin/team/${admin.userId}`],
    ['GET', '/admin/words'], ['POST', '/admin/words', { text: 'pirate', kind: 0 }], ['DELETE', '/admin/words/1'],
    ['POST', `/admin/artisans/${target.user}/feature`, { days: 7 }], ['DELETE', `/admin/artisans/${target.user}/feature`],
    ['GET', '/admin/exports/users'], ['GET', '/admin/exports/quotes'], ['GET', '/admin/exports/listings']
  ];
  for (const [who, tok] of [['client', client.token], ['artisan', artisan.token], ['anonyme', null]])
    for (const [m, p, j] of [...foreign, ...adminOnly, ...administratorOnly]) {
      const r = await call(m, p, tok, j);
      check(`${who} ${m} ${p}`, who === 'anonyme' ? r.status === 401 : [403, 404].includes(r.status), `→ ${r.status} ${r.body.toString().slice(0, 120)}`);
    }
  // Modérateur : accès donné et retiré sans se reconnecter ; les contenus oui, les comptes et les réglages non.
  check('modérateur nommé', (await call('POST', '/admin/team', admin.token, { email: 'client9990@demo.yedpro.tn', role: 'Moderator' })).status === 204);
  for (const p of ['/admin/stats', '/admin/dashboard', '/admin/reports', '/admin/listings', '/admin/support', '/admin/verifications', `/admin/users/${target.user}`])
    check(`modérateur GET ${p}`, (await call('GET', p, client.token)).status === 200);
  for (const [m, p, j] of administratorOnly) {
    const r = await call(m, p, client.token, j);
    check(`modérateur ${m} ${p}`, r.status === 403, `→ ${r.status}`);
  }
  await call('POST', '/reports', artisan.token, { targetType: 1, targetId: target.user, reason: 'Contrôle' });
  const rep = JSON.parse((await call('GET', '/admin/reports', client.token)).body.toString()).find(x => x.targetId === target.user.toLowerCase());
  check('modérateur : suspendre par un signalement', (await call('POST', `/admin/reports/${rep?.id}/resolve`, client.token, { action: 'suspend' })).status === 403, rep?.id);
  check('modérateur : classer un signalement', (await call('POST', `/admin/reports/${rep?.id}/resolve`, client.token, { action: 'dismiss' })).status === 204);
  check('modérateur : pas suspendu', (await call('POST', `/admin/users/${client.userId}/suspend`, admin.token, { reason: 'x' })).status === 400);
  check('accès retiré', (await call('DELETE', `/admin/team/${client.userId}`, admin.token)).status === 204);
  check('ancien modérateur', (await call('GET', '/admin/reports', client.token)).status === 403);

  // Suspension limitée : la date de fin est dite, et l'accès revient tout seul.
  await call('POST', `/admin/users/${client.userId}/suspend`, admin.token, { reason: 'Contrôle', days: 1 });
  const refusedLogin = await call('POST', '/auth/login', null, { email: 'client9990@demo.yedpro.tn', password: 'Test#2026' });
  check('suspension limitée : date dite', refusedLogin.status === 403 && /suspendu jusqu'au \d\d\/\d\d/.test(refusedLogin.body.toString()), refusedLogin.body.toString());
  sql(`update AspNetUsers set LockoutEnd=dateadd(minute,-1,sysdatetimeoffset()), SuspendedUntil=dateadd(minute,-1,sysdatetimeoffset()) where Id='${client.userId}'`);
  sql(`update Suspensions set EndsAt=dateadd(minute,-1,sysutcdatetime()) where UserId='${client.userId}' and LiftedAt is null`);
  check('suspension finie : connexion', (await call('POST', '/auth/login', null, { email: 'client9990@demo.yedpro.tn', password: 'Test#2026' })).status === 200);
  check('suspension finie : session', (await call('GET', '/notifications', client.token)).status === 200);

  const reg = await call('POST', '/auth/register', null, { email: `pirate${Date.now()}@contrat.yedpro.test`, password: 'Pirate#2026', fullName: 'Pirate', roles: ['Admin', 'Client'] });
  check('inscription comme admin ignorée', reg.status === 200 && !JSON.parse(reg.body.toString()).roles.includes('Admin'), reg.status);

  // Client et artisan au même instant : jamais un devis accepté dont le contenu a changé après coup.
  const conv = JSON.parse((await call('POST', '/conversations', client.token, { artisanId: artisan.userId })).body.toString());
  const draft = { title: 'Course', lines: [{ label: 'Pose', quantity: 1, unitPrice: 100 }], vatRate: 0, validDays: 15, depositPercent: 0 };
  let accepted = 0, revised = 0;
  for (let i = 0; i < 10; i++) {
    const q = JSON.parse((await call('POST', `/conversations/${conv.id}/quotes`, artisan.token, draft)).body.toString());
    const [yes, change] = await Promise.all([
      new Promise(r => setTimeout(r, i * 3)).then(() => call('PUT', `/quotes/${q.id}`, client.token, { accept: true, version: 1 })), // de plus en plus tard : chacun gagne parfois
      call('PUT', `/quotes/${q.id}/content`, artisan.token, { ...draft, lines: [{ label: 'Pose', quantity: 1, unitPrice: 999 }] })
    ]);
    const now = JSON.parse((await call('GET', `/quotes/${q.id}`, client.token)).body.toString()).quote;
    const okYes = yes.status === 204 && [400, 409].includes(change.status) && now.status === 1 && now.total === 100 && now.version === 1;
    const okChange = change.status === 200 && yes.status === 409 && now.status === 0 && now.total === 999 && now.version === 2;
    if (okYes) accepted++; if (okChange) revised++;
    check(`réponse et modification simultanées n° ${i + 1}`, okYes || okChange, `→ ${yes.status}/${change.status} ${JSON.stringify([now.status, now.total, now.version])}`);
  }
  console.log(`[security] simultanés : ${accepted} acceptations, ${revised} modifications l'ont emporté`);

  // Pages publiques : pas de coordonnées, texte des utilisateurs inoffensif, compte suspendu invisible.
  const page = async id => { const r = await call('GET', `/site/artisans/${id}`); return { status: r.status, html: r.body.toString() }; };
  const nasty = '</script><script>alert(1)</script>"><img src=x onerror=alert(2)>';
  sql(`update ArtisanProfiles set Bio=N'${nasty.replaceAll('"', "'+char(34)+'")}' where UserId='${artisan.userId}'`);
  const pub = await page(artisan.userId);
  check('page publique', pub.status === 200 && pub.html.includes('og:title') && pub.html.includes('application/ld+json'), pub.status);
  check('texte échappé', !pub.html.includes('<script>alert') && !pub.html.includes('<img src=x'), pub.html.slice(0, 200));
  check('sans coordonnées', !/@demo\.yedpro\.tn|\+216/.test(pub.html));
  await call('POST', `/admin/users/${artisan.userId}/suspend`, admin.token, { reason: 'Contrôle' });
  check('artisan suspendu : page introuvable', (await page(artisan.userId)).status === 404);
  await call('POST', `/admin/users/${artisan.userId}/reactivate`, admin.token);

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
  await burst('messages', 65, 57, () => call('POST', `/conversations/${mine.id}/messages`, client.token, { body: 'test' }));
  await burst('connexions', 40, 25, () => call('POST', '/auth/login', null, { email: 'inconnu@contrat.yedpro.test', password: 'x' }));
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
