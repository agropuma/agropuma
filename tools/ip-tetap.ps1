# Kunci alamat IP komputer supaya tidak berubah sendiri.
# Alamat IP yang berubah membuat HP dan alat tidak bisa membuka dashboard.
# Jalankan sekali sebagai Administrator:
#   klik kanan PowerShell > Run as administrator, lalu
#   cd D:\PROJECT-KALIBER ; .\tools\ip-tetap.ps1
# Bila muncul pesan execution policy, pakai:
#   powershell -ExecutionPolicy Bypass -File .\tools\ip-tetap.ps1
#
# Ingin kembali otomatis (DHCP)? Jalankan sebagai Administrator:
#   netsh interface ip set address name="Wi-Fi" dhcp
#   netsh interface ip set dns name="Wi-Fi" dhcp

$ErrorActionPreference = "Stop"

$isAdmin = ([Security.Principal.WindowsPrincipal] `
  [Security.Principal.WindowsIdentity]::GetCurrent()
).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)

if (-not $isAdmin) {
  Write-Host "Skrip ini butuh Administrator." -ForegroundColor Yellow
  Write-Host "Klik kanan PowerShell > Run as administrator, lalu jalankan lagi." -ForegroundColor Yellow
  exit 1
}

# Kartu jaringan yang benar-benar punya jalur keluar, bukan adapter virtual.
$cfg = Get-NetIPConfiguration |
  Where-Object { $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq "Up" } |
  Select-Object -First 1

if (-not $cfg) {
  Write-Host "Tidak ada koneksi jaringan yang aktif." -ForegroundColor Red
  exit 1
}

$alias   = $cfg.InterfaceAlias
$ip      = $cfg.IPv4Address.IPAddress
$prefix  = $cfg.IPv4Address.PrefixLength
$gateway = $cfg.IPv4DefaultGateway.NextHop
# Mask dihitung dari bit, bukan dari pergeseran angka, supaya tidak salah urutan
# byte dan tidak meluap pada prefiks kecil.
$maskBits = ('1' * $prefix).PadRight(32, '0')
$mask = (@(0..3) | ForEach-Object {
  [Convert]::ToByte($maskBits.Substring($_ * 8, 8), 2)
}) -join '.'

$dns = @($cfg.DNSServer | Where-Object { $_.AddressFamily -eq 2 } |
  ForEach-Object { $_.ServerAddresses } | Where-Object { $_ })

Write-Host "Kartu  : $alias"
Write-Host "IP     : $ip/$prefix"
Write-Host "Gateway: $gateway"
Write-Host ""

$current = Get-NetIPInterface -InterfaceAlias $alias -AddressFamily IPv4
if ($current.Dhcp -eq "Disabled") {
  Write-Host "IP sudah tetap (bukan DHCP). Tidak ada yang diubah." -ForegroundColor Green
} else {
  netsh interface ip set address name="$alias" static $ip $mask $gateway | Out-Null
  Write-Host "IP dikunci: $ip" -ForegroundColor Green
}

if ($dns.Count -gt 0) {
  netsh interface ip set dns name="$alias" static $dns[0] | Out-Null
  for ($i = 1; $i -lt $dns.Count; $i++) {
    netsh interface ip add dns name="$alias" $dns[$i] index=($i + 1) | Out-Null
  }
  Write-Host "DNS    : $($dns -join ', ')"
}

Write-Host ""
Write-Host "Alamat ini tidak berubah lagi setelah komputer restart."
Write-Host "Buka dari HP: http://${ip}:3000"
Write-Host "Simpan alamat itu untuk firmware:"
Write-Host "  #define CLOUD_BASE_URL `"http://${ip}:3000`""
