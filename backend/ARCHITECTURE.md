# Architecture du backend YedPro

Clean Architecture en 4 projets, domaine modélisé en DDD, cas d'utilisation en CQRS (fait maison, sans librairie).
Les dépendances vont toujours vers l'intérieur :

```
YedPro.Api ──► YedPro.Infrastructure ──► YedPro.Application ──► YedPro.Domain
    └──────────────────────────────────────►┘
```

| Projet | Contient | Ne dépend pas de |
| --- | --- | --- |
| **YedPro.Domain** | Entités, agrégats, objets-valeurs, événements du domaine, erreurs métier. Un dossier par contexte métier (Quotes, Messaging, Social…). | EF Core, ASP.NET, SignalR |
| **YedPro.Application** | Commandes et requêtes (CQRS), leurs handlers d'écriture, validateurs, réactions aux événements, ports (interfaces) : dépôts, notifications, temps réel. DTO de l'API (`Contracts`). | EF Core, ASP.NET, SignalR |
| **YedPro.Infrastructure** | EF Core (`AppDbContext`, configurations, migrations), dépôts, handlers de lecture, Identity/JWT, push, e-mail, SMS, fichiers, tâches de fond. | Api |
| **YedPro.Api** | Contrôleurs minces, hubs SignalR, adaptateurs temps réel, `Program.cs` (composition). | — |

Seule exception assumée : `ApplicationUser` hérite d'`IdentityUser<Guid>` (paquet `Microsoft.Extensions.Identity.Stores`
dans le domaine), pour garder les navigations et le schéma existants.

## Domaine

- `Entity<TId>` : égalité par identifiant. `AggregateRoot<TId>` : enregistre des événements (`Raise`), publiés par l'unité de travail.
- Les agrégats (`Quote`, `Conversation`, `Post`, `Appointment`, `JobRequest`, `Review`, `Report`…) ont des setters privés, une fabrique (`Quote.Create`) et des méthodes métier
  (`Accept`, `Reject`, `AdvanceTo`) qui vérifient les règles et lèvent un événement (`QuoteAccepted`…).
- Une règle métier non respectée renvoie un `Result` porteur d'une `Error` (pas d'exception). `DomainException` est réservée
  aux appels incorrects (erreur de programmation) ; l'Api la traduit en 400.
- Objets-valeurs : `record` immuables créés par une fabrique qui valide (`VatRate.Create`, `QuoteReference.Next`).
- `Error.Message` est en français : c'est la clé de traduction côté Angular, renvoyée telle quelle au client.

Contextes : `Users` (comptes, langue, blocages), `Artisans` (profils, portfolio, visites), `Reviews`, `Marketplace` (annonces, enregistrements), `Messaging`
(conversations, appels), `Quotes`, `JobRequests`, `Appointments`, `Social` (publications, stories, abonnements),
`Moderation` (signalements, pièces justificatives), `Notifications`, `Catalog` (métiers, villes).

Quelques entités gardent des setters publics (`ArtisanProfile`, `Review`, `Post`, `Story`, `ApplicationUser`) : le jeu de
démonstration (`DemoSeeder`) les remplit en masse. Le reste du code passe par leurs méthodes métier.

## Application : CQRS

