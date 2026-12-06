# AGROPUMA

Dashboard kendali **AGROPUMA 1**: pengusir burung dan lampu wereng untuk satu petak sawah.

Nama produk sementara masih AGROPUMA. Seluruh teks identitas produk diambil dari satu
file, `src/lib/branding.ts`, jadi saat nama final ditentukan cukup ubah file itu.

## Isi sistem

| Bagian | Fungsi |
|---|---|
| `src/app` | Halaman beranda (keadaan alat + kendali manual) dan pengaturan |
| `src/app/api` | Jembatan antara dashboard dan Firebase |
| `src/lib` | Jadwal mode, penyimpanan Firebase, notifikasi Telegram |
| `firmware/AGROPUMA_LOCAL` | Firmware ESP32 untuk server lokal |

Alur data:

```
ESP32  --heartbeat 30s-->  /api/gateway/status      --> Firebase gateway/status/AGROPUMA1
ESP32  --poll 2s------->  /api/gateway/command/pending
ESP32  --ACK----------->  /api/gateway/command/pending  (POST)
ESP32  --jadwal 5m----->  /api/agropuma/schedule      --> Firebase settings/agropuma/schedule
ESP32  --jam 6j-------->  /api/time                 (sinkronisasi RTC)
Web    --poll 2s------->  /api/gateway/status
Web    --perintah------>  /api/gateway/command      --> Firebase gateway/commands/AGROPUMA1
```

## Menjalankan di lokal

```powershell
cd D:\PROJECT-KALIBER
npm install
npm run dev
```

Buka `http://localhost:3000`.

Server mendengarkan di `0.0.0.0`, jadi alat dan HP di jaringan yang sama bisa
mengakses `http://192.168.1.8:3000` (cek IP dengan `ipconfig`; alamat ini bisa
berubah karena DHCP).

Agar HP bisa membuka halaman, Windows Firewall harus mengizinkan port 3000. Ini
butuh Administrator sekali saja:

```powershell
# PowerShell yang dibuka dengan Run as administrator
cd D:\PROJECT-KALIBER
.\tools\izin-lan.ps1
```

Jaringan Wi-Fi di komputer ini berprofil **Public**, yang secara bawaan menolak
semua koneksi masuk. Skrip di atas membuka port 3000 khusus untuk subnet lokal.

## Mengisi Firebase

Dashboard memakai Firebase Realtime Database sebagai perantara. Tanpa konfigurasi,
web tetap terbuka tetapi semua perangkat tampil **Offline**.

1. Buat project di https://console.firebase.google.com
2. Aktifkan **Realtime Database** (bukan Firestore)
3. Buka **Project settings > Your apps > Web app**, salin konfigurasinya
4. Isi `.env.local`:

```dotenv
NEXT_PUBLIC_FIREBASE_API_KEY=...
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
NEXT_PUBLIC_FIREBASE_DATABASE_URL=https://<project>-default-rtdb.asia-southeast1.firebasedatabase.app
NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
NEXT_PUBLIC_FIREBASE_APP_ID=...
```

5. Restart `npm run dev`

Struktur data yang dipakai:

```
gateway/status/AGROPUMA1            heartbeat dan state aktuator terakhir
gateway/commands/AGROPUMA1/<id>     antrean perintah
gateway/events/AGROPUMA1/<push>     riwayat kejadian
settings/agropuma/schedule          jam mode siang dan malam
telegram/lastNotification/...     penanda agar notifikasi tidak berulang
```

## Notifikasi Telegram (opsional)

Isi `TELEGRAM_BOT_TOKEN` dan `TELEGRAM_CHAT_ID` di `.env.local`. Bila dibiarkan
kosong, dashboard tetap berjalan tanpa notifikasi.

## Firmware

Buka `firmware/AGROPUMA_LOCAL/AGROPUMA_LOCAL.ino` di Arduino IDE. Di bagian atas file:

```cpp
#define WIFI_SSID     "Shell Ecomarathon"
#define WIFI_PASSWORD "nopassword"

#define USE_TLS 0
#define CLOUD_BASE_URL "http://192.168.1.8:3000"
```

- `WIFI_SSID` dan `WIFI_PASSWORD`: jaringan tempat alat dipasang.
- `CLOUD_BASE_URL`: alamat komputer yang menjalankan `npm run dev`. Ganti IP bila
  IP komputer berubah (`ipconfig`).
- Setelah dashboard di-deploy ke domain HTTPS, ubah dua baris terakhir menjadi:

```cpp
#define USE_TLS 1
#define CLOUD_BASE_URL "https://domain-anda.com"
```

Board: **ESP32 Dev Module**. Library: **RTClib** (Adafruit).

Catatan: Windows Firewall harus mengizinkan koneksi masuk ke port 3000, kalau
tidak heartbeat dari ESP32 akan ditolak.

## Ganti nama produk

Ubah `src/lib/branding.ts`:

```ts
export const BRANDING = {
  productName: "NAMA_BARU",
  productLongName: "...",
  ...
};
```

`layout.tsx`, header, menu, dan halaman pengaturan membaca nilai ini.

`telegramUrl` sengaja dibiarkan kosong. Selama kosong, tautan grup Telegram di
beranda tidak ditampilkan. Isi dengan tautan grup milik Anda sendiri agar muncul.
