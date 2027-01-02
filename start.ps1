<#
.SYNOPSIS
  Démarre YedPro en local (API ASP.NET Core + front Angular) à partir d'un clone du dépôt.

.DESCRIPTION
  1. Vérifie les prérequis (.NET 8, Node.js).
  2. Trouve SQL Server : instance locale, SQL Express ou LocalDB (ou -Server / -ConnectionString).
  3. Fait confiance au certificat HTTPS de développement (une seule fois, Windows demande confirmation).
  4. Installe les paquets du front au premier lancement.
  5. Crée la base (migrations) et les données de démo au premier lancement.
  6. Lance l'API (https://localhost:7100) et le front (http://localhost:4200), chacun dans sa fenêtre,
     puis ouvre le navigateur. Fermer les deux fenêtres arrête l'application.

  Aucun fichier du dépôt n'est modifié : la chaîne de connexion est passée à l'API par la variable
  d'environnement ConnectionStrings__Default.

.EXAMPLE
  .\start.ps1
  Démarrage standard (détection automatique de SQL Server, 10 000 comptes de démo au premier lancement).

.EXAMPLE
  .\start.ps1 -Server "(localdb)\MSSQLLocalDB" -DemoCount 1000
  LocalDB de Visual Studio, avec moins de comptes de démo.

.EXAMPLE
  .\start.ps1 -ConnectionString "Server=localhost,1433;Database=YedPro;User Id=sa;Password=...;TrustServerCertificate=True"
  SQL Server avec authentification SQL (Docker, serveur distant…).
#>
[CmdletBinding()]
param(
    # Chaîne de connexion complète (sinon : variable ConnectionStrings__Default, sinon détection).
    [string]$ConnectionString,
    # Instance SQL Server à utiliser en authentification Windows (ex. ".\SQLEXPRESS").
    [string]$Server,
    [string]$Database = 'YedPro',
    # Nombre de comptes de démo créés au premier lancement (60 % d'artisans, 40 % de clients).
    [ValidateRange(10, 50000)][int]$DemoCount = 10000,
    # Ne pas créer de comptes de démo (seuls l'admin, les métiers et les villes sont créés).
    [switch]$NoDemo,
    [switch]$NoBrowser,
    # Prépare tout (base, paquets, certificat) sans lancer l'application.
    [switch]$SetupOnly
)

$ErrorActionPreference = 'Continue'   # les erreurs des outils sont lues dans $LASTEXITCODE
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$root = $PSScriptRoot
$apiProject = Join-Path $root 'backend\YedPro.Api\YedPro.Api.csproj'
$frontDir = Join-Path $root 'frontend'
$apiUrl = 'https://localhost:7100'
$frontUrl = 'http://localhost:4200'

function Write-Step([string]$text) { Write-Host ''; Write-Host "==> $text" -ForegroundColor Cyan }
function Write-Ok([string]$text) { Write-Host "    $text" -ForegroundColor Green }
function Stop-WithHelp([string]$text) { Write-Host ''; Write-Host $text -ForegroundColor Red; exit 1 }

function Test-SqlServer([string]$cs, [int]$timeoutSeconds = 30) {
    try {
        $b = New-Object System.Data.SqlClient.SqlConnectionStringBuilder $cs
        $b['Initial Catalog'] = 'master'
        $b['Connect Timeout'] = $timeoutSeconds
        $c = New-Object System.Data.SqlClient.SqlConnection $b.ConnectionString
        $c.Open(); $c.Close()
        return $true
    } catch { return $false }
}

function Invoke-SqlScalar([string]$cs, [string]$query) {
    $c = New-Object System.Data.SqlClient.SqlConnection $cs
    try {
        $c.Open()
        $cmd = $c.CreateCommand(); $cmd.CommandText = $query
        return $cmd.ExecuteScalar()
    } finally { $c.Dispose() }
}

function Test-PortInUse([int]$port) {
    $client = New-Object Net.Sockets.TcpClient
    try { $client.Connect('127.0.0.1', $port); return $true } catch { return $false } finally { $client.Dispose() }
}

function Wait-Url([string]$url, [int]$seconds) {
    $deadline = (Get-Date).AddSeconds($seconds)
    while ((Get-Date) -lt $deadline) {
        try {
            $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5
            if ($r.StatusCode -eq 200) { return $true }
        } catch { }
        Start-Sleep -Seconds 2
    }
    return $false
}

