# live.ps1: a smooth, live window of one device through scrcpy, on the right side of the screen.
# Run by the screen panel's Live button in a tab on this computer, so messages (and an ssh login
# prompt, if the machine asks for one) show there. Closing the scrcpy window ends the tab.
#
#   -Serial   the device's adb serial
#   -Machine  the Herdr machine the device is plugged into; empty for this computer.
#             Its adb server is reached through ssh: local 5038 -> its 5037, and its 27183 back
#             to here, where scrcpy listens for the video (scrcpy's "remote adb server" setup).
param(
  [Parameter(Mandatory = $true)][string]$Serial,
  [string]$Machine = "",
  [string]$Title = ""
)
$ErrorActionPreference = "Stop"

function Find-Scrcpy {
  $cmd = Get-Command scrcpy -ErrorAction SilentlyContinue
  if ($cmd) { return $cmd.Source }
  $link = Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Links\scrcpy.exe"
  if (Test-Path $link) { return $link }
  $pkg = Get-ChildItem (Join-Path $env:LOCALAPPDATA "Microsoft\WinGet\Packages") -Filter scrcpy.exe -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1
  if ($pkg) { return $pkg.FullName }
  return $null
}

$scrcpy = Find-Scrcpy
if (-not $scrcpy) {
  Write-Host "scrcpy not found. Install it with: winget install Genymobile.scrcpy"
  exit 1
}

# Right edge of the main screen, nearly full height.
Add-Type -AssemblyName System.Windows.Forms
$area = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$height = [int]($area.Height - 48)
$width = [int]($height * 0.47)
$x = [int]($area.Right - $width - 12)
$y = [int]($area.Top + 24)
if (-not $Title) { $Title = $Serial }

$sargs = @(
  "-s", $Serial, "--no-audio", "--always-on-top",
  "--window-title", "$Title (live)",
  "--window-x", $x, "--window-y", $y, "--window-height", $height
)

if (-not $Machine) {
  Write-Host "Live view of $Title. Close its window to stop."
  & $scrcpy @sargs --max-size 1600 --video-bit-rate 8M
  exit $LASTEXITCODE
}

# A device on another machine: tunnel its adb server and the video socket over ssh.
$busy = Get-NetTCPConnection -LocalPort 5038 -State Listen -ErrorAction SilentlyContinue
if ($busy) {
  Write-Host "Port 5038 is already in use (another live view?). Close it first."
  exit 1
}
Write-Host "Connecting to $Machine over ssh (adb on 5038, video on 27183)..."
Write-Host "If ssh asks you to log in, follow its link; the view starts once it is through."
$ssh = Start-Process ssh -ArgumentList @(
  "-N", "-o", "ExitOnForwardFailure=yes", "-o", "ServerAliveInterval=15",
  "-L", "5038:localhost:5037", "-R", "27183:localhost:27183", $Machine
) -NoNewWindow -PassThru

try {
  $deadline = (Get-Date).AddMinutes(3)
  while (-not (Get-NetTCPConnection -LocalPort 5038 -State Listen -ErrorAction SilentlyContinue)) {
    if ($ssh.HasExited) { Write-Host "ssh ended before the tunnel was up."; exit 1 }
    if ((Get-Date) -gt $deadline) { Write-Host "The tunnel did not come up in 3 minutes."; exit 1 }
    Start-Sleep -Milliseconds 300
  }
  Write-Host "Live view of $Title on $Machine. Close its window to stop."
  $env:ADB_SERVER_SOCKET = "tcp:localhost:5038"
  & $scrcpy @sargs --max-size 1024 --video-bit-rate 2M --max-fps 30
  exit $LASTEXITCODE
} finally {
  if (-not $ssh.HasExited) { Stop-Process -Id $ssh.Id -Force -ErrorAction SilentlyContinue }
}
