// Contrôle des protections : pièces jointes, fichiers envoyés, mots de passe et sessions.
//
//   node protection.mjs [chemin\YedPro.Api.dll]
//
// À lancer après contract.mjs sur la même DLL (même port, même base de test). Les comptes utilisés sont créés ici.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { httpRequest, multipart } from './http.mjs';
import { startApi, DEFAULT_URL, DEFAULT_DLL } from './start-api.mjs';

const dll = resolve(process.argv[2] || DEFAULT_DLL);
const run = Date.now().toString(36);
const PASSWORD = 'Contrat#2026';
let ok = 0; const problems = [];
const check = (label, good, detail = '') => { if (good) ok++; else problems.push(`${label} ${detail}`); };

const call = async (method, path, token, json, form) => {
  const sent = form ? multipart(form) : null;
  const r = await httpRequest(DEFAULT_URL, method, path, {
    headers: { ...(token && { Authorization: `Bearer ${token}` }), ...(sent ? { 'Content-Type': sent.contentType } : json !== undefined && { 'Content-Type': 'application/json' }) },
    body: sent ? sent.body : json === undefined ? null : Buffer.from(JSON.stringify(json)), timeoutMs: 30_000
  });
  const text = r.body.toString();
  let body = text; try { body = JSON.parse(text); } catch { /* texte */ }
  return { ...r, text, json: body };
};
const status = async (label, expected, ...args) => {
  const r = await call(...args);
  check(label, r.status === expected, `→ ${r.status} ${r.text.slice(0, 120)}`);
  return r;
};
const register = async (name, role, password = PASSWORD) => {
  const email = `${name}-${run}@contrat.yedpro.test`;
  const r = await call('POST', '/auth/register', null, { email, password, fullName: 'Karim Test', roles: [role], tradeIds: [1], cityId: 1 });
  return { ...r.json, status: r.status, text: r.text, email };
};
const login = (email, password) => call('POST', '/auth/login', null, { email, password });
const upload = (token, name, type, data) => call('POST', '/media/upload', token, undefined, [{ name: 'files', filename: name, type, data }]);

// ---------- fichiers d'essai ----------
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYPj/HwADAgH/p9q7YQAAAABJRU5ErkJggg==', 'base64');
const u32 = n => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const SECRET = 'GPS36.8065N10.1815E';
/** Photo de téléphone : bloc d'informations avec orientation (6 = tournée) et position, puis l'image. */
const jpeg = () => {
  const tiff = Buffer.concat([Buffer.from('MM\0*'), u32(8), Buffer.from([0, 1, 1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6, 0, 0, 0, 0, 0, 0]), Buffer.from(SECRET)]);
  const exif = Buffer.concat([Buffer.from('Exif\0\0'), tiff]);
  const segment = (marker, data) => Buffer.concat([Buffer.from([0xff, marker, (data.length + 2) >> 8, (data.length + 2) & 255]), data]);
  return Buffer.concat([Buffer.from([0xff, 0xd8]), segment(0xe0, Buffer.from('JFIF\0\x01\x01\0\0\x01\0\x01\0\0')), segment(0xe1, exif), segment(0xfe, Buffer.from(SECRET)),
    segment(0xdb, Buffer.alloc(65, 1)), segment(0xda, Buffer.from([1, 1, 0, 0, 63, 0])), Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56]), Buffer.from([0xff, 0xd9]), Buffer.from(SECRET)]);
};
const pngWithText = () => Buffer.concat([PNG.subarray(0, 33), u32(SECRET.length), Buffer.from('tEXt' + SECRET), u32(0), PNG.subarray(33)]);
const box = (kind, data) => Buffer.concat([u32(data.length + 8), Buffer.from(kind), data]);
const mp4 = () => Buffer.concat([box('ftyp', Buffer.from('isom\0\0\0\0isom')), box('moov', Buffer.concat([box('mvhd', Buffer.alloc(100)), box('udta', box('\xa9xyz', Buffer.from(SECRET)))])), box('mdat', Buffer.from('image'))]);

