$ErrorActionPreference = 'Stop'

Write-Host 'Mochy Desktop — Windows installer build' -ForegroundColor Green
if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
  throw 'Node.js was not found. Install Node.js 22 or newer, then reopen PowerShell.'
}
if (-not (Test-Path 'node_modules')) {
  npm install
  if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
}
npm run dist:win
if ($LASTEXITCODE -ne 0) { throw 'The Windows installer build failed.' }
Write-Host 'Installer output: release\Mochy-Desktop-Setup-0.1.0.exe' -ForegroundColor Green
