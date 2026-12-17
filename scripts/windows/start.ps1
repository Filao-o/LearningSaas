# Demarre LearnHarness (cache, sur ce PC uniquement : 127.0.0.1:3000).
#   powershell -ExecutionPolicy Bypass -File start.ps1 [-Open]
[CmdletBinding()]
param([switch]$Open, [int]$Port = 3000)

$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$url = "http://127.0.0.1:$Port"

function Test-Up { try { (Invoke-WebRequest -Uri "$url/" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { $false } }

if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
	Write-Host "LearnHarness tourne deja."
} else {
	if (-not (Test-Path (Join-Path $root '.next'))) { Write-Host "Application non compilee : lance d'abord install.ps1." -ForegroundColor Red; exit 1 }
	# Claude Code doit etre trouvable (claude.exe).
	$claudeDir = Join-Path $env:APPDATA 'npm\node_modules\@anthropic-ai\claude-code\bin'
	if ((Test-Path $claudeDir) -and (($env:Path -split ';') -notcontains $claudeDir)) { $env:Path = "$claudeDir;$env:Path" }
	if ($env:ANTHROPIC_API_KEY) { Write-Host "Note : ANTHROPIC_API_KEY est definie, Claude Code facturera cette cle API." -ForegroundColor Yellow }
	# Autorise le nom Tailscale de ce PC (acces telephone), s'il existe.
	$ts = (Get-Command tailscale -ErrorAction SilentlyContinue).Source
	if (-not $ts -and (Test-Path "$env:ProgramFiles\Tailscale\tailscale.exe")) { $ts = "$env:ProgramFiles\Tailscale\tailscale.exe" }
	if ($ts) {
		try { $dns = ((& $ts status --json) | ConvertFrom-Json).Self.DNSName.TrimEnd('.'); if ($dns) { $env:LH_ALLOWED_HOSTS = $dns } } catch { }
	}
	Start-Process -FilePath 'npm.cmd' -ArgumentList 'start', '--', '-H', '127.0.0.1', '-p', "$Port" `
		-WorkingDirectory $root -WindowStyle Hidden `
		-RedirectStandardOutput (Join-Path $root 'lh-server.log') -RedirectStandardError (Join-Path $root 'lh-server-errors.log')
	for ($i = 0; $i -lt 60 -and -not (Test-Up); $i++) { Start-Sleep -Seconds 1 }
	if (-not (Test-Up)) { Write-Host "Le demarrage a echoue. Regarde $root\lh-server-errors.log" -ForegroundColor Red; exit 1 }
	Write-Host "LearnHarness demarre : $url"
}
if ($Open) { Start-Process $url }
