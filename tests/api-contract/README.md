# Test de contrat de l'API YedPro

Filet de non-régression pour la refactorisation du backend (DDD / Clean Architecture) : on rejoue
**le même scénario** sur l'ancienne et sur la nouvelle version de l'API, chacune sur une base
restaurée à neuf, et on vérifie que les réponses sont **identiques** (codes HTTP, types de contenu,
corps JSON ou texte, ordre des listes compris).

Le scénario (`run.mjs`, 590 étapes) appelle les **159 endpoints HTTP** au moins une fois, avec les cas
nominaux et les erreurs significatives (401, 403, 400 de validation, 404, 409, 429) : inscription,
conversation, messages, demande de travaux, devis (TVA, acceptation, travaux démarrés/terminés), avis,
agenda (disponibilités, créneaux, rendez-vous), publications, stories, abonnements, blocages, marketplace,
signalements, modération, administration (réglages, équipe, message à tous, exports), aide, vérification (SMS, pièces, badge), notifications, langue, push,
refus d'appel, mot de passe oublié. Les hubs SignalR ne sont pas couverts.

## Prérequis

- Node 22 ou plus (aucune dépendance npm), runtime .NET 8, certificat de développement HTTPS (`dotnet dev-certs https`).
- SQL Server local avec authentification Windows et `sqlcmd` dans le PATH.
- Port **7200** libre. L'API de développement (7100, base `YedPro`) n'est ni utilisée ni arrêtée.

## Lancer

```powershell
cd tests\api-contract

# Version de référence, publiée une fois depuis le commit de départ, avant vos changements :
#   git worktree add ..\..\..\yedpro-ref HEAD      (depuis le renommage en YedPro)
#   dotnet publish ..\..\..\yedpro-ref\backend\YedPro.Api -c Release -o out\baseline
# (DLL par défaut : out\baseline\YedPro.Api.dll, ou variable YEDPRO_BASELINE_DLL)
node contract.mjs                                   # → out\contract-<horodatage>.json

# Nouvelle version (DLL compilée, ex. après dotnet build)
node contract.mjs ..\..\backend\YedPro.Api\bin\Debug\net8.0\YedPro.Api.dll out\nouveau.json

# Comparaison
node compare.mjs out\reference.json out\nouveau.json
```

