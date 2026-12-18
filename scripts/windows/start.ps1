# Demarre LearningSaas (cache, sur ce PC uniquement : 127.0.0.1:3000).
#   powershell -ExecutionPolicy Bypass -File start.ps1 [-Open]
[CmdletBinding()]
param([switch]$Open, [switch]$WaitTailscale, [int]$Port = 3000)

$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$url = "http://127.0.0.1:$Port"

function Test-Up { try { (Invoke-WebRequest -Uri "$url/" -UseBasicParsing -TimeoutSec 3).StatusCode -eq 200 } catch { $false } }

# Lance sans fenetre : un echec doit quand meme se voir.
function Fail($message) {
	Write-Host $message -ForegroundColor Red
	if ($Open) { (New-Object -ComObject WScript.Shell).Popup($message, 0, 'LearningSaas', 16) | Out-Null }
	exit 1
}

if (Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue) {
	Write-Host "LearningSaas tourne deja."
} else {
	if (-not (Test-Path (Join-Path $root '.next'))) { Fail "Application non compilee : lance d'abord install.ps1." }
	# Claude Code doit etre trouvable (claude.exe).
	$claudeDir = Join-Path $env:APPDATA 'npm\node_modules\@anthropic-ai\claude-code\bin'
	if ((Test-Path $claudeDir) -and (($env:Path -split ';') -notcontains $claudeDir)) { $env:Path = "$claudeDir;$env:Path" }
	if ($env:ANTHROPIC_API_KEY) { Write-Host "Note : ANTHROPIC_API_KEY est definie, Claude Code facturera cette cle API." -ForegroundColor Yellow }
	# Autorise le nom Tailscale de ce PC (acces telephone), s'il existe.
	$ts = (Get-Command tailscale -ErrorAction SilentlyContinue).Source
	if (-not $ts -and (Test-Path "$env:ProgramFiles\Tailscale\tailscale.exe")) { $ts = "$env:ProgramFiles\Tailscale\tailscale.exe" }
	if ($ts) {
		# Au demarrage de Windows, Tailscale peut mettre quelques secondes a etre pret.
		if ($WaitTailscale) {
			for ($i = 0; $i -lt 30; $i++) {
				try { if (((& $ts status --json) | ConvertFrom-Json).BackendState -eq 'Running') { break } } catch { }
				Start-Sleep -Seconds 2
			}
		}
		try { $dns = ((& $ts status --json) | ConvertFrom-Json).Self.DNSName.TrimEnd('.'); if ($dns) { $env:LH_ALLOWED_HOSTS = $dns } } catch { }
	}
	Start-Process -FilePath 'npm.cmd' -ArgumentList 'start', '--', '-H', '127.0.0.1', '-p', "$Port" `
		-WorkingDirectory $root -WindowStyle Hidden `
		-RedirectStandardOutput (Join-Path $root 'lh-server.log') -RedirectStandardError (Join-Path $root 'lh-server-errors.log')
	for ($i = 0; $i -lt 60 -and -not (Test-Up); $i++) { Start-Sleep -Seconds 1 }
	if (-not (Test-Up)) { Fail "Le demarrage a echoue. Regarde $root\lh-server-errors.log" }
	Write-Host "LearningSaas demarre : $url"
}
if ($Open) { Start-Process $url }