# ---------------------------------------------------------------- 1. Prérequis
Write-Step 'Prérequis'
if (-not (Get-Command dotnet -ErrorAction SilentlyContinue)) {
    Stop-WithHelp "Le SDK .NET est introuvable. Installez le SDK .NET 8 : https://dotnet.microsoft.com/download/dotnet/8.0"
}
$sdkOk = @(dotnet --list-sdks) | Where-Object { $_ -match '^(\d+)\.' -and [int]$Matches[1] -ge 8 }
if (-not $sdkOk) { Stop-WithHelp "Un SDK .NET 8 (ou plus récent) est requis : https://dotnet.microsoft.com/download/dotnet/8.0" }
$runtimeOk = @(dotnet --list-runtimes) | Where-Object { $_ -like 'Microsoft.AspNetCore.App 8.*' }
if (-not $runtimeOk) {
    Stop-WithHelp "Le runtime ASP.NET Core 8 est requis (il est inclus dans le SDK .NET 8) : https://dotnet.microsoft.com/download/dotnet/8.0"
}
Write-Ok ".NET : $(dotnet --version) (runtime ASP.NET Core 8 présent)"

if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    Stop-WithHelp "Node.js est introuvable. Installez la version LTS de Node.js : https://nodejs.org"
}
$nodeVersion = [version]((node -v).Trim().TrimStart('v'))
# Angular 22 : Node 22.22.3, 24.15 ou 26, et les suivantes de chaque série (23 et 25 ne conviennent pas).
$nodeMinimum = switch ($nodeVersion.Major) { 22 { '22.22.3' } 24 { '24.15.0' } default { '26.0.0' } }
if ($nodeVersion -lt [version]$nodeMinimum) { Stop-WithHelp "Node.js $nodeVersion ne convient pas à Angular 22 : installez la version LTS de Node.js : https://nodejs.org" }
Write-Ok "Node.js : $nodeVersion"

# ---------------------------------------------------------------- 2. SQL Server
Write-Step 'SQL Server'
if (-not $ConnectionString) { $ConnectionString = $env:ConnectionStrings__Default }
if ($ConnectionString) {
    if (-not (Test-SqlServer $ConnectionString)) { Stop-WithHelp "Connexion impossible avec la chaîne de connexion fournie." }
} else {
    $candidates = if ($Server) { @($Server) } else { @('localhost', '.\SQLEXPRESS', '(localdb)\MSSQLLocalDB') }
    foreach ($s in $candidates) {
        $cs = "Server=$s;Database=$Database;Trusted_Connection=True;TrustServerCertificate=True;"
        # Délai court seulement pour une instance absente : LocalDB met plusieurs secondes à démarrer, et une
        # instance installée peut être lente à répondre (la manquer créerait une base vide sur un autre serveur).
        $service = switch ($s) { 'localhost' { 'MSSQLSERVER' } '.\SQLEXPRESS' { 'MSSQL$SQLEXPRESS' } default { $null } }
        $running = $service -and @(Get-Service -Name $service -ErrorAction SilentlyContinue | Where-Object { $_.Status -eq 'Running' }).Count -gt 0
        $timeout = if ($Server -or $running -or $s -like '(localdb)*') { 30 } else { 5 }
        if (Test-SqlServer $cs $timeout) { $ConnectionString = $cs; break }
        if ($running) { Write-Host "    SQL Server ($s) est démarré mais refuse la connexion : essai du serveur suivant." -ForegroundColor Yellow }
    }
    if (-not $ConnectionString) {
        Stop-WithHelp ("Aucun SQL Server joignable (essayé : $($candidates -join ', ')).`n" +
            "Installez SQL Server Express ou LocalDB (https://aka.ms/sqlexpress), ou indiquez votre serveur :`n" +
            "  .\start.ps1 -Server 'MONPC\SQLEXPRESS'`n" +
            "  .\start.ps1 -ConnectionString 'Server=...;Database=YedPro;User Id=...;Password=...;TrustServerCertificate=True'")
    }
}
$env:ConnectionStrings__Default = $ConnectionString
$env:ASPNETCORE_ENVIRONMENT = 'Development'
$csInfo = New-Object System.Data.SqlClient.SqlConnectionStringBuilder $ConnectionString
Write-Ok "Serveur : $($csInfo.DataSource) — base : $($csInfo.InitialCatalog)"

# ---------------------------------------------------------------- 3. Certificat HTTPS de développement
Write-Step 'Certificat HTTPS de développement'
dotnet dev-certs https --check --trust *> $null
if ($LASTEXITCODE -ne 0) {
    Write-Host '    Windows va demander de faire confiance au certificat « localhost » : répondez Oui.' -ForegroundColor Yellow
    dotnet dev-certs https --trust
    if ($LASTEXITCODE -ne 0) { Stop-WithHelp "Le certificat HTTPS de développement n'a pas pu être installé (dotnet dev-certs https --trust)." }
}
Write-Ok 'Certificat de confiance pour https://localhost'

# ---------------------------------------------------------------- 4. Paquets du front
Write-Step 'Paquets du front (npm)'
if (-not (Test-Path (Join-Path $frontDir 'node_modules'))) {
    Push-Location $frontDir
    npm ci --no-audit --no-fund
    $npmCode = $LASTEXITCODE
    Pop-Location
    if ($npmCode -ne 0) { Stop-WithHelp "npm ci a échoué (voir les messages ci-dessus)." }
}
Write-Ok 'Paquets installés'

