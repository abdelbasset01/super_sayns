#requires -Version 5.1
<#
  Starts the keep-alive runner in the background (hidden PowerShell window).
  Use `npm run site:start` and `npm run site:stop`.
#>

$root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $root 'logs\site-runner.pid'

if (Test-Path $pidFile) {
  $existingPid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($existingPid -and (Get-Process -Id $existingPid -ErrorAction SilentlyContinue)) {
    Write-Host "Site runner already active (PID $existingPid)."
    exit 0
  }
}

$runner = Join-Path $PSScriptRoot 'keep-site-running.ps1'
$process = Start-Process -FilePath 'powershell.exe' `
  -ArgumentList @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$runner`"") `
  -WorkingDirectory $root `
  -WindowStyle Hidden `
  -PassThru

Start-Sleep -Milliseconds 800
Write-Host "Site runner started (PID $($process.Id))."
Write-Host "Site: http://localhost:5173"
Write-Host 'Logs: logs\dev-server.log'
