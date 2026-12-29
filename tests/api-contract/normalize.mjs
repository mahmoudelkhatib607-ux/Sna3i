// Normalisation des réponses pour comparer deux exécutions.
// On ne masque QUE des valeurs qui changent d'une exécution à l'autre (prouvé par deux exécutions
// de la même version sur la même base) ; tout le reste (textes, nombres, ordre des listes,
// dates des données de démo, format des dates…) est comparé tel quel.
//
//  - GUID                                → #1, #2… (ordre de première apparition dans l'exécution)
//  - nom de fichier téléversé (32 hex)   → <fichier#1>… (le chemin /uploads/aaaa/mm/ et l'extension restent)
//  - date ISO produite pendant l'exécution (entre le démarrage de l'API et la fin du scénario)
//                                        → <date> (le suffixe Z / +hh:mm éventuel est conservé)
//    … la même + 24 h (expiration d'une story)      → <date+24h>
//    … la même + 7 jours (expiration du jeton JWT)  → <date+7j>
//  - jeton JWT                            → <jwt>
//  - traceId des ProblemDetails           → <traceId>
//  - clé publique VAPID (propre à chaque dossier App_Data) → <clé VAPID>
//  - port de l’API de test dans les URL absolues (https://localhost:7200…) → localhost:<port>
//    (plusieurs exécutions en parallèle utilisent chacune leur port)
//  - compte à rebours « Patientez N s » (renvoi de SMS)   → « Patientez <n> s »
//  - erreur 500 (page d'exception de développement)     → première ligne seulement (type + message)
//  - lat/lng d'une carte d'artisan créé par le scénario (décalage tiré de son GUID) → <décalage>

const GUID = /[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/g;
const UPLOAD = /\/uploads\/(\d{4})\/(\d{2})\/([0-9a-f]{32})(\.[A-Za-z0-9]+)/g;
const ISO = /(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(\.\d{1,7})?(Z|[+-]\d{2}:\d{2})?/g;
const JWT = /^eyJ[A-Za-z0-9_-]+\.eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/;
const TRACE = /^00-[0-9a-f]{32}-[0-9a-f]{16}-0[0-9a-f]$/;
const VAPID = /^B[A-Za-z0-9_-]{86}$/; // point P-256 non compressé (65 octets) en base64url
const COUNTDOWN = /Patientez \d+ s/g;
const LOCAL_PORT = /\/\/localhost:\d+\//g;

const HOUR = 3600_000;
const OFFSETS = [[0, '<date>'], [24 * HOUR, '<date+24h>'], [7 * 24 * HOUR, '<date+7j>']];
const MARGIN = 5_000;

export function createNormalizer({ windowStart, windowEnd, createdUserIds = [] }) {
  const created = new Set(createdUserIds.filter(Boolean).map(x => String(x).toLowerCase()));
  const guids = new Map();
  const files = new Map();
  const token = (map, key) => {
    if (!map.has(key)) map.set(key, map.size + 1);
    return map.get(key);
  };

  function date(match, day, time, frac = '', zone = '') {
    const t = Date.parse(`${day}T${time}${frac.slice(0, 4)}${zone && zone !== 'Z' ? zone : 'Z'}`);
    if (Number.isNaN(t)) return match;
    for (const [offset, label] of OFFSETS)
      if (t >= windowStart + offset - MARGIN && t <= windowEnd + offset + MARGIN) return label + zone;
    return match;
  }

  function string(s, key) {
    if (JWT.test(s)) return '<jwt>';
    if (TRACE.test(s)) return '<traceId>';
    if (key === 'publicKey' && VAPID.test(s)) return '<clé VAPID>';
    return s
      .replace(UPLOAD, (m, y, mo, hex, ext) => `/uploads/${y}/${mo}/<fichier#${token(files, hex)}>${ext}`)
      .replace(GUID, g => '#' + token(guids, g.toLowerCase()))
      .replace(ISO, date)
      .replace(COUNTDOWN, 'Patientez <n> s')
      .replace(LOCAL_PORT, '//localhost:<port>/');
  }

  function value(v, key) {
    if (typeof v === 'string') return string(v, key);
    if (Array.isArray(v)) return v.map(x => value(x, key));
    if (v && typeof v === 'object') {
      // Position « carte » d'un artisan créé par le scénario : décalage dérivé de son identifiant
      // (aléatoire à chaque exécution). Celles des artisans de démo restent comparées.
      const jitter = typeof v.userId === 'string' && created.has(v.userId.toLowerCase());
      const o = {};
      for (const [k, x] of Object.entries(v))
        o[k] = jitter && (k === 'lat' || k === 'lng') && typeof x === 'number' ? '<décalage>' : value(x, k);
      return o;
    }
    return v;
  }

  /** Corps d'une réponse : pour une erreur 500 (page d'exception de développement), seule la
   *  première ligne « Type: message » est gardée — la pile d'appels contient des numéros de
   *  lambdas compilées, les en-têtes de la requête (jeton) et des chemins de fichiers sources. */
  function body(status, kind, v) {
    if (status >= 500 && kind === 'text' && /^[\w.`]+(Exception|Error)\b/.test(v))
      return string(v.split(/\r?\n/)[0]) + '\n<pile d’appels masquée>';
    return value(v);
  }

  return { value, string, body, stats: () => ({ guids: guids.size, files: files.size }) };
}
