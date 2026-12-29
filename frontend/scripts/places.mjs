// Dictionnaires des lieux (gouvernorats et délégations), tirés de la même source que le serveur :
//   npm run i18n:places
// À relancer après toute correction de backend/YedPro.Application/Catalog/tunisia-places.json.
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dirname, '..');
const { governorates, places } = JSON.parse(readFileSync(join(root, '..', 'backend', 'YedPro.Application', 'Catalog', 'tunisia-places.json'), 'utf8'));
const names = new Map([...governorates, ...places].map(p => [p.name, p.ar]));
const quote = s => `'${s.replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`;
const lines = [...names].sort(([a], [b]) => a.localeCompare(b, 'fr')).map(([fr, ar]) => `  ${quote(fr)}: ${quote(ar)}`);
const file = `import type { Dict } from '../../core/i18n/i18n';

// Fichier généré par scripts/places.mjs : corriger tunisia-places.json, puis npm run i18n:places.
export default {
${lines.join(',\n')}
} satisfies Dict;
`;
for (const lang of ['ar', 'aeb']) writeFileSync(join(root, 'src', 'app', 'i18n', lang, 'places.ts'), file);
console.log(`${names.size} noms de lieux écrits (ar, aeb).`);
