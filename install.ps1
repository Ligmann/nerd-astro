# Nerd Astro - installs all plugins into Siril's user scripts folder (Windows).
# Usage (PowerShell):  .\install.ps1            or   .\install.ps1 cockpit
# Or simply double-click install.bat
param([string]$Only = "")
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $env:LOCALAPPDATA "siril\scripts"
New-Item -ItemType Directory -Force -Path $dest | Out-Null
$n = 0
Get-ChildItem -Path $here -Directory -Filter "nerd-astro-*" | Where-Object { $_.Name -like "*$Only*" } | ForEach-Object {
    Get-ChildItem -Path $_.FullName -Filter "*.py" | ForEach-Object {
        Copy-Item $_.FullName -Destination $dest -Force
        Write-Host "  installed $($_.Name)"
        $n++
    }
}
Write-Host "Nerd Astro: $n plugin(s) installed to: $dest"
Write-Host "In Siril: Scripts -> Reload scripts. If the plugins do not show up, add this folder in"
Write-Host "Preferences -> Scripts -> Script storage directories."