# ---------------------------------------------------------------- 5. Compilation, base et données de démo
Write-Step "Compilation de l'API"
dotnet build $apiProject -nologo -v q
if ($LASTEXITCODE -ne 0) { Stop-WithHelp "La compilation de l'API a échoué (voir les messages ci-dessus)." }
Write-Ok 'API compilée'

Write-Step 'Base de données'
$demoAccounts = 0
try { $demoAccounts = [int](Invoke-SqlScalar $ConnectionString "SELECT COUNT(*) FROM AspNetUsers WHERE Email LIKE '%@demo.yedpro.tn'") } catch { $demoAccounts = 0 }
$env:Logging__LogLevel__Default = 'Warning'   # pas de journal SQL détaillé pendant la préparation
if ($NoDemo -or $demoAccounts -gt 0) {
    # Les migrations et les données de référence sont appliquées au démarrage de l'API.
    dotnet run --project $apiProject --no-build --no-launch-profile -- migrate
} else {
    Write-Host "    Premier lancement : création de la base et de $DemoCount comptes de démo (quelques minutes)…" -ForegroundColor Yellow
    dotnet run --project $apiProject --no-build --no-launch-profile -- seeddemo $DemoCount
}
$prepareCode = $LASTEXITCODE
Remove-Item Env:\Logging__LogLevel__Default -ErrorAction SilentlyContinue
if ($prepareCode -ne 0) { Stop-WithHelp "La préparation de la base a échoué (voir les messages ci-dessus)." }
Write-Ok 'Base à jour (migrations, métiers, villes, compte admin)'

if ($SetupOnly) {
    Write-Host ''
    Write-Host 'Préparation terminée. Relancez .\start.ps1 pour démarrer l''application.' -ForegroundColor Green
    exit 0
}

# ---------------------------------------------------------------- 6. Lancement
Write-Step "Lancement"
foreach ($port in 7100, 4200) {
    if (Test-PortInUse $port) {
        Stop-WithHelp "Le port $port est déjà utilisé (YedPro tourne peut-être déjà dans une autre fenêtre). Fermez-la, puis relancez."
    }
}

$shell = (Get-Process -Id $PID).Path
$q = { param($s) "'" + ($s -replace "'", "''") + "'" }
$apiCommand = "`$host.UI.RawUI.WindowTitle = 'YedPro - API (https://localhost:7100)'; " +
    "dotnet run --project $(& $q $apiProject) --no-build --launch-profile https"
$frontCommand = "`$host.UI.RawUI.WindowTitle = 'YedPro - front (http://localhost:4200)'; " +
    "Set-Location $(& $q $frontDir); npm start"

Start-Process -FilePath $shell -ArgumentList @('-NoExit', '-NoProfile', '-Command', $apiCommand) | Out-Null
Write-Host '    API en cours de démarrage…'
if (-not (Wait-Url "$apiUrl/trades" 120)) { Stop-WithHelp "L'API ne répond pas sur $apiUrl : voir sa fenêtre." }
Write-Ok "API prête : $apiUrl (Swagger : $apiUrl/swagger)"

Start-Process -FilePath $shell -ArgumentList @('-NoExit', '-NoProfile', '-Command', $frontCommand) | Out-Null
Write-Host '    Front en cours de compilation (première fois : jusqu''à une minute)…'
if (-not (Wait-Url $frontUrl 240)) { Stop-WithHelp "Le front ne répond pas sur $frontUrl : voir sa fenêtre." }
Write-Ok "Front prêt : $frontUrl"

if (-not $NoBrowser) { Start-Process $frontUrl }

# ---------------------------------------------------------------- Comptes
$client = $null; $artisan = $null
try {
    $client = Invoke-SqlScalar $ConnectionString "SELECT TOP 1 Email FROM AspNetUsers WHERE Email LIKE 'client%@demo.yedpro.tn' ORDER BY Email"
    $artisan = Invoke-SqlScalar $ConnectionString "SELECT TOP 1 Email FROM AspNetUsers WHERE Email LIKE 'artisan%@demo.yedpro.tn' ORDER BY Email"
} catch { }

Write-Host ''
Write-Host 'YedPro est lancé. Fermez les deux fenêtres « YedPro » pour l''arrêter.' -ForegroundColor Green
Write-Host "  Application : $frontUrl"
Write-Host '  Admin       : admin@yedpro.tn / Admin#2026'
if ($client -and $client -isnot [DBNull]) { Write-Host "  Client démo : $client / Test#2026" }
if ($artisan -and $artisan -isnot [DBNull]) { Write-Host "  Artisan démo: $artisan / Test#2026" }
