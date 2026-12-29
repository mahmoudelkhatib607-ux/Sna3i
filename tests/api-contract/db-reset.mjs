// Remet la base de test YedPro_Contract à neuf à partir d'une sauvegarde de la base de démo YedPro.
//
//   node db-reset.mjs            → restaure YedPro_Contract (crée la sauvegarde la première fois)
//   node db-reset.mjs --refresh  → refait la sauvegarde COPY_ONLY de YedPro avant de restaurer
//
// La base YedPro n'est jamais modifiée : on n'y fait qu'une sauvegarde COPY_ONLY (lecture seule,
// sans effet sur la chaîne de sauvegardes). Toutes les écritures vont dans YedPro_Contract.
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const SOURCE_DB = 'YedPro';
// Base de test (variable YEDPRO_CONTRACT_DB pour lancer plusieurs exécutions en parallèle, une base chacune).
export const CONTRACT_DB = process.env.YEDPRO_CONTRACT_DB || 'YedPro_Contract';
if (!/^YedPro_Contract\w*$/.test(CONTRACT_DB)) throw new Error('YEDPRO_CONTRACT_DB doit commencer par YedPro_Contract.');
const SERVER = process.env.YEDPRO_SQL_SERVER || 'localhost';
const BACKUP_NAME = 'YedPro_contract_seed.bak';
const DEFAULT_BACKUP_DIR = 'C:\\Program Files\\Microsoft SQL Server\\MSSQL17.MSSQLSERVER\\MSSQL\\Backup';
const DEFAULT_DATA_DIR = 'C:\\Program Files\\Microsoft SQL Server\\MSSQL17.MSSQLSERVER\\MSSQL\\DATA';

if (CONTRACT_DB.toLowerCase() === SOURCE_DB.toLowerCase()) throw new Error('La base de test ne peut pas être la base de démo.');

/** Exécute une requête T-SQL via sqlcmd (authentification Windows) et renvoie les lignes (séparateur « | »). */
function sql(query, { db = 'master', timeoutMs = 600_000 } = {}) {
  const r = spawnSync('sqlcmd', ['-S', SERVER, '-E', '-C', '-l', '30', '-I', '-b', '-d', db, '-W', '-h', '-1', '-s', '|',
    '-Q', 'SET NOCOUNT ON; ' + query], { encoding: 'utf8', timeout: timeoutMs, windowsHide: true });
  if (r.error) throw r.error;
  if (r.status !== 0) throw new Error(`sqlcmd a échoué (${r.status}) :\n${(r.stdout || '') + (r.stderr || '')}\nRequête : ${query}`);
  return r.stdout.split(/\r?\n/).map(l => l.trim()).filter(l => l && !/^\(\d+ rows? affected\)$/.test(l));
}

const lit = s => "N'" + String(s).replace(/'/g, "''") + "'";
const trimSlash = p => p.replace(/[\\/]+$/, '');

function paths() {
  const [row] = sql("SELECT CAST(SERVERPROPERTY('InstanceDefaultBackupPath') AS nvarchar(400)), CAST(SERVERPROPERTY('InstanceDefaultDataPath') AS nvarchar(400))");
  const [bp, dp] = (row || '').split('|');
  const backupDir = trimSlash(process.env.YEDPRO_SQL_BACKUP_DIR || (bp && bp !== 'NULL' ? bp : DEFAULT_BACKUP_DIR));
  const dataDir = trimSlash(process.env.YEDPRO_SQL_DATA_DIR || (dp && dp !== 'NULL' ? dp : DEFAULT_DATA_DIR));
  return { backupFile: `${backupDir}\\${BACKUP_NAME}`, dataDir };
}

const fileExists = f => sql(`SELECT file_exists FROM sys.dm_os_file_exists(${lit(f)})`)[0] === '1';

export function dbReset({ refresh = false, log = console.log } = {}) {
  const t0 = Date.now();
  const { backupFile, dataDir } = paths();

  if (refresh || !fileExists(backupFile)) {
    log(`[db-reset] Sauvegarde COPY_ONLY de ${SOURCE_DB} → ${backupFile}`);
    sql(`BACKUP DATABASE [${SOURCE_DB}] TO DISK = ${lit(backupFile)} WITH COPY_ONLY, INIT, FORMAT, COMPRESSION, CHECKSUM, NAME = N'YedPro - graine du test de contrat'`);
  } else {
    log(`[db-reset] Sauvegarde existante réutilisée : ${backupFile}`);
  }

  // Noms logiques des fichiers de la sauvegarde (données / journal).
  const files = sql(`RESTORE FILELISTONLY FROM DISK = ${lit(backupFile)}`).map(l => l.split('|'));
  const seen = { D: 0, L: 0 };
  const moves = files.map(([logical, , type]) => {
    const kind = type === 'L' ? 'L' : 'D';
    const i = seen[kind]++;
    const target = kind === 'L' ? `${dataDir}\\${CONTRACT_DB}_log${i ? '_' + i : ''}.ldf`
      : `${dataDir}\\${CONTRACT_DB}${i ? '_' + i : ''}.${i ? 'ndf' : 'mdf'}`;
    return `MOVE ${lit(logical)} TO ${lit(target)}`;
  });
  if (!moves.length) throw new Error('Sauvegarde vide ou illisible : ' + backupFile);

  log(`[db-reset] Restauration dans ${CONTRACT_DB}`);
  // Coupe les connexions restantes à la base de TEST uniquement (ex. API d'une exécution précédente)
  // puis la supprime (ses fichiers avec) avant de la recréer depuis la sauvegarde.
  sql(`IF DB_ID(${lit(CONTRACT_DB)}) IS NOT NULL BEGIN ALTER DATABASE [${CONTRACT_DB}] SET SINGLE_USER WITH ROLLBACK IMMEDIATE; DROP DATABASE [${CONTRACT_DB}]; END`);
  sql(`RESTORE DATABASE [${CONTRACT_DB}] FROM DISK = ${lit(backupFile)} WITH REPLACE, RECOVERY, ${moves.join(', ')}`);
  sql(`ALTER DATABASE [${CONTRACT_DB}] SET MULTI_USER; ALTER DATABASE [${CONTRACT_DB}] SET RECOVERY SIMPLE`);

  // Neutralisation des effets de bord hors contrat HTTP (dans la base de test seulement) :
  //  - rappels de rendez-vous : le service d'arrière-plan enverrait, selon l'heure de lancement,
  //    des notifications pendant le scénario → on les marque comme déjà envoyés ;
  //  - abonnements push : aucune notification ne doit partir vers un vrai service push.
  sql(`UPDATE Appointments SET Reminder24hSent = 1, Reminder1hSent = 1; DELETE FROM WebPushSubscriptions;`, { db: CONTRACT_DB });

  log(`[db-reset] ${CONTRACT_DB} prête en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
}

if (process.argv[1] && fileURLToPath(import.meta.url).toLowerCase() === process.argv[1].toLowerCase()) {
  try { dbReset({ refresh: process.argv.includes('--refresh') }); }
  catch (e) { console.error(e.message); process.exit(1); }
}
