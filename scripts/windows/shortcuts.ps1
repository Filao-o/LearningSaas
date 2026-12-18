# Raccourcis Windows pour LearningSaas.
#
#   powershell -ExecutionPolicy Bypass -File shortcuts.ps1              icone sur le Bureau
#   powershell -ExecutionPolicy Bypass -File shortcuts.ps1 -Startup     + lancement au demarrage de Windows
#   powershell -ExecutionPolicy Bypass -File shortcuts.ps1 -NoStartup   retire le lancement au demarrage
[CmdletBinding()]
param([switch]$Startup, [switch]$NoStartup)
$ErrorActionPreference = 'Stop'

$root = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$start = Join-Path $PSScriptRoot 'start.ps1'
$icon = Join-Path $PSScriptRoot 'learningsaas.ico'
$desktopLink = Join-Path ([Environment]::GetFolderPath('Desktop')) 'LearningSaas.lnk'
$startupLink = Join-Path ([Environment]::GetFolderPath('Startup')) 'LearningSaas.lnk'

function New-AppShortcut($path, $extraArguments) {
	$shortcut = (New-Object -ComObject WScript.Shell).CreateShortcut($path)
	$shortcut.TargetPath = (Get-Command powershell.exe).Source
	$shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$start`" $extraArguments"
	$shortcut.WorkingDirectory = $root
	$shortcut.IconLocation = "$icon,0"
	$shortcut.WindowStyle = 7  # reduit : pas de fenetre qui clignote
	$shortcut.Description = 'LearningSaas'
	$shortcut.Save()
}

if ($NoStartup) {
	if (Test-Path $startupLink) { Remove-Item -LiteralPath $startupLink; Write-Host "Lancement au demarrage desactive." }
	else { Write-Host "Le lancement au demarrage n'etait pas active." }
	exit 0
}

New-AppShortcut $desktopLink '-Open'
Write-Host "Icone creee sur le Bureau : $desktopLink"
if ($Startup) {
	New-AppShortcut $startupLink '-WaitTailscale'
	Write-Host "Lancement au demarrage de Windows active : $startupLink"
}
