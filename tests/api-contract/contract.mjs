// Test de contrat en une commande : base restaurée à neuf → API lancée → scénario → arrêt.
//
//   node contract.mjs [chemin\YedPro.Api.dll] [fichier de sortie]
//
// Par défaut : la version de référence (baseline) et out\contract-<horodatage>.json.
// Le journal de l'API est écrit à côté du fichier de sortie (<sortie>.api.log).
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbReset } from './db-reset.mjs';
import { DEFAULT_DLL, startApi } from './start-api.mjs';
import { runScenario } from './run.mjs';

const here = dirname(fileURLToPath(import.meta.url));

export async function contract({ dll = DEFAULT_DLL, out } = {}) {
  dll = resolve(dll);
  out = resolve(out || join(here, 'out', `contract-${new Date().toISOString().replace(/[:.]/g, '-')}.json`));
  mkdirSync(dirname(out), { recursive: true });
  const logFile = out.replace(/\.json$/i, '') + '.api.log';
  const t0 = Date.now();

  dbReset();
  const windowStart = Date.now(); // tout ce qui est daté après cet instant a été produit par cette exécution
  const api = await startApi({ dll, logFile });
  const onInterrupt = async () => { await api.stop(); process.exit(130); }; // Ctrl+C : on arrête quand même l'API lancée
  process.once('SIGINT', onInterrupt);
  let result;
  try {
    result = await runScenario({ api: api.url, out, apiDir: api.dir, windowStart });
  } finally {
    process.off('SIGINT', onInterrupt);
    await api.stop();
  }

  // Aucune requête sortante (ex. notification push vers FCM) ne doit être partie de l'API.
  const outgoing = readFileSync(logFile, 'utf8').split(/\r?\n/).filter(l => /Start processing HTTP request|Sending HTTP request/.test(l));
  console.log(`[contract] Requêtes HTTP sortantes de l'API : ${outgoing.length}`);
  outgoing.slice(0, 5).forEach(l => console.log('  ' + l.trim()));
  console.log(`[contract] Terminé en ${((Date.now() - t0) / 1000).toFixed(1)} s → ${out}`);
  return { result, out, outgoing: outgoing.length };
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === resolve(process.argv[1]).toLowerCase()) {
  contract({ dll: process.argv[2] || DEFAULT_DLL, out: process.argv[3] })
    .then(({ result, outgoing }) => {
      const m = result.meta;
      process.exit(m.uncovered.length || m.unexpectedStatuses.length || outgoing ? 2 : 0);
    })
    .catch(e => { console.error(e.stack || e.message); process.exit(1); });
}
