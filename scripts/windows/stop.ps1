# Arrete LearnHarness (uniquement le serveur lance depuis ce dossier).
#   powershell -ExecutionPolicy Bypass -File stop.ps1
param([int]$Port = 3000)
$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$stopped = 0
foreach ($c in @(Get-NetTCPConnection -LocalPort $Port -State Listen -ErrorAction SilentlyContinue)) {
	$proc = Get-CimInstance Win32_Process -Filter "ProcessId=$($c.OwningProcess)"
	if ($proc -and $proc.CommandLine -like "*$root*") {
		Stop-Process -Id $c.OwningProcess -Force
		$stopped++
	} elseif ($proc) {
		Write-Host "Le port $Port est utilise par un autre programme (PID $($c.OwningProcess)) : je n'y touche pas." -ForegroundColor Yellow
	}
}
if ($stopped) { Write-Host "LearnHarness arrete." } else { Write-Host "LearnHarness ne tournait pas." }
Write-Host "Pour couper aussi l'acces telephone : tailscale serve status, puis tailscale serve --https=<port> off"