`contract.mjs [dll] [sortie]` enchaîne : `db-reset` → démarrage de l'API → scénario → arrêt de l'API
(et seulement d'elle). Une exécution dure environ **40 s** (restauration ~13 s, démarrage ~5 s, scénario ~15–25 s).
Le journal de l'API est écrit à côté du résultat (`<sortie>.api.log`) ; le script vérifie qu'aucune
requête HTTP sortante (ex. notification push) n'en est partie.

Codes de sortie : `contract.mjs` renvoie 2 si un endpoint n'est pas couvert, si un statut diffère de
celui attendu par le scénario (avertissement `!` affiché) ou si une requête sortante a été détectée ;
`compare.mjs` renvoie 1 s'il y a au moins une différence.

Scripts utilisables seuls :

| Script | Rôle |
| --- | --- |
| `db-reset.mjs [--refresh]` | Sauvegarde COPY_ONLY de `YedPro` (une seule fois, `YedPro_contract_seed.bak` dans le dossier Backup de SQL Server ; `--refresh` pour la refaire), puis restauration dans `YedPro_Contract`. La base `YedPro` n'est jamais écrite. |
| `start-api.mjs [dll] [journal]` | Lance la DLL (dossier courant = dossier de la DLL, `Development`, `https://localhost:7200`, base `YedPro_Contract`), attend qu'elle réponde ; Ctrl+C l'arrête. |
| `run.mjs <apiUrl> <sortie> [dossier de la DLL]` | Joue le scénario contre une API déjà lancée (le dossier sert à lire les SMS et e-mails simulés dans `App_Data`). |
| `compare.mjs <a> <b> [--max 30] [--strict-tokens]` | Différences étape par étape : statut, chemin, type, puis corps (`chemin JSON : ancien ⇒ nouveau`). Un GUID en plus ou en moins décale les numéros `#n` suivants : la comparaison accepte une renumérotation si elle reste cohérente (un-pour-un) sur toute l'exécution, sinon elle signale l'endroit ; `--strict-tokens` compare les numéros tels quels. |

Dans la base de test uniquement, `db-reset` marque les rappels de rendez-vous comme envoyés et vide les
abonnements push : ces effets d'arrière-plan dépendent de l'heure ou partiraient vers Internet, et ne
font pas partie du contrat HTTP.

## Contrôle de sécurité

```powershell
node security.mjs ..\..\backend\YedPro.Api\bin\Debug\net8.0\YedPro.Api.dll   # après contract.mjs, même DLL
```

`security.mjs` réutilise la base laissée par `contract.mjs` et vérifie : l'accès d'un compte étranger ou anonyme aux
conversations, devis, rendez-vous et pièces des autres ; les routes réservées à l'administrateur, et celles ouvertes au modérateur ; la suspension limitée ; la coupure immédiate
d'un compte suspendu puis sa réactivation ; une réponse et une modification de devis envoyées au même instant ; les pages
publiques (texte échappé, pas de coordonnées) ; les limites de requêtes ; le refus de démarrer hors développement sans vraie
clé ou avec le mot de passe administrateur public. Le scénario du contrat, lui, tourne sans limites de requêtes.

`protection.mjs`, lancé de la même façon, vérifie : le contenu réel des fichiers envoyés et le retrait de la position des
photos et vidéos ; les pièces jointes et images refusées (script, autre site, fausse carte) ; la longueur des messages ; les
mots de passe faciles ; la fermeture des sessions et du temps réel au changement de mot de passe.

## Contrôle des mots interdits

```powershell
node words.mjs ..\..\backend\YedPro.Api\bin\Debug\net8.0\YedPro.Api.dll   # après contract.mjs, même DLL
```

`words.mjs` vérifie qu'une insulte est refusée partout où l'on écrit (messages privés compris) sans rien enregistrer ni signaler,
et qu'un mot d'arnaque est publié puis signalé à l'administration, sauf dans un message privé.

## Exécutions en parallèle

Chaque exécution utilise un port et une base de test. Pour en lancer plusieurs à la fois, donnez à chacune
les siens, et une **copie** du dossier de la DLL (les SMS et e-mails simulés sont lus dans son `App_Data`) :

```powershell
$env:YEDPRO_CONTRACT_PORT = "7201"; $env:YEDPRO_CONTRACT_DB = "YedPro_Contract_2"
node contract.mjs C:\copie\YedPro.Api.dll out\nouveau.json
```

Le nom de la base doit commencer par `YedPro_Contract` : la base de démo `YedPro` n'est jamais écrite.

## Comparer correctement

**Générez la référence le jour même**, juste avant la nouvelle version : certaines réponses dépendent
du jour (créneaux et dates des rendez-vous, validité des devis, statistiques par jour, stories de
démo qui expirent, textes de notification « mar. 29 déc. à 02:00 »…). `compare.mjs` prévient si les
deux résultats ne datent pas du même jour (heure de Tunis et UTC). Évitez de lancer à cheval sur
minuit (heure de Tunis) ou sur 01:00 (minuit UTC).

Ce que la normalisation remplace (uniquement des valeurs qui changent d'une exécution à l'autre) :

- GUID → `#1`, `#2`… dans l'ordre de première apparition (chemins compris) ;
- noms des fichiers téléversés → `/uploads/aaaa/mm/<fichier#n>.png` ;
- dates ISO produites pendant l'exécution → `<date>` (et `<date+24h>` pour l'expiration d'une story,
  `<date+7j>` pour celle du jeton) ; le suffixe `Z` éventuel est conservé, les dates des données de démo restent ;
- jeton JWT → `<jwt>`, `traceId` des ProblemDetails → `<traceId>`, clé publique VAPID → `<clé VAPID>` ;
- compte à rebours « Patientez N s » du renvoi de SMS → `Patientez <n> s` ;
- position carte (lat/lng) des artisans créés par le scénario (décalage tiré de leur GUID) → `<décalage>` ;
- erreur 500 (page d'exception de développement) : seule la première ligne (type + message) est gardée.

Rien n'est trié : l'ordre renvoyé par l'API fait partie du contrat. Si une différence ne porte que sur
l'ordre d'éléments à égalité de critère de tri (ex. artisans de même note), il s'agit d'un ordre que
l'API ne spécifie pas : à juger au cas par cas.

## Contrôle du fil d'actualité

```powershell
node feed.mjs ..\..\backend\YedPro.Api\bin\Debug\net8.0\YedPro.Api.dll   # après contract.mjs, même DLL
```

`feed.mjs` vérifie l'ordre des publications (artisans suivis, délégation, gouvernorat, autres, en alternant les auteurs, puis plus de 3 jours ; par date
pour un visiteur) et les demandes de clients montrées dans le fil des artisans (`/job-requests/nearby`).
