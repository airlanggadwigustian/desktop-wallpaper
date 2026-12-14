# setup.ps1 - install semua kebutuhan, build, lalu jalankan salah satu wallpaper
# Cara pakai: klik dua kali "jalankan-setup.bat" di folder pegboard\ atau macos\
#   (atau jalankan-setup.bat di folder ini untuk memilih)
# Semua output dicatat ke setup-log-<app>.txt di folder ini.

param(
  [Parameter(Mandatory = $true)]
  [ValidateSet('pegboard', 'macos')]
  [string]$App
)

$ErrorActionPreference = 'Stop'
$root = $PSScriptRoot
Set-Location $root

$apps = @{
  pegboard = @{ Product = 'Pegboard Wallpaper';  Bin = 'pegboard-wallpaper';  Id = 'id.airlangga.pegboardwallpaper' }
  macos    = @{ Product = 'Mac Style Wallpaper'; Bin = 'mac-style-wallpaper'; Id = 'id.airlangga.macstylewallpaper' }
}
$cfg = $apps[$App]
$other = $apps[($apps.Keys | Where-Object { $_ -ne $App })]

$log = Join-Path $root "setup-log-$App.txt"
try { Stop-Transcript | Out-Null } catch {}
Start-Transcript -Path $log -Force | Out-Null

trap {
  Write-Host "`nERROR: $_" -ForegroundColor Red
  Write-Host "Log lengkap: $log" -ForegroundColor Red
  try { Stop-Transcript | Out-Null } catch {}
  exit 1
}

function Step($t) { Write-Host "`n== $t ==" -ForegroundColor Yellow }
function Refresh-Path {
  $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' +
              [Environment]::GetEnvironmentVariable('Path', 'User') + ";$env:USERPROFILE\.cargo\bin"
}
function Has($cmd) { [bool](Get-Command $cmd -ErrorAction SilentlyContinue) }

# Jalankan program dan tampilkan semua outputnya (juga masuk ke log). Mengembalikan exit code.
function Run([string]$exe, [string[]]$argv) {
  Write-Host "> $exe $($argv -join ' ')" -ForegroundColor DarkGray
  $old = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  & $exe @argv 2>&1 | ForEach-Object { Write-Host "$_" }
  $code = $LASTEXITCODE
  $ErrorActionPreference = $old
  Write-Host "(exit code: $code)" -ForegroundColor DarkGray
  return $code
}

# ---------------------------------------------------------------- 0. Info sistem
Step "0/5 Info sistem ($($cfg.Product))"
Write-Host "Windows : $([Environment]::OSVersion.VersionString)"
Write-Host "PowerShell: $($PSVersionTable.PSVersion)"
Write-Host "Admin   : $(([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator))"
Write-Host "winget  : $(if (Has 'winget') { (winget --version) } else { 'TIDAK ADA' })"
Refresh-Path
Write-Host "rustup  : $(if (Has 'rustup') { 'ada' } else { 'belum' })"
Write-Host "cargo   : $(if (Has 'cargo') { (cargo --version) } else { 'belum' })"

if (-not (Has 'winget')) { throw "winget tidak ditemukan. Instal 'App Installer' dari Microsoft Store dulu." }

# ---------------------------------------------------------------- 1. C++ Build Tools
Step '1/5 Visual Studio C++ Build Tools'
$vswhere = "${env:ProgramFiles(x86)}\Microsoft Visual Studio\Installer\vswhere.exe"
function Find-VC {
  if (Test-Path $vswhere) {
    & $vswhere -latest -products * -requires Microsoft.VisualStudio.Component.VC.Tools.x86.x64 -property installationPath
  }
}
if (Find-VC) {
  Write-Host "Sudah terpasang: $(Find-VC)"
} else {
  Write-Host 'Menginstal Build Tools (unduhan beberapa GB, bisa 10-30 menit).'
  Write-Host 'Setujui jendela izin admin (UAC) kalau muncul.' -ForegroundColor Cyan
  $null = Run 'winget' @('install', '--id', 'Microsoft.VisualStudio.2022.BuildTools', '-e',
    '--accept-package-agreements', '--accept-source-agreements',
    '--override', '--passive --wait --norestart --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended')
  if (-not (Find-VC)) { throw 'Build Tools belum terpasang (lihat output winget di atas).' }
}

# ---------------------------------------------------------------- 2. WebView2
Step '2/5 WebView2 Runtime'
$wv = 'HKLM:\SOFTWARE\WOW6432Node\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
$wvUser = 'HKCU:\Software\Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}'
if ((Test-Path $wv) -or (Test-Path $wvUser)) {
  Write-Host 'Sudah terpasang.'
} else {
  $null = Run 'winget' @('install', '--id', 'Microsoft.EdgeWebView2Runtime', '-e', '--accept-package-agreements', '--accept-source-agreements')
}