const mailDir = join(dirname(dll), 'App_Data', 'mails');
const resetToken = async email => {
  await status('mot de passe oublié', 204, 'POST', '/auth/forgot-password', null, { email });
  const files = existsSync(mailDir) ? readdirSync(mailDir) : [];
  for (const f of files) {
    const raw = readFileSync(join(mailDir, f), 'utf8');
    if (!raw.includes(email)) continue;
    const cut = raw.search(/\r?\n\r?\n/);
    const body = /base64/i.test(raw.slice(0, cut)) ? Buffer.from(raw.slice(cut).replace(/\s+/g, ''), 'base64').toString() : raw.slice(cut).replace(/=\r?\n/g, '').replace(/=3D/g, '=');
    const token = /token=([\w-]+)/.exec(body)?.[1];
    if (token) return token;
  }
  return 'absent';
};

const api = await startApi({ dll });
try {
  const [client, artisan] = await Promise.all([register('client', 'Client'), register('artisan', 'Artisan')]);
  const conv = (await status('discussion', 200, 'POST', '/conversations', client.token, { artisanId: artisan.userId })).json.id;
  const send = (label, expected, body, attachmentUrl = null, attachmentType = null) =>
    status(`message : ${label}`, expected, 'POST', `/conversations/${conv}/messages`, client.token, { body, attachmentUrl, attachmentType });

  // 1. Fichiers envoyés : contenu réel, et informations cachées retirées.
  const saved = async (label, name, type, data, expectedExt) => {
    const r = await upload(client.token, name, type, data);
    const url = r.json?.urls?.[0];
    check(`fichier : ${label}`, r.status === 200 && url?.endsWith(expectedExt), `→ ${r.status} ${r.text.slice(0, 120)}`);
    return url ? { url, body: (await httpRequest(DEFAULT_URL, 'GET', new URL(url).pathname)).body } : { body: Buffer.alloc(0) };
  };
  const photo = await saved('photo de téléphone', 'IMG_1.jpg', 'image/jpeg', jpeg(), '.jpg');
  check('photo : position retirée', photo.body.length > 0 && !photo.body.includes(SECRET));
  check('photo : orientation gardée', photo.body.includes(Buffer.from([1, 0x12, 0, 3, 0, 0, 0, 1, 0, 6])));
  check('photo : image intacte', photo.body.includes(Buffer.from([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56, 0xff, 0xd9])));
  check('png : texte caché retiré, image intacte', (await saved('png', 'a.png', 'image/png', pngWithText(), '.png')).body.equals(PNG));
  const film = mp4(), cleaned = (await saved('vidéo', 'a.mp4', 'video/mp4', film, '.mp4')).body;
  check('vidéo : position retirée sans rien déplacer', cleaned.length === film.length && !cleaned.includes(SECRET) && cleaned.subarray(-5).toString() === 'image');
  await saved('png nommée .jpg', 'photo.jpg', 'image/jpeg', PNG, '.png');
  for (const [label, name, type, data] of [
    ['page web nommée .png', 'a.png', 'image/png', Buffer.from('<html><script>alert(1)</script></html>')],
    ['texte nommé .mp4', 'a.mp4', 'video/mp4', Buffer.from('bonjour tout le monde')],
    ['jpeg abîmé', 'a.jpg', 'image/jpeg', Buffer.from([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 0])]
  ]) check(`fichier refusé : ${label}`, (await upload(client.token, name, type, data)).status === 400);

  // 2. Messages : seulement des fichiers de YedPro, pas de script, pas de fausse carte, longueur limitée.
  for (const [label, url, type] of [
    ['script', "javascript:alert(1)", 'image'], ['script sans type', 'javascript:alert(1)', null], ['autre site', 'https://exemple.test/uploads/2026/12/espion.png', 'image'],
    ['fichier inventé', `${DEFAULT_URL}/uploads/2026/12/${'a'.repeat(32)}.png`, 'image'], ['chemin détourné', `${DEFAULT_URL}/uploads/2026/12/../../../appsettings.json`, 'image'],
    ['type inconnu', photo.url, 'html'], ['faux appel', 'audio|missed', 'call'], ['position piégée', 'javascript:alert(1),2', 'location'], ['position impossible', '95,10', 'location']
  ]) await send(label, 400, '', url, type);
  const own = await send('photo de YedPro', 200, '', photo.url, 'image');
  check('message : adresse gardée', own.json.attachmentUrl === photo.url, own.json.attachmentUrl);
  const foreignHost = await send('même fichier, autre nom de site', 200, '', photo.url.replace(/^https:\/\/[^/]+/, 'https://exemple.test'), 'image');
  check('message : adresse rétablie', foreignHost.json.attachmentUrl === photo.url, foreignHost.json.attachmentUrl);
  await send('position', 200, '', '36.806500,10.181500', 'location');
  await send('5 000 caractères', 200, 'x'.repeat(5000));
  await send('5 001 caractères', 400, 'x'.repeat(5001));
  await send('message géant', 413, 'x'.repeat(5e6));
  const read = await call('GET', `/conversations/${conv}/messages`, client.token);
  check('discussion légère', read.status === 200 && read.body.length < 20_000, `${read.body.length} octets`);

  // 3. Autres contenus : pas d'image d'un autre site.
  const spy = 'https://exemple.test/uploads/2026/12/espion.png';
  await status('story : autre site', 400, 'POST', '/stories', artisan.token, { mediaUrl: spy });
  await status('publication : autre site', 400, 'POST', '/posts', artisan.token, { description: 'x', tradeId: 1, cityId: 1, photoUrls: [spy] });
  await status('avant/après : autre site', 400, 'POST', '/artisans/me/before-after', artisan.token, { title: 'Cuisine', beforeUrl: spy, afterUrl: photo.url });
  await status('demande : autre site', 400, 'POST', '/job-requests', client.token, { tradeId: 1, cityId: 1, title: 'Fuite en cuisine', description: 'Fuite sous évier à réparer.', photoUrls: [spy] });
  await status('publication : texte trop long', 400, 'POST', '/posts', artisan.token, { description: 'x'.repeat(5001), tradeId: 1, cityId: 1 });

  // 4. Mots de passe faciles à deviner.
  for (const weak of ['Aaaa11', 'Aaaa1111', 'Azerty123!', 'P@ssw0rd1', 'Tunisie2026', 'YedPro#2026'])
    check(`mot de passe refusé : ${weak}`, (await register(`faible${weak.length}`, 'Client', weak)).status === 400);

  // 5. Nouveau mot de passe : la session volée s'arrête, le temps réel aussi.
  const other = await login(client.email, PASSWORD);
  const hub = async (method, query, body) => httpRequest(DEFAULT_URL, method, `/hubs/notifications${query}`, { headers: { Authorization: `Bearer ${other.json.token}`, 'Content-Type': 'text/plain' }, body, timeoutMs: 60_000 });
  const { connectionToken } = JSON.parse((await hub('POST', '/negotiate?negotiateVersion=1')).body.toString());
  await hub('GET', `?id=${connectionToken}`);
  await hub('POST', `?id=${connectionToken}`, Buffer.from('{"protocol":"json","version":1}\x1e'));
  await hub('GET', `?id=${connectionToken}`);
  let closedAfter = null;
  const started = Date.now();
  const waiting = hub('GET', `?id=${connectionToken}`).then(r => { closedAfter = { status: r.status, ms: Date.now() - started }; });
  check('session ouverte', (await call('GET', '/notifications', other.json.token)).status === 200);
  const token = await resetToken(client.email);
  check('temps réel encore ouvert', closedAfter === null);
  await status('mot de passe facile refusé', 400, 'POST', '/auth/reset-password', null, { email: client.email, token, newPassword: 'Bonjour2026' });
  await status('session avant', 200, 'GET', '/notifications', client.token);
  await status('nouveau mot de passe', 204, 'POST', '/auth/reset-password', null, { email: client.email, token, newPassword: 'Nouveau#2027' });
  await Promise.race([waiting, new Promise(r => setTimeout(r, 5000))]);
  check('temps réel coupé', closedAfter !== null && closedAfter.ms < 20_000, JSON.stringify(closedAfter));
  await status('ancienne session', 401, 'GET', '/notifications', client.token);
  await status('autre appareil', 401, 'GET', '/notifications', other.json.token);
  const again = await login(client.email, 'Nouveau#2027');
  check('nouvelle connexion', again.status === 200 && (await call('GET', '/notifications', again.json.token)).status === 200);
  await status('les autres comptes restent connectés', 200, 'GET', '/notifications', artisan.token);

  // 6. Règles données au navigateur.
  const headers = (await call('GET', '/trades')).headers;
  check('pas d’affichage dans un cadre', headers['x-frame-options'] === 'DENY' && headers['permissions-policy']?.includes('camera=(self)'));
} finally { await api.stop(); }

for (const p of problems) console.log('✗', p);
console.log(`[protection] ${ok} contrôles réussis, ${problems.length} problème(s).`);
process.exit(problems.length ? 1 : 0);
