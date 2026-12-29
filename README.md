# YedPro

Plateforme de mise en relation entre artisans et clients en Tunisie : profils d'artisans, fil d'actualité,
messagerie temps réel avec appels audio/vidéo, devis, rendez-vous, demandes de travaux, avis vérifiés.
Interface en français, arabe et derja (de droite à gauche), installable sur téléphone (PWA) avec notifications push.

- **Backend** : ASP.NET Core 8, EF Core 8 (SQL Server), Identity + JWT, SignalR — Clean Architecture, DDD, CQRS
  (voir [backend/ARCHITECTURE.md](backend/ARCHITECTURE.md)).
- **Frontend** : Angular 18 (composants autonomes).

## Démarrage rapide (Windows)

Prérequis :

| Outil | Version | Lien |
| --- | --- | --- |
| SDK .NET | 8 (inclut le runtime ASP.NET Core 8) | https://dotnet.microsoft.com/download/dotnet/8.0 |
| Node.js | 20 ou 22 (LTS) | https://nodejs.org |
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
frontend/                Angular 18 (fr, ar, derja ; PWA)
tests/api-contract/      test de non-régression du contrat HTTP (368 étapes)
start.ps1, start.cmd     démarrage local en une commande
```

## Tests

```powershell
dotnet test backend/tests/YedPro.Domain.Tests     # règles métier
node frontend/scripts/i18n-check.mjs             # traductions complètes (ar, derja)
```

Le test de contrat HTTP (comparaison avec une version de référence) est décrit dans
[tests/api-contract/README.md](tests/api-contract/README.md).
