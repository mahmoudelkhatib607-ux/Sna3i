// Contrôle des traductions : npm run i18n:check [-- --unused] [-- --file=feed]
// - textes passés à t / tn / thtml (pipes ou fonctions) absents d'un dictionnaire (ar, aeb) ;
// - variables {nom} différentes entre le français et la traduction ;
// - avec --unused : clés de dictionnaire qui ne sont plus utilisées dans le code.
// Les appels dynamiques (t(variable), ex. messages d'erreur de l'API) ne peuvent pas être vérifiés ici.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(import.meta.url), '..', '..');
const app = join(root, 'src', 'app');
const args = process.argv.slice(2);
const showUnused = args.includes('--unused');
const only = args.find(a => a.startsWith('--file='))?.slice(7);

const walk = dir => readdirSync(dir).flatMap(f => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : p.endsWith('.ts') && !p.endsWith('.spec.ts') ? [p] : [];
});

const STR = String.raw`(['"\x60])((?:\\.|(?!\1)[^\\])*?)\1`;
const STR2 = STR.replaceAll('\\1', '\\3');
const unesc = s => s.replace(/\\(.)/g, '$1');
const patterns = [
  // 'texte' | t   /  'texte' | thtml
  { re: new RegExp(STR + String.raw`\s*\|\s*(?:t|thtml)\b(?!\w)`, 'g'), keys: m => [m[2]] },
  // t('texte') / thtml('texte')
  { re: new RegExp(String.raw`(?<![\w.$])(?:t|thtml)\(\s*` + STR, 'g'), keys: m => [m[2]] },
  // tn(n, 'un', 'plusieurs')
  { re: new RegExp(String.raw`(?<![\w.$])tn\([^,()]*(?:\([^()]*\)[^,()]*)*,\s*` + STR + String.raw`\s*,\s*` + STR2, 'g'), keys: m => [m[4]], plural: m => m[2] },
  // (cond ? 'texte A' : 'texte B') | t
  { re: new RegExp(String.raw`\(\s*[^()?]*(?:\([^()]*\)[^()?]*)*\?\s*` + STR + String.raw`\s*:\s*` + STR2 + String.raw`\s*\)\s*\|\s*(?:t|thtml)\b(?!\w)`, 'g'), keys: m => [m[2], m[4]] },
  // n | tn: 'un' : 'plusieurs'
  { re: new RegExp(String.raw`\|\s*tn\s*:\s*` + STR + String.raw`\s*:\s*` + STR2, 'g'), keys: m => [m[4]], plural: m => m[2] }
];

const used = new Map(); // clé -> fichiers
const singulars = new Map(); // forme plurielle -> forme singulière
for (const file of walk(app)) {
  if (file.includes(join('app', 'i18n')) || file.includes(join('core', 'i18n'))) continue;
  const src = readFileSync(file, 'utf8');
  for (const p of patterns) {
    for (const m of src.matchAll(p.re)) {
      if (m[1] === '`' && m[2].includes('${')) continue; // gabarit dynamique
      for (const k of p.keys(m).map(unesc)) {
        if (!used.has(k)) used.set(k, new Set());
        used.get(k).add(relative(app, file).replace(/\\/g, '/'));
        if (p.plural) singulars.set(k, unesc(p.plural(m)));
      }
    }
  }
}

function loadDict(lang) {
  const dir = join(app, 'i18n', lang);
  const out = {};
  for (const f of readdirSync(dir).filter(f => f.endsWith('.ts') && f !== 'index.ts')) {
    const src = readFileSync(join(dir, f), 'utf8')
      .replace(/^import .*$/gm, '')
      .replace(/export default/, 'return')
      .replace(/\}\s*satisfies\s+Dict\s*;?/, '}');
    let obj;
    try { obj = new Function(src)(); } catch (e) { console.error(`✗ ${lang}/${f} illisible : ${e.message}`); process.exitCode = 1; continue; }
    for (const [k, v] of Object.entries(obj)) out[k] = { v, file: f };
  }
  return out;
}

const vars = s => [...String(s).matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort().join(',');
let problems = 0;
for (const lang of ['ar', 'aeb']) {
  const dict = loadDict(lang);
  const missing = [], badVars = [];
  for (const [k, files] of used) {
    if (only && ![...files].some(f => f.includes(only))) continue;
    const e = dict[k];
    if (!e) { missing.push([k, files]); continue; }
    const forms = typeof e.v === 'string' ? [e.v] : Object.values(e.v);
    const expected = vars(k) || vars(singulars.get(k) ?? '');
    for (const f of forms) {
      // Une forme plurielle peut omettre {n} (« تعليق واحد ») mais pas inventer de variable.
      const got = vars(f).split(',').filter(Boolean);
      if (got.some(v => !expected.split(',').includes(v)) || (!singulars.has(k) && vars(f) !== expected))
        badVars.push([k, f]);
    }
  }
  if (missing.length) {
    console.log(`\n✗ ${lang} : ${missing.length} texte(s) sans traduction`);
    for (const [k, files] of missing) console.log(`   ${JSON.stringify(k)}   ← ${[...files].join(', ')}`);
  }
  if (badVars.length) {
    console.log(`\n✗ ${lang} : ${badVars.length} variable(s) incohérente(s)`);
    for (const [k, v] of badVars) console.log(`   ${JSON.stringify(k)} → ${JSON.stringify(v)}`);
  }
  problems += missing.length + badVars.length;
  if (showUnused) {
    // api.ts (messages de l'API traduits dynamiquement) et common.ts sont exclus.
    const unused = Object.entries(dict).filter(([k, e]) => !used.has(k) && e.file !== 'api.ts' && e.file !== 'common.ts');
    if (unused.length) {
      console.log(`\n• ${lang} : ${unused.length} clé(s) inutilisée(s) (hors api.ts / common.ts)`);
      for (const [k, e] of unused) console.log(`   ${e.file}: ${JSON.stringify(k)}`);
    }
  }
}
console.log(problems ? `\n${problems} problème(s).` : `\n✓ ${used.size} textes traduits en arabe et en derja.`);
if (problems) process.exitCode = 1;