# ---------------------------------------------------------------- 3. Rust
Step '3/5 Rust'
if (-not (Has 'rustup')) {
  $null = Run 'winget' @('install', '--id', 'Rustlang.Rustup', '-e', '--accept-package-agreements', '--accept-source-agreements')
  Refresh-Path
}
if (-not (Has 'rustup')) { throw 'rustup belum terpasang (lihat output winget di atas).' }
if ((Run 'rustup' @('default', 'stable-msvc')) -ne 0) { throw 'rustup gagal memasang toolchain stable-msvc.' }
$null = Run 'rustup' @('update', 'stable')
$null = Run 'cargo' @('--version')

# ---------------------------------------------------------------- 4. Tauri CLI
Step '4/5 Tauri CLI'
if (Test-Path "$env:USERPROFILE\.cargo\bin\cargo-tauri.exe") {
  Write-Host 'Sudah terpasang.'
} else {
  Write-Host 'Mengompilasi tauri-cli (sekali saja, sekitar 3-8 menit)...'
  # Build di folder proyek, bukan di %TEMP% (beberapa antivirus/kebijakan memblokir .exe di TEMP)
  $cliBuild = Join-Path $root '.build-tauri-cli'
  if ((Run 'cargo' @('install', 'tauri-cli', '--version', '^2', '--locked', '--target-dir', $cliBuild)) -ne 0) { throw 'Gagal menginstal tauri-cli.' }
  Remove-Item $cliBuild -Recurse -Force -ErrorAction SilentlyContinue
}

# ---------------------------------------------------------------- Versi gabungan lama
$oldDir = "$env:LOCALAPPDATA\Desktop Wallpaper"
$oldData = "$env:APPDATA\id.airlangga.desktopwallpaper\data.json"
if (Test-Path $oldData) {
  # Salin data lama (to-do, catatan, foto) ke aplikasi baru kalau belum punya data sendiri
  foreach ($a in $apps.Values) {
    $dir = "$env:APPDATA\$($a.Id)"
    if (-not (Test-Path "$dir\data.json")) {
      New-Item -ItemType Directory -Force $dir | Out-Null
      Copy-Item $oldData "$dir\data.json"
      Write-Host "Data lama disalin ke $($a.Product)."
    }
  }
  Copy-Item $oldData (Join-Path $root 'backup-data-desktop-wallpaper-lama.json') -Force
}
if (Test-Path "$oldDir\uninstall.exe") {
  Write-Host 'Menghapus aplikasi gabungan lama "Desktop Wallpaper" (datanya sudah disalin)...'
  Get-Process -Name 'desktop-wallpaper' -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Process "$oldDir\uninstall.exe" -ArgumentList '/S' -Wait
}

# ---------------------------------------------------------------- 5. Build & jalankan
Step "5/5 Build $($cfg.Product) (pertama kali sekitar 4-8 menit)"
Set-Location "$root\$App\src-tauri"
$exe = "$root\$App\src-tauri\target\release\$($cfg.Bin).exe"
$started = Get-Date
$buildOk = ((Run 'cargo' @('tauri', 'build')) -eq 0)
$exeFresh = (Test-Path $exe) -and ((Get-Item $exe).LastWriteTime -ge $started.AddMinutes(-1))
if (-not $buildOk -and -not $exeFresh) { throw 'Build gagal (lihat error cargo di atas).' }

# Tutup versi lama aplikasi ini dan wallpaper satunya (supaya tidak tumpang tindih)
Get-Process -Name $cfg.Bin, $other.Bin -ErrorAction SilentlyContinue | Stop-Process -Force

$installer = Get-ChildItem "$root\$App\src-tauri\target\release\bundle\nsis\*-setup.exe" -ErrorAction SilentlyContinue |
  Sort-Object LastWriteTime -Descending | Select-Object -First 1
$appExe = $null
if ($buildOk -and $installer) {
  Write-Host "Memasang aplikasi dari $($installer.Name)..."
  Start-Process $installer.FullName -ArgumentList '/S' -Wait
  $appExe = Get-ChildItem "$env:LOCALAPPDATA\$($cfg.Product)\*.exe" -ErrorAction SilentlyContinue |
    Where-Object { $_.Name -notlike 'uninstall*' } | Select-Object -First 1
}
if (-not $appExe) {
  Write-Host 'Installer tidak tersedia, menjalankan langsung dari folder build.' -ForegroundColor DarkYellow
  $appExe = Get-Item $exe
}

Start-Process $appExe.FullName
Write-Host "`nSelesai! $($cfg.Product) sudah jalan: $($appExe.FullName)" -ForegroundColor Green
Write-Host 'Klik kanan ikon di system tray (pojok kanan bawah) untuk menyalakan "Start with Windows".'
try { Stop-Transcript | Out-Null } catch {}
