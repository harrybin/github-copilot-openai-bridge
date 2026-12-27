# Quick launcher: installs deps if needed, then starts the bridge.
# Usage: .\run.ps1 [-Port 8787] [-Model auto] [-ApiKey secret]
param(
  [int]$Port = 8787,
  [string]$Model = "auto",
  [string]$ApiKey
)
Set-Location $PSScriptRoot
if (-not (Test-Path node_modules)) { npm ci --ignore-scripts --omit=dev }
if (-not $ApiKey) {
  $bytes = New-Object byte[] 32
  [Security.Cryptography.RandomNumberGenerator]::Fill($bytes)
  $ApiKey = [Convert]::ToHexString($bytes).ToLowerInvariant()
  Write-Host "BRIDGE_API_KEY=$ApiKey"
}
if ($ApiKey.Length -lt 32) { throw "ApiKey must contain at least 32 characters" }
$env:PORT = $Port
$env:DEFAULT_MODEL = $Model
$env:BRIDGE_API_KEY = $ApiKey
node server.mjs
