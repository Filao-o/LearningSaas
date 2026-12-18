# Installation de LearningSaas (fork LearningSaas) sur Windows, avec TON Claude Code.
#
#   powershell -ExecutionPolicy Bypass -File install.ps1
#
# Relancer ce script met aussi l'application a jour. Il demande avant chaque
# installation ou modification (sauf avec -Yes).
[CmdletBinding()]
param(
	[string]$Dir = (Join-Path $env:USERPROFILE 'LearningSaas'),
	[string]$Repo = 'https://github.com/Filao-o/LearningSaas.git',
	[switch]$Yes,        # repond "oui" a toutes les questions
	[switch]$SkipPhone,  # ne configure pas l'acces telephone (Tailscale)
	[switch]$NoShortcut, # ne cree pas de raccourci sur le Bureau
	[switch]$NoLaunch    # ne demarre pas l'application a la fin
)

function Say($m)  { Write-Host "==> $m" -ForegroundColor Cyan }
function Warn($m) { Write-Host "!!  $m" -ForegroundColor Yellow }
function Stop-Install($m) { Write-Host "XX  $m" -ForegroundColor Red; exit 1 }
function Have($n) { [bool](Get-Command $n -ErrorAction SilentlyContinue) }
function Ask($q) {
	if ($Yes) { return $true }
	$a = Read-Host "$q [o/N]"
	return ($a -match '^(o|oui|y|yes)$')
}
function Refresh-Path {
	$env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User')
}
function Add-UserPath($dir) {
	# Ajoute un dossier au PATH de ton compte, sans modifier les autres entrees.
	$key = [Microsoft.Win32.Registry]::CurrentUser.OpenSubKey('Environment', $true)
	$old = [string]$key.GetValue('Path', '', 'DoNotExpandEnvironmentNames')
	if (($old -split ';') -notcontains $dir) {
		$kind = if ($old) { $key.GetValueKind('Path') } else { [Microsoft.Win32.RegistryValueKind]::ExpandString }
		$key.SetValue('Path', $(if ($old) { $old.TrimEnd(';') + ';' + $dir } else { $dir }), $kind)
	}
	$key.Close()
	if (($env:Path -split ';') -notcontains $dir) { $env:Path = "$env:Path;$dir" }
}
function Ensure-Tool($cmd, $wingetId, $label) {
	if (Have $cmd) { return }
	if (-not (Have winget)) { Stop-Install "$label est requis. Installe-le (https://www.google.com/search?q=$label+telecharger) puis relance ce script." }
	if (-not (Ask "$label est absent. L'installer avec winget ?")) { Stop-Install "$label est requis." }
	winget install --id $wingetId -e --accept-package-agreements --accept-source-agreements
	Refresh-Path
	if (-not (Have $cmd)) { Stop-Install "$label vient d'etre installe mais n'est pas encore detecte. Ferme cette fenetre, ouvre un nouveau PowerShell et relance le script." }
}

# --- 1. Outils ---------------------------------------------------------------
Say "Verification des outils (Git, Node.js)"
Ensure-Tool 'git'  'Git.Git'            'Git'
Ensure-Tool 'node' 'OpenJS.NodeJS.LTS'  'Node.js'
$nodeVersion = [version](& node --version).TrimStart('v')
if ($nodeVersion.Major -lt 22) { Stop-Install "Node.js $nodeVersion est trop ancien (22 minimum, teste avec 24). Mets-le a jour puis relance." }

# --- 2. Claude Code (ton propre abonnement) ------------------------------------
Say "Verification de Claude Code"
$claudeDir = Join-Path $env:APPDATA 'npm\node_modules\@anthropic-ai\claude-code\bin'
if (-not (Have 'claude.exe')) {
	if (-not (Test-Path (Join-Path $claudeDir 'claude.exe'))) {
		if (-not (Ask "Claude Code est absent. L'installer avec npm (npm install -g @anthropic-ai/claude-code) ?")) { Stop-Install "Claude Code est requis : c'est lui qui utilise ton abonnement." }
		& npm.cmd install -g '@anthropic-ai/claude-code'
		if ($LASTEXITCODE -ne 0) { Stop-Install "L'installation de Claude Code a echoue." }
	}
	if (Test-Path (Join-Path $claudeDir 'claude.exe')) {
		Say "Ajout de claude.exe au PATH de ton compte (LearningSaas refuse le raccourci claude.cmd)"
		Add-UserPath $claudeDir
	}
}
if (-not (Have 'claude.exe')) { Stop-Install "claude.exe introuvable. Installe Claude Code puis relance le script." }
Write-Host ("    Claude Code " + (& claude.exe --version))
# LearningSaas refuse un Claude Code plus ancien que ce minimum (src/core/contracts/claude-code.ts).
$minClaude = [version]'2.1.259'
$claudeVersion = [regex]::Match([string](& claude.exe --version), '\d+\.\d+\.\d+').Value
if (-not $claudeVersion -or ([version]$claudeVersion) -lt $minClaude) {
	Warn "Claude Code $claudeVersion est trop ancien pour LearningSaas (minimum $minClaude)."
	if (Ask "Le mettre a jour maintenant (claude update) ?") {
		& claude.exe update
		if ($LASTEXITCODE -ne 0) { Warn "La mise a jour a echoue : lance 'claude update' toi-meme, puis relance ce script." }
	} else { Warn "Sans mise a jour, LearningSaas refusera d'utiliser Claude Code." }
}

$status = $null
try { $status = (& claude.exe auth status) | ConvertFrom-Json } catch { }
if (-not $status -or -not $status.loggedIn) {
	Warn "Claude Code n'est pas connecte a ton compte."
	if (Ask "Te connecter maintenant (ton navigateur va s'ouvrir) ?") {
		& claude.exe auth login --claudeai
	} else {
		Warn "Pense a lancer plus tard : claude auth login --claudeai"
	}
}
if ($env:ANTHROPIC_API_KEY) {
	Warn "ANTHROPIC_API_KEY est definie : Claude Code facturera cette cle API, pas ton abonnement."
}

# --- 3. Code source -------------------------------------------------------------
if (Test-Path (Join-Path $Dir '.git')) {
	Say "Mise a jour du code dans $Dir"
	& git -C $Dir pull --ff-only
	if ($LASTEXITCODE -ne 0) { Stop-Install "Mise a jour impossible (modifications locales ?). Regle-le dans $Dir puis relance." }
} elseif ((Test-Path $Dir) -and (Get-ChildItem $Dir -Force | Select-Object -First 1)) {
	Stop-Install "Le dossier $Dir existe et n'est pas vide. Choisis un autre dossier avec -Dir."
} else {
	Say "Telechargement du code dans $Dir"
	& git clone --depth 1 $Repo $Dir
	if ($LASTEXITCODE -ne 0) { Stop-Install "Le telechargement a echoue." }
}

# --- 4. Installation et compilation --------------------------------------------
Push-Location $Dir
try {
	$serverWasRunning = [bool](Get-NetTCPConnection -LocalPort 3000 -State Listen -ErrorAction SilentlyContinue)
	if ($serverWasRunning) { Warn "LearningSaas tourne deja : je l'arrete avant de recompiler."; & powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Dir 'scripts\windows\stop.ps1') }
	Say "Installation des dependances (quelques minutes)"
	& npm.cmd ci
	if ($LASTEXITCODE -ne 0) { Stop-Install "npm ci a echoue." }
	Say "Preparation des modules"
	& npm.cmd run plugins:setup
	if ($LASTEXITCODE -ne 0) { Stop-Install "plugins:setup a echoue." }
	Say "Compilation (quelques minutes)"
	& npm.cmd run build
	if ($LASTEXITCODE -ne 0) { Stop-Install "La compilation a echoue." }
} finally { Pop-Location }

# --- 4b. Reglages par defaut (n'ecrase jamais un choix existant) -------------------
Say "Reglages par defaut : Claude Code active, lecture de fichiers fermee"
& node (Join-Path $Dir 'scripts\seed-settings.mjs')

