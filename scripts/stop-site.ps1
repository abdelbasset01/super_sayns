#requires -Version 5.1
<#
  Stops the keep-alive runner started by `npm run site`.
  Uses taskkill /T to stop the runner and its Vite/node child processes.
#>

$root = Split-Path -Parent $PSScriptRoot
$pidFile = Join-Path $root 'logs\site-runner.pid'

if (-not (Test-Path $pidFile)) {
  Write-Host 'No site runner is registered.'
  exit 0
}

$runnerPid = Get-Content $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1

if (-not $runnerPid) {
  Remove-Item $pidFile -Force -ErrorAction SilentlyContinue
  Write-Host 'No site runner is registered.'
  exit 0
}

if (Get-Process -Id $runnerPid -ErrorAction SilentlyContinue) {
  & taskkill.exe /PID $runnerPid /T /F | Out-Null
  Write-Host "Site runner stopped (PID $runnerPid)."
} else {
  Write-Host "Site runner PID $runnerPid is no longer running."
}

Remove-Item $pidFile -Force -ErrorAction SilentlyContinue

# Also stop a Vite server that was already running before the supervisor
# started (the supervisor only watches such a server, it does not own it).
Start-Sleep -Milliseconds 500
$listeners = Get-NetTCPConnection -LocalPort 5173 -State Listen -ErrorAction SilentlyContinue
foreach ($listener in $listeners) {
  $process = Get-CimInstance Win32_Process -Filter "ProcessId = $($listener.OwningProcess)" -ErrorAction SilentlyContinue
  if ($process -and $process.CommandLine -match 'vite') {
    & taskkill.exe /PID $listener.OwningProcess /T /F | Out-Null
    Write-Host "Vite server stopped (PID $($listener.OwningProcess))."
  }
}
