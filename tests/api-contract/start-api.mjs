// Lance une version compilée de l'API YedPro sur la base de test YedPro_Contract.
//
//   node start-api.mjs [chemin\YedPro.Api.dll]   → démarre, attend qu'elle réponde, Ctrl+C pour l'arrêter
//
// En module : const api = await startApi({ dll }); … await api.stop();
// Seul le processus lancé ici est arrêté (jamais l'API de développement sur 7100).
import { spawn, spawnSync } from 'node:child_process';
import { createWriteStream, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { httpRequest } from './http.mjs';

// Version de référence : publiée dans out\baseline (dossier ignoré par git), ou variable YEDPRO_BASELINE_DLL.
export const DEFAULT_DLL = process.env.YEDPRO_BASELINE_DLL
  || resolve(dirname(fileURLToPath(import.meta.url)), "out", "baseline", "YedPro.Api.dll");
// Port et base de test réglables (YEDPRO_CONTRACT_PORT, YEDPRO_CONTRACT_DB) pour des exécutions en parallèle.
export const DEFAULT_URL = `https://localhost:${process.env.YEDPRO_CONTRACT_PORT || 7200}`;
const CONTRACT_DB = process.env.YEDPRO_CONTRACT_DB || 'YedPro_Contract';
export const CONTRACT_CONNECTION =
  `Server=localhost;Database=${CONTRACT_DB};Trusted_Connection=True;TrustServerCertificate=True;`;

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function answers(url) {
  try { return (await httpRequest(url, 'GET', '/trades', { timeoutMs: 3000 })).status; }
  catch { return 0; }
}

export async function startApi({ dll = DEFAULT_DLL, url = DEFAULT_URL, logFile, timeoutMs = 180_000, limits = false, log = console.log } = {}) {
  dll = resolve(dll);
  if (!existsSync(dll)) throw new Error('DLL introuvable : ' + dll);
  if (await answers(url)) throw new Error(`Quelque chose répond déjà sur ${url} : arrêtez-le d'abord (ce script ne tue que ce qu'il lance).`);

  const cwd = dirname(dll);
  const env = {
    ...process.env,
    ASPNETCORE_ENVIRONMENT: 'Development',
    ASPNETCORE_URLS: url,
    ConnectionStrings__Default: CONTRACT_CONNECTION,
    App__FrontendIndex: resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', 'frontend', 'src', 'index.html'), // pages publiques sans le front
    RateLimits__Enabled: String(limits) // le scénario enchaîne ses appels bien plus vite qu'une personne
  };
  const out = logFile ? createWriteStream(logFile) : null;
  const child = spawn('dotnet', [dll], { cwd, env, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let exited = null;
  const exitPromise = new Promise(r => child.on('exit', (code, signal) => { exited = { code, signal }; r(exited); }));
  child.stdout.on('data', d => out?.write(d));
  child.stderr.on('data', d => out?.write(d));
  // Filet de sécurité : si le processus Node s'arrête, on arrête aussi l'API qu'il a lancée.
  const killOnExit = () => { if (!exited) try { child.kill(); } catch { /* déjà arrêtée */ } };
  process.on('exit', killOnExit);

  async function stop() {
    process.off('exit', killOnExit);
    if (!exited) {
      child.kill();
      const done = await Promise.race([exitPromise, sleep(10_000).then(() => null)]);
      if (!done && !exited) spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F'], { windowsHide: true });
      await Promise.race([exitPromise, sleep(5_000)]);
    }
    await new Promise(r => (out ? out.end(r) : r()));
    log(`[start-api] API arrêtée (pid ${child.pid}).`);
  }

  log(`[start-api] dotnet ${dll}  (pid ${child.pid}, ${url}, base ${CONTRACT_DB})`);
  const t0 = Date.now();
  while (true) {
    if (exited) { await stop(); throw new Error(`L'API s'est arrêtée au démarrage (code ${exited.code}). Voir ${logFile || 'la sortie'}.`); }
    if ((await answers(url)) === 200) break;
    if (Date.now() - t0 > timeoutMs) { await stop(); throw new Error(`L'API ne répond pas après ${timeoutMs / 1000} s.`); }
    await sleep(500);
  }
  log(`[start-api] API prête en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  return { url, pid: child.pid, dir: cwd, dll, stop };
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === resolve(process.argv[1]).toLowerCase()) {
  const api = await startApi({ dll: process.argv[2] || DEFAULT_DLL, logFile: process.argv[3] }).catch(e => { console.error(e.message); process.exit(1); });
  console.log('Ctrl+C pour arrêter.');
  let stopping = false;
  const quit = async () => { if (stopping) return; stopping = true; await api.stop(); process.exit(0); };
  process.on('SIGINT', quit);
  process.on('SIGTERM', quit);
}
