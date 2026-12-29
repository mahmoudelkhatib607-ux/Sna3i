<#
  Prépare la version en ligne de YedPro (site et API à la même adresse) dans publish-online/.
  Les secrets sont dans online.settings.json, hors git.
    ./publish-online.ps1 -SiteUrl https://monsite.runasp.net
    ./publish-online.ps1 -Demo 300      ajoute des comptes de démo dans la base indiquée
#>
param([string]$SiteUrl, [int]$Demo = 0)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
$settingsFile = Join-Path $root 'online.settings.json'
$out = Join-Path $root 'publish-online'
$utf8 = New-Object System.Text.UTF8Encoding($false)

function New-Secret([int]$bytes) {
    $b = New-Object byte[] $bytes
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    $rng.GetBytes($b); $rng.Dispose()
    [Convert]::ToBase64String($b)
}
function Assert-Ok([string]$what) { if ($LASTEXITCODE -ne 0) { throw "Échec : $what" } }

if (-not (Test-Path $settingsFile)) {
    if (-not $SiteUrl) { throw 'Indiquez -SiteUrl au premier lancement (exemple : https://monsite.runasp.net).' }
    $new = [ordered]@{
        ConnectionStrings = [ordered]@{ Default = ''; Remote = '' } # Remote : la même base vue de ce PC, si l'adresse diffère
        Jwt   = @{ Key = (New-Secret 48) }
        Admin = [ordered]@{ Email = 'admin@yedpro.tn'; Password = 'Yp1!' + (New-Secret 12) }
        Demo  = @{ Password = 'Yp1!' + (New-Secret 9) }
        App   = [ordered]@{ SingleHost = $true; FrontendUrl = $SiteUrl.TrimEnd('/'); FrontendIndex = 'wwwroot/index.html' }
        Calls = @{ Turn = [ordered]@{ Urls = @(); Username = ''; Credential = '' } } # relais des appels (4G, réseaux d'entreprise)
        Ftp   = [ordered]@{ Host = ''; User = ''; Password = '' } # envoi des fichiers ; ne part pas avec le site
    }
    [IO.File]::WriteAllText($settingsFile, ($new | ConvertTo-Json -Depth 5), $utf8)
    Write-Host "Créé : $settingsFile (mots de passe tirés au hasard)." -ForegroundColor Green
}
$settings = [IO.File]::ReadAllText($settingsFile) | ConvertFrom-Json
if ($SiteUrl) {
    $settings.App.FrontendUrl = $SiteUrl.TrimEnd('/')
    [IO.File]::WriteAllText($settingsFile, ($settings | ConvertTo-Json -Depth 5), $utf8)
}
if (-not $settings.ConnectionStrings.Default) {
    Write-Host 'Il manque la base : collez sa chaîne de connexion dans ConnectionStrings > Default, puis relancez.' -ForegroundColor Yellow
    return
}

if ($Demo -gt 0) {
    $names = 'ASPNETCORE_ENVIRONMENT', 'ConnectionStrings__Default', 'Admin__Email', 'Admin__Password', 'Demo__Password', 'App__FrontendUrl'
    $before = @{}; foreach ($n in $names) { $before[$n] = [Environment]::GetEnvironmentVariable($n) }
    try {
        # Les comptes de démo ne se créent qu'en développement ; l'administrateur reste celui des réglages.
        $env:ASPNETCORE_ENVIRONMENT = 'Development'
        $env:ConnectionStrings__Default = $settings.ConnectionStrings.Default
        if ($settings.ConnectionStrings.Remote) { $env:ConnectionStrings__Default = $settings.ConnectionStrings.Remote }
        $env:Admin__Email = $settings.Admin.Email
        $env:Admin__Password = $settings.Admin.Password
        $env:Demo__Password = $settings.Demo.Password
        $env:App__FrontendUrl = $settings.App.FrontendUrl
        dotnet run --project (Join-Path $root 'backend/YedPro.Api') -c Release --no-launch-profile -- seeddemo $Demo
        Assert-Ok 'comptes de démo'
    }
    finally { foreach ($n in $names) { [Environment]::SetEnvironmentVariable($n, $before[$n]) } }
    return
}

if (Test-Path $out) { Remove-Item $out -Recurse -Force }
Push-Location (Join-Path $root 'frontend')
try {
    if (-not (Test-Path 'node_modules')) { npm ci; Assert-Ok 'npm ci' }
    npx ng build --configuration 'production,online' --output-path dist/online
    Assert-Ok 'construction du site'
}
finally { Pop-Location }
# Offres gratuites : peu de mémoire (256 Mo), donc un ramasse-miettes économe.
dotnet publish (Join-Path $root 'backend/YedPro.Api') -c Release -o $out -p:ServerGarbageCollection=false -p:ConcurrentGarbageCollection=false
Assert-Ok "publication de l'API"

# Jamais les fichiers des utilisateurs ni les secrets de ce PC.
foreach ($private in 'App_Data', 'wwwroot/uploads', 'appsettings.Development.json') {
    $p = Join-Path $out $private
    if (Test-Path $p) { Remove-Item $p -Recurse -Force }
}
New-Item -ItemType Directory -Force (Join-Path $out 'wwwroot') | Out-Null
Copy-Item (Join-Path $root 'frontend/dist/online/browser/*') (Join-Path $out 'wwwroot') -Recurse -Force
$settings.PSObject.Properties.Remove('Ftp')
$settings.PSObject.Properties.Remove('Demo')
$settings.ConnectionStrings.PSObject.Properties.Remove('Remote')
[IO.File]::WriteAllText((Join-Path $out 'appsettings.Production.json'), ($settings | ConvertTo-Json -Depth 5), $utf8)
Write-Host "Prêt à envoyer : $out" -ForegroundColor Green