# --- 5. Acces telephone (Tailscale), optionnel -----------------------------------
$phoneUrl = $null
if (-not $SkipPhone) {
	$ts = (Get-Command tailscale -ErrorAction SilentlyContinue).Source
	if (-not $ts -and (Test-Path "$env:ProgramFiles\Tailscale\tailscale.exe")) { $ts = "$env:ProgramFiles\Tailscale\tailscale.exe" }
	if (-not $ts) {
		Warn "Tailscale n'est pas installe : l'acces depuis ton telephone est ignore."
		Warn "Pour l'ajouter : installe Tailscale (https://tailscale.com/download), connecte-toi, puis relance ce script."
	} else {
		$info = $null
		try { $info = (& $ts status --json) | ConvertFrom-Json } catch { }
		if (-not $info -or $info.BackendState -ne 'Running') {
			Warn "Tailscale n'est pas connecte. Ouvre-le, connecte-toi, puis relance ce script pour l'acces telephone."
		} else {
			$dns = $info.Self.DNSName.TrimEnd('.')
			$serveStatus = (& $ts serve status 2>&1 | Out-String)
			$existing = [regex]::Match($serveStatus, "https://$([regex]::Escape($dns)):(\d+)[^\r\n]*\r?\n\|-- / proxy http://127\.0\.0\.1:3000").Groups[1].Value
			$port = $null
			if ($existing) { $port = [int]$existing }
			else {
				foreach ($p in 10000..10010) { if ($serveStatus -notmatch ":$p ") { $port = $p; break } }
				if (-not $port) { Stop-Install "Aucun port libre entre 10000 et 10010 pour Tailscale." }
				if (Ask "Rendre LearningSaas accessible depuis tes appareils Tailscale (tailscale serve, port $port) ? Seuls tes appareils connectes y accedent, mais sans mot de passe.") {
					& $ts serve --bg "--https=$port" 'http://127.0.0.1:3000'
					if ($LASTEXITCODE -ne 0) { Warn "tailscale serve a echoue (le HTTPS doit peut-etre etre active dans la console Tailscale : suis le lien affiche ci-dessus), puis relance."; $port = $null }
				} else { $port = $null }
			}
			if ($port) { $phoneUrl = "https://${dns}:$port" }
		}
	}
}

# --- 6. Raccourci Bureau ----------------------------------------------------------
if (-not $NoShortcut) {
	if (Ask "Creer un raccourci 'LearningSaas' sur le Bureau ?") {
		$lnk = Join-Path ([Environment]::GetFolderPath('Desktop')) 'LearningSaas.lnk'
		$shell = New-Object -ComObject WScript.Shell
		$sc = $shell.CreateShortcut($lnk)
		$sc.TargetPath = (Get-Command powershell.exe).Source
		$sc.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$(Join-Path $Dir 'scripts\windows\start.ps1')`" -Open"
		$sc.WorkingDirectory = $Dir
		$sc.IconLocation = "$(Join-Path $Dir 'scripts\windows\learningsaas.ico'),0"
		$sc.Save()
		Say "Raccourci cree : $lnk"
	}
}

# --- 7. Fin -----------------------------------------------------------------------
Write-Host ""
Say "Installation terminee."
Write-Host "    Demarrer : raccourci du Bureau, ou  powershell -ExecutionPolicy Bypass -File `"$Dir\scripts\windows\start.ps1`" -Open"
Write-Host "    Arreter  : powershell -ExecutionPolicy Bypass -File `"$Dir\scripts\windows\stop.ps1`""
Write-Host "    Mettre a jour : relance install.ps1"
if ($phoneUrl) { Write-Host "    Telephone (Tailscale active dessus) : $phoneUrl" }
Write-Host ""
Write-Host "    Premier lancement : dans LearningSaas, Settings > Providers > External CLI > Claude Code :"
Write-Host "    active-le, clique 'Check again', puis choisis un modele (sonnet)."
if (-not $NoLaunch) {
	& powershell.exe -NoProfile -ExecutionPolicy Bypass -File (Join-Path $Dir 'scripts\windows\start.ps1') -Open
}
