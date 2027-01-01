# Installs the setup, uses it, updates and removes it again. Meant for the workflow "Windows Setup": it ends with
# Reaper uninstalled together with its data, so don't run it on a computer that uses Reaper.
param([Parameter(Mandatory)][string]$Setup)
$ErrorActionPreference = 'Stop'

$server = 'http://localhost:3001'
$folder = "$env:LOCALAPPDATA\Programs\Reaper"
$program = "$folder\Reaper.exe"

function Assert($condition, [string]$message) {
  if (-not $condition) { throw "Failed: $message" }
  Write-Host "ok  $message"
}

function Invoke-Program([string]$file, [string[]]$arguments) {
  $process = Start-Process $file -ArgumentList $arguments -PassThru
  if (-not $process.WaitForExit(120000)) { throw "$file $arguments did not end" }
  $process.ExitCode
}

function Test-Server {
  try { (Invoke-RestMethod "$server/api/ping" -TimeoutSec 2).ok } catch { $false }
}

function Wait-Until([scriptblock]$condition, [int]$seconds = 60) {
  for ($i = 0; $i -lt $seconds; $i++) {
    if (& $condition) { return $true }
    Start-Sleep 1
  }
  $false
}

try {
  Assert ((Invoke-Program $Setup '/S') -eq 0) 'installs'
  Assert (Test-Path "$env:APPDATA\Microsoft\Windows\Start Menu\Programs\Reaper\Reaper.lnk") 'is in the start menu'

  Start-Process $program '--background'
  Assert (Wait-Until { Test-Server }) 'the server runs'
  Assert ((Invoke-WebRequest $server -UseBasicParsing).Content -match '<div id="root">') 'hands out the web app'
  Assert (Wait-Until { (Invoke-RestMethod "$server/api/status").ok }) 'finds yt-dlp and ffmpeg'
  Assert (-not (Invoke-RestMethod "$server/api/engine" -Method Post).errorKey) 'updates yt-dlp'
  Assert ((Invoke-Program $program '--background') -eq 0) 'a second start leaves the first alone'

  Set-Content "$folder\data\kept.txt" 'x'
  Assert ((Invoke-Program $Setup '/S') -eq 0) 'installs over a running one'
  Assert (Test-Path "$folder\data\kept.txt") 'keeps the data on an update'

  $listener = [Net.Sockets.TcpListener]::new([Net.IPAddress]::Loopback, 3001)
  $listener.Start()
  # Somebody would have to close the message, so only the part behind it.
  Push-Location $folder
  & "$folder\tools\node.exe" "$folder\server\start.js" '--background'
  Pop-Location
  Assert ($LASTEXITCODE -eq 3) 'notices that the port is taken'
  $listener.Stop()

  Start-Process $program '--background'
  Assert (Wait-Until { Test-Server }) 'starts after the update'
  Assert ((Invoke-Program $program '--quit') -eq 0) 'quits'
  Assert (-not (Test-Server)) 'is gone then'

  # _?= keeps the uninstaller from going on in a copy of itself that nobody can wait for.
  Assert ((Invoke-Program "$folder\Uninstall.exe" '/S', "_?=$folder") -eq 0) 'uninstalls'
  Assert (-not (Test-Path $program) -and -not (Test-Path "$folder\data")) 'leaves nothing behind'
} catch {
  Get-Content "$folder\data\server.log" -ErrorAction SilentlyContinue
  # Without a log it did not get far enough to write one.
  Push-Location $folder
  & "$folder\tools\node.exe" "$folder\server\start.js" '--quit'
  Pop-Location
  throw
}

# The port check left its own exit code behind, which the workflow would take for the result.
exit 0
