// Compare deux résultats du test de contrat, étape par étape.
//
//   node compare.mjs <référence.json> <nouveau.json> [--max 30] [--strict-tokens]
//
// Affiche pour chaque étape différente : libellé, statut, chemin, type de contenu et différences du
// corps (chemin JSON : ancienne valeur ⇒ nouvelle valeur). Code de sortie 1 s'il y a une différence.
//
// Jetons #n (GUID) et <fichier#n> : leur numéro dépend de l'ordre de première apparition. Pour qu'un
// GUID en plus ou en moins au début ne décale pas tous les numéros suivants (et noie la vraie
// différence), la comparaison accepte une renumérotation à condition qu'elle soit cohérente sur toute
// l'exécution (correspondance un-pour-un) : si la référence désigne la même entité à deux endroits, la
// nouvelle version doit aussi désigner une même entité aux deux endroits. --strict-tokens compare les
// numéros tels quels.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const show = v => {
  if (v === undefined) return '(absent)';
  const s = JSON.stringify(v);
  return s.length > 160 ? s.slice(0, 157) + '…' : s;
};

const TOKEN = /(<fichier#\d+>|#\d+(?![0-9A-Za-z]))/;

/** Égalité de chaînes « aux jetons près », avec une correspondance un-pour-un mémorisée entre a et b. */
export function createTokenMatcher({ strict = false } = {}) {
  const ab = new Map(), ba = new Map();
  return function same(a, b) {
    if (strict) return a === b;
    const pa = a.split(TOKEN), pb = b.split(TOKEN);
    if (pa.length !== pb.length) return false;
    const pairs = [];
    for (let i = 0; i < pa.length; i++) {
      if (i % 2 === 0) { if (pa[i] !== pb[i]) return false; continue; }
      const x = pa[i], y = pb[i];
      if (x.startsWith('<') !== y.startsWith('<')) return false;
      const mx = ab.get(x) ?? pairs.find(p => p[0] === x)?.[1];
      const my = ba.get(y) ?? pairs.find(p => p[1] === y)?.[0];
      if (mx === undefined && my === undefined) pairs.push([x, y]);
      else if (mx !== y || my !== x) return false;
    }
    for (const [x, y] of pairs) { ab.set(x, y); ba.set(y, x); }
    return true;
  };
}

/** Différences entre deux valeurs JSON : [{ path, a, b }]. L'ordre des tableaux compte. */
export function diffJson(a, b, same, path = '$', out = []) {
  if (typeof a === 'string' && typeof b === 'string') {
    if (!same(a, b)) out.push({ path, a, b });
    return out;
  }
  if (a === b) return out;
  const ta = Array.isArray(a) ? 'array' : a === null ? 'null' : typeof a;
  const tb = Array.isArray(b) ? 'array' : b === null ? 'null' : typeof b;
  if (ta !== tb || (ta !== 'object' && ta !== 'array')) { out.push({ path, a, b }); return out; }
  if (ta === 'array') {
    if (a.length !== b.length) out.push({ path: `${path}.length`, a: a.length, b: b.length });
    for (let i = 0; i < Math.max(a.length, b.length); i++) diffJson(a[i], b[i], same, `${path}[${i}]`, out);
    return out;
  }
  const keysA = Object.keys(a), keysB = Object.keys(b);
  for (const k of new Set([...keysA, ...keysB])) diffJson(a[k], b[k], same, `${path}.${k}`, out);
  // Mêmes propriétés dans un autre ordre : le JSON produit n'est plus identique.
  const common = keysA.filter(k => k in b), commonB = keysB.filter(k => k in a);
  if (common.join('\u0000') !== commonB.join('\u0000')) out.push({ path: `${path} (ordre des propriétés)`, a: common, b: commonB });
  return out;
}

const LABELS = { step: 'libellé', method: 'méthode', path: 'chemin', status: 'statut', contentType: 'type', kind: 'nature du corps' };

export function compareRuns(A, B, { max = 30, strict = false, log = console.log } = {}) {
  const sa = A.steps, sb = B.steps;
  const same = createTokenMatcher({ strict });
  let differing = 0;
  if (sa.length !== sb.length) log(`Nombre d'étapes : ${sa.length} ⇒ ${sb.length}`);
  for (let i = 0; i < Math.max(sa.length, sb.length); i++) {
    const a = sa[i], b = sb[i];
    const lines = [];
    if (!a || !b) lines.push(a ? '    étape absente du second résultat' : '    étape absente du premier résultat');
    else {
      for (const f of Object.keys(LABELS)) {
        const eq = typeof a[f] === 'string' && typeof b[f] === 'string' ? same(a[f], b[f]) : a[f] === b[f];
        if (!eq) lines.push(`    ${LABELS[f]} : ${show(a[f])} ⇒ ${show(b[f])}`);
      }
      const d = diffJson(a.body, b.body, same, 'corps');
      d.slice(0, max).forEach(x => lines.push(`    ${x.path} : ${show(x.a)} ⇒ ${show(x.b)}`));
      if (d.length > max) lines.push(`    … et ${d.length - max} autre(s) différence(s) dans le corps`);
    }
    if (lines.length) {
      differing++;
      const ref = a || b;
      log(`✗ étape ${ref.n} « ${ref.step} » ${ref.method} ${ref.path}` + (a && b && a.status === b.status ? ` [${a.status}]` : ''));
      lines.forEach(l => log(l));
    }
  }
  log(differing
    ? `\n${differing} étape(s) différente(s) sur ${Math.max(sa.length, sb.length)}.`
    : `Aucune différence : ${sa.length} étapes identiques (statuts, chemins, types et corps).`);
  return differing;
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === resolve(process.argv[1]).toLowerCase()) {
  const args = process.argv.slice(2);
  const strict = args.includes('--strict-tokens');
  const maxIdx = args.indexOf('--max');
  const max = maxIdx >= 0 ? Number(args[maxIdx + 1]) : 30;
  const files = args.filter((x, i) => !x.startsWith('--') && (maxIdx < 0 || i !== maxIdx + 1));
  if (files.length < 2) { console.error('Usage : node compare.mjs <référence.json> <nouveau.json> [--max 30] [--strict-tokens]'); process.exit(64); }
  const [A, B] = files.slice(0, 2).map(f => JSON.parse(readFileSync(resolve(f), 'utf8')));
  const day = m => `${m?.tunisDate ?? '?'} (Tunis) / ${m?.utcDate ?? '?'} (UTC)`;
  if (day(A.meta) !== day(B.meta))
    console.warn(`Attention : exécutions de jours différents — ${day(A.meta)} contre ${day(B.meta)}.\n`
      + 'Les valeurs qui dépendent du jour (créneaux, dates des rendez-vous, validité des devis, statistiques par jour, '
      + 'stories de démo expirées…) vont différer : régénérez la référence le jour même (voir README).\n');
  process.exit(compareRuns(A, B, { max, strict }) ? 1 : 0);
}
