# Sna3i — MVP

Plateforme de mise en relation artisans / clients en Tunisie.

## Structure

```
sna3i/
├── backend/
│   ├── Sna3i.sln
│   └── Sna3i.Api/          # ASP.NET Core 8 API + SignalR
└── frontend/               # Angular 18 (standalone)
```

## Prérequis

- .NET 8 SDK
- Node.js 20+
- SQL Server (LocalDB, Express ou Docker)

## Backend

```bash
cd backend
# Ajuster la connection string dans Sna3i.Api/appsettings.json
dotnet run --project Sna3i.Api
# Swagger : https://localhost:7100/swagger
# Compte admin créé au démarrage : admin@sna3i.tn / Admin#2026
```

## Frontend

```bash
cd frontend
npm install
npm start
# http://localhost:4200
```

## CDC MVP couvert

- Auth (register/login JWT, rôles Artisan/Client/Admin)
- Profil artisan, publications, fil filtrable
- Recherche artisans
- Messagerie temps réel (SignalR) + devis
- Avis / notes
- Notifications
- Back-office admin (vérification artisans)

## UI

Interface inspirée de la maquette Facebook-like (top bar, layout 3 colonnes, stories, composer, posts).
