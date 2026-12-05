#requires -Version 5.1
<#
  Keeps the Vite site running.

  Behaviour:
  - If http://localhost:5173 already answers, the runner just watches it.
  - If it stops answering, the runner starts `npm run dev` again.
  - If Vite exits or crashes, the runner restarts it after 3 seconds.

  Start : npm run site
  Stop  : npm run site:stop
#>

$ErrorActionPreference = 'Continue'

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$logDir = Join-Path $root 'logs'
$pidFile = Join-Path $logDir 'site-runner.pid'
$logFile = Join-Path $logDir 'dev-server.log'
$siteUrl = 'http://localhost:5173'

New-Item -ItemType Directory -Force -Path $logDir | Out-Null

function Write-Log([string]$message) {
  $line = '[{0}] {1}' -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $message
  Add-Content -Path $logFile -Value $line -Encoding utf8
}

function Test-Site {
  try {
    $response = Invoke-WebRequest -Uri $siteUrl -UseBasicParsing -TimeoutSec 2
    return $response.StatusCode -ge 200 -and $response.StatusCode -lt 500
  } catch {
    return $false
  }
}

# Do not start a second runner for the same project.
if (Test-Path $pidFile) {
  $existingPid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($existingPid -and (Get-Process -Id $existingPid -ErrorAction SilentlyContinue)) {
    Write-Host "Site runner already active (PID $existingPid)."
    exit 0
  }
}

Set-Content -Path $pidFile -Value $PID -Encoding ascii
Write-Log "Site runner started (PID $PID)."

try {
  while ($true) {
    if (Test-Site) {
      Start-Sleep -Seconds 5
      continue
    }

    Write-Log 'Starting Vite dev server...'
    try {
      & npm.cmd run dev -- --host localhost --port 5173 --strictPort 2>&1 |
        ForEach-Object { Add-Content -Path $logFile -Value $_ -Encoding utf8 }
    } catch {
      Write-Log "Dev server exited: $($_.Exception.Message)"
    }

    Start-Sleep -Seconds 3
  }
} finally {
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  Write-Log 'Site runner stopped.'
}
