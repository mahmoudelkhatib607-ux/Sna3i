# YedPro

Plateforme de mise en relation entre artisans et clients en Tunisie : profils d'artisans, fil d'actualité,
messagerie temps réel avec appels audio/vidéo, devis, rendez-vous, demandes de travaux, avis vérifiés.
Interface en français, arabe et derja (de droite à gauche), installable sur téléphone (PWA) avec notifications push.

- **Backend** : ASP.NET Core 8, EF Core 8 (SQL Server), Identity + JWT, SignalR — Clean Architecture, DDD, CQRS
  (voir [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md)).
- **Frontend** : Angular 22 (composants autonomes).

## Démarrage rapide (Windows)

Prérequis :

| Outil | Version | Lien |
| --- | --- | --- |
| SDK .NET | 8 (inclut le runtime ASP.NET Core 8) | https://dotnet.microsoft.com/download/dotnet/8.0 |
| Node.js | 22.22.3, 24.15 ou 26 (ou plus récent) | https://nodejs.org |
| SQL Server | Express, Developer ou LocalDB (installé avec Visual Studio) | https://aka.ms/sqlexpress |

Puis :

```powershell
git clone https://github.com/mahmoudelkhatib607-ux/YedPro.git
cd YedPro
.\start.cmd
```

(ou double-cliquez `start.cmd` dans l'explorateur ; `.\start.ps1` marche aussi si PowerShell autorise les scripts).

Le script :

1. vérifie .NET et Node.js ;
2. trouve SQL Server (`localhost`, puis `.\SQLEXPRESS`, puis `(localdb)\MSSQLLocalDB`) ;
3. fait confiance au certificat HTTPS de développement (une seule fois : Windows demande de confirmer) ;
4. installe les paquets du front ;
5. crée la base `YedPro` et **10 000 comptes de démo** au premier lancement (quelques minutes) ;
6. lance l'API et le front dans deux fenêtres, puis ouvre http://localhost:4200.

Fermez les deux fenêtres « YedPro » pour arrêter l'application ; relancez `start.cmd` pour la redémarrer
(les lancements suivants prennent quelques secondes). Aucun fichier du dépôt n'est modifié.

Options utiles :

```powershell
.\start.cmd -Server ".\SQLEXPRESS"                 # instance SQL Server précise (authentification Windows)
.\start.cmd -ConnectionString "Server=...;Database=YedPro;User Id=...;Password=...;TrustServerCertificate=True"
.\start.cmd -DemoCount 1000                        # moins de comptes de démo (premier lancement)
.\start.cmd -NoDemo                                # base sans comptes de démo
.\start.cmd -SetupOnly                             # tout préparer sans lancer
```

## Comptes

| Rôle | E-mail | Mot de passe |
| --- | --- | --- |
| Administrateur | `admin@yedpro.tn` | `Admin#2026` |
| Artisans de démo | `artisan0@demo.yedpro.tn` … `artisan5999@demo.yedpro.tn` | `Test#2026` |
| Clients de démo | `client6000@demo.yedpro.tn` … `client9999@demo.yedpro.tn` | `Test#2026` |

(avec 10 000 comptes de démo : 60 % d'artisans, puis les clients). On peut aussi créer son propre compte depuis l'application.

En développement, les e-mails et SMS ne partent pas : ils sont écrits dans `backend/YedPro.Api/App_Data/mails`
(liens de réinitialisation du mot de passe) et `backend/YedPro.Api/App_Data/sms` (codes de vérification du téléphone).

## Démarrage manuel (toutes plateformes)

1. **SQL Server** joignable, et sa chaîne de connexion dans la variable d'environnement `ConnectionStrings__Default`
   (par défaut : `Server=localhost;Database=YedPro;Trusted_Connection=True;TrustServerCertificate=True;`).
   Sous macOS/Linux, par exemple avec Docker :
   ```bash
   docker run -d --name yedpro-sql -e ACCEPT_EULA=Y -e MSSQL_SA_PASSWORD='YedPro#Dev2026' -p 1433:1433 mcr.microsoft.com/mssql/server:2022-latest
   export ConnectionStrings__Default='Server=localhost,1433;Database=YedPro;User Id=sa;Password=YedPro#Dev2026;TrustServerCertificate=True'
   ```
2. **Certificat HTTPS** de développement : `dotnet dev-certs https --trust`
3. **Base et comptes de démo** (une fois) : `dotnet run --project backend/YedPro.Api -- seeddemo 10000`
   (sans comptes de démo : `-- migrate`). La base est créée et mise à jour automatiquement (migrations EF).
4. **API** : `dotnet run --project backend/YedPro.Api --launch-profile https` → https://localhost:7100 (Swagger : `/swagger`)
5. **Front** : `cd frontend`, `npm ci`, `npm start` → http://localhost:4200

## Sécurité et mise en ligne

En local, il n'y a rien à régler : la clé de signature des connexions est créée au premier lancement dans
`backend/YedPro.Api/App_Data/jwt-key.txt` (hors git). La supprimer oblige tout le monde à se reconnecter.

Mots de passe : 8 caractères au moins, et pas un mot courant. En changer ferme la session sur tous les appareils.

Hors développement (`ASPNETCORE_ENVIRONMENT` différent de `Development`), l'API refuse de démarrer sans une vraie clé,
et le compte administrateur public ci-dessus n'est pas créé. Réglages, en variables d'environnement :

| Variable | Rôle |
| --- | --- |
| `Jwt__Key` | Obligatoire : clé secrète d'au moins 32 caractères, tirée au hasard. |
| `Admin__Email`, `Admin__Password` | Premier compte administrateur (le mot de passe public `Admin#2026` est refusé). |
| `ConnectionStrings__Default` | Base SQL Server. |
| `Email__SmtpHost`, `Email__SmtpUser`, `Email__SmtpPassword` | Envoi des e-mails. Sans eux, aucun e-mail ne part (« mot de passe oublié » est indisponible). Les SMS n'ont pas encore de fournisseur. |
| `App__FrontendUrl` | Adresse du site (liens des e-mails, aperçus, plan du site), par exemple `https://yedpro.tn`. |
| `App__FrontendIndex` | Facultatif : chemin du fichier `index.html` du front, sinon il est lu sur `App__FrontendUrl`. |
| `Calls__Turn__Urls__0`, `Calls__Turn__Username`, `Calls__Turn__Credential` | Relais des appels (serveur TURN), par exemple `turn:…:443?transport=tcp` (adresses suivantes : `__1`, `__2`…). Sans lui, les appels échouent en 4G et sur beaucoup de réseaux d'entreprise. |
| `ASPNETCORE_FORWARDEDHEADERS_ENABLED` | `true` derrière un proxy : sinon tous les visiteurs partagent la même adresse, donc les mêmes limites. |
| `RateLimits__Enabled` | `true` par défaut : limites sur la connexion, l'inscription, les messages, les envois de fichiers et les publications. |

### Hébergement unique (site et API à la même adresse)

Pour un hébergement Windows (IIS) avec .NET 8 et SQL Server, par exemple MonsterASP.NET :

```powershell
./publish-online.ps1 -SiteUrl https://monsite.runasp.net   # 1er lancement : crée online.settings.json (hors git)
```

Indiquez la base dans `online.settings.json`, puis relancez : le dossier `publish-online/` est prêt à envoyer. L'API répond
sous `/api` et le reste est le site (réglage `App__SingleHost`). Lors d'une mise à jour, ne supprimez pas `App_Data` ni
`wwwroot/uploads` sur le serveur. `./publish-online.ps1 -Demo 300` ajoute des comptes de démo dans la base en ligne.

Photos et vidéos de démo (`frontend/src/pwa/demo`) : sous licence libre, auteurs et licences dans [`credits.txt`](frontend/src/pwa/demo/credits.txt).

### Aperçu des liens et moteurs de recherche

L'API complète la page du front pour les fiches d'artisans, les publications, les annonces de la marketplace et les pages « métier + gouvernorat » (titre,
description, photo, contenu lisible). Le serveur web doit lui envoyer ces adresses, et servir le front pour le reste. Avec nginx :

```nginx
location ~ ^/((artisans|publications|metiers)/|marketplace/[0-9a-f-]+$) { proxy_pass https://api.exemple.tn/site$request_uri; }
location ~ ^/(sitemap\.xml|robots\.txt)$      { proxy_pass https://api.exemple.tn/site$request_uri; }
location / { try_files $uri /index.html; }
```

(`proxy_pass` avec une variable demande une directive `resolver`.) Sans ces règles, le site fonctionne, mais tous les liens
partagés ont le même aperçu. En local, on peut voir ces pages sur https://localhost:7100/site/metiers/plombier/sfax.

## Problèmes fréquents

| Symptôme | Solution |
| --- | --- |
| « Le port 7100 (ou 4200) est déjà utilisé » | YedPro tourne déjà dans une autre fenêtre : fermez-la. |
| Le front s'affiche mais rien ne charge (erreur de certificat dans la console du navigateur) | `dotnet dev-certs https --clean` puis `dotnet dev-certs https --trust`, et redémarrez le navigateur. |
| « Aucun SQL Server joignable » | Installez SQL Server Express ou LocalDB, ou indiquez votre instance avec `-Server` / `-ConnectionString`. |
| « l'exécution de scripts est désactivée sur ce système » | Lancez `start.cmd` plutôt que `start.ps1`. |
| Le runtime ASP.NET Core 8 manque (avec un SDK plus récent) | Installez le SDK .NET 8 en plus : https://dotnet.microsoft.com/download/dotnet/8.0 |

## Structure

```
backend/
  YedPro.Domain/          entités, agrégats, objets-valeurs, événements (DDD)
  YedPro.Application/     cas d'utilisation (commandes, requêtes), ports, DTO de l'API
  YedPro.Infrastructure/  EF Core et migrations, Identity/JWT, push, e-mail, SMS, fichiers
  YedPro.Api/             contrôleurs, hubs SignalR, Program.cs
  tests/YedPro.Domain.Tests/  tests unitaires du domaine
frontend/                Angular 22 (fr, ar, derja ; PWA)
tests/api-contract/      test de non-régression du contrat HTTP (460 étapes) et contrôle de sécurité
start.ps1, start.cmd     démarrage local en une commande
```

## Tests

```powershell
dotnet test backend/tests/YedPro.Domain.Tests     # règles métier
node frontend/scripts/i18n-check.mjs             # traductions complètes (ar, derja)
```

Le test de contrat HTTP (comparaison avec une version de référence) et le contrôle de sécurité sont décrits dans
[tests/api-contract/README.md](tests/api-contract/README.md).

## Lieux

Les 24 gouvernorats et leurs délégations sont dans `backend/YedPro.Application/Catalog/tunisia-places.json`, en français et en arabe.
Après une modification, `npm --prefix frontend run i18n:places` met à jour les traductions du front ; la base est complétée au démarrage.
Sources : [Wikidata](https://www.wikidata.org) (CC0) et, pour une partie des coordonnées,
© les contributeurs d'[OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL).
Contours des gouvernorats (carte de l'administration, `frontend/src/assets/tunisia-map.json`) : © OpenStreetMap (ODbL), via [geoBoundaries](https://www.geoboundaries.org), simplifiés.
