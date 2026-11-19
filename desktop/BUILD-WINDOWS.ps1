$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
Push-Location $Root
try {
    if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
        throw 'Node.js 24 LTS is required. Install it from https://nodejs.org/ and reopen PowerShell.'
    }
    $NodeMajor = [int]((node -p "process.versions.node.split('.')[0]").Trim())
    if ($NodeMajor -lt 22) { throw "Node.js 22 or newer is required. Detected major version $NodeMajor." }

    npm install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) { throw 'npm install failed.' }
    npm run check
    if ($LASTEXITCODE -ne 0) { throw 'JavaScript validation failed.' }
    npm run dist:win
    if ($LASTEXITCODE -ne 0) { throw 'Windows EXE build failed.' }

    Write-Host "`nMochy Music Windows EXEs created in: $Root\dist" -ForegroundColor Green
}
finally { Pop-Location }