- `ICommand<T>` / `ICommand` (modifie l'état) et `IQuery<T>` (lecture) ; chaque handler renvoie `Result<T>`.
- `IDispatcher.Send` exécute le handler à travers le pipeline, dans cet ordre :
  1. `LoggingBehavior` : durée, motif des refus ;
  2. `ValidationBehavior` : `IValidator<T>`, contrôles d'entrée sans accès à la base ;
  3. `UnitOfWorkBehavior` (commandes seulement) : si le handler réussit, `IUnitOfWork.SaveChangesAsync`.
- Un handler de commande charge l'agrégat par son dépôt, appelle la méthode métier, et c'est tout : **il n'appelle pas SaveChanges**.
- Les handlers de **lecture** vivent dans l'infrastructure (`Persistence/Queries/<Contexte>`) : projections EF directes vers les DTO.
- L'identité de l'utilisateur est un paramètre explicite des commandes et requêtes (`ArtisanId`, `UserId`…) : les cas
  d'utilisation marchent aussi depuis un hub ou une tâche de fond.
- Pour l'heure courante, injecter `TimeProvider` (jamais `DateTime.UtcNow` dans un handler ; le domaine reçoit `nowUtc` en paramètre).

Certaines écritures sont **immédiates**, hors de l'unité de travail ; l'interface du port le précise : opérations
d'ASP.NET Identity (`IAccountService`, `IAccountSuspension`), mises à jour groupées (accusés de lecture, présence, langue),
visites de profil et suppression d'une publication.

## Événements du domaine

`UnitOfWork.SaveChangesAsync` :
1. relève les événements des agrégats suivis et appelle les `IDomainEventHandler<E>`, **dans la même transaction**
   (ex. devis accepté → demande de travaux attribuée) ;
2. enregistre tout en un seul `SaveChanges` ;
3. appelle les `IPostCommitHandler<E>` : temps réel, notifications, push. Leurs erreurs sont journalisées sans annuler l'opération.

## Api

- Les contrôleurs héritent d'`ApiControllerBase` : `Send(...)` (200 + valeur) ou `SendNoContent(...)` (204).
- Traduction des erreurs, au format attendu par le front :

  | `ErrorType` | Réponse |
  | --- | --- |
  | `Validation` | 400, message en texte brut (liste JSON si l'erreur a plusieurs messages : `Details`) |
  | `NotFound` | 404 (ProblemDetails si pas de message) |
  | `Forbidden` | 403 vide (`Forbid()`), ou 403 + texte si message |
  | `Conflict` | 409 + texte |
  | `Unauthorized` | 401 |
  | `TooManyRequests` | 429 + texte |

- Les routes ne changent pas (pas de préfixe `/api`) : le contrat HTTP est vérifié par `tests/api-contract`.

## Enregistrement automatique

Aucun handler ni dépôt n'est déclaré à la main :
- `AddApplication()` et `AddInfrastructure()` analysent leur assembly et enregistrent chaque handler de commande, requête,
  événement et chaque validateur ;
- toute classe de l'infrastructure qui implémente une interface non générique de `YedPro.Application` (dépôt, service de lecture)
  est enregistrée pour la requête HTTP, sauf si l'interface l'est déjà. Un adaptateur qui doit être un singleton se déclare
  explicitement dans `DependencyInjection.cs`.

## Persistance

- Un fichier de configuration EF par contexte métier dans `Persistence/Configurations` (`IEntityTypeConfiguration<T>`),
  appliqués par `ApplyConfigurationsFromAssembly`.
- Toute modification du modèle se vérifie par une migration : une refactorisation ne doit produire qu'une migration **vide**.

## Ajouter un cas d'utilisation (exemple : devis)

1. **Domaine** : la règle dans l'agrégat (`Quote.Accept`), l'erreur dans `QuoteErrors`, l'événement dans `QuoteEvents`.
2. **Application** : `RespondToQuoteCommand` et son handler dans `Quotes/Commands` ; les effets de bord dans
   `Quotes/EventHandlers` (`IPostCommitHandler`).
3. **Infrastructure** : la méthode du dépôt si besoin ; pour une lecture, le handler dans `Persistence/Queries/Quotes`.
4. **Api** : une action d'une ligne dans le contrôleur (`SendNoContent(new RespondToQuoteCommand(...))`).
5. **Tests** : règles métier dans `tests/YedPro.Domain.Tests` ; contrat HTTP avec `tests/api-contract`.

## Vérifications

```powershell
dotnet build backend/YedPro.sln
dotnet test backend/tests/YedPro.Domain.Tests
node tests/api-contract/contract.mjs <dll> out/nouveau.json ; node tests/api-contract/compare.mjs out/reference.json out/nouveau.json
```
