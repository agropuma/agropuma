# Izinkan HP di jaringan yang sama membuka dashboard AGROPUMA.
# Jalankan sekali sebagai Administrator:
#   klik kanan PowerShell > Run as administrator, lalu
#   cd D:\PROJECT-KALIBER ; .\tools\izin-lan.ps1
# Bila muncul pesan execution policy, pakai:
#   powershell -ExecutionPolicy Bypass -File .\tools\izin-lan.ps1

$ErrorActionPreference = "Stop"

$isAdmin = ([Security.Principal.WindowsPrincipal] `
  [Security.Principal.WindowsIdentity]::GetCurrent()
).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
  Write-Host "Skrip ini butuh Administrator." -ForegroundColor Yellow
  Write-Host "Klik kanan PowerShell > Run as administrator, lalu jalankan lagi." -ForegroundColor Yellow
  exit 1
}

$ruleName = "AGROPUMA dashboard 3000"

$existing = Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue
if ($existing) {
  Write-Host "Aturan sudah ada: $ruleName" -ForegroundColor Green
} else {
  New-NetFirewallRule `
    -DisplayName $ruleName `
    -Direction Inbound `
    -Protocol TCP `
    -LocalPort 3000 `
    -Action Allow `
    -Profile Private, Public `
    -RemoteAddress LocalSubnet | Out-Null
  Write-Host "Aturan dibuat: port 3000 terbuka untuk jaringan lokal." -ForegroundColor Green
}

# Alamat yang dipakai harus alamat kartu jaringan yang benar-benar punya
# jalur ke luar, bukan adapter virtual (VPN, Hyper-V, Tailscale).
$ip = (Get-NetIPConfiguration |
  Where-Object { $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq "Up" } |
  Select-Object -First 1).IPv4Address.IPAddress

Write-Host ""
Write-Host "Buka dari HP: http://${ip}:3000"
Write-Host "Kalau tetap gagal, cek apakah HP dan komputer ada di WiFi yang sama."