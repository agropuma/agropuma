# Todo: LCD I2C 20x4 AGROPUMA

Rencana lengkap: [plan.md](plan.md). Kode sudah ditulis di
`firmware/AGROPUMA/AGROPUMA.ino` dan compile bersih. Yang belum bisa
dicentang adalah butir yang harus dilihat langsung di alat, karena belum ada LCD
terpasang di meja kerja.

## Phase 1: Fondasi bus dan deteksi
- [x] Task 1: Deteksi LCD di bus I2C tanpa mengganggu DS3231
- [x] Task 2: Inisialisasi dan tulis teks uji sekali saat boot

## Checkpoint: Fondasi (menunggu alat)
- [ ] Serial mencetak alamat LCD yang ditemukan
- [ ] DS3231 tetap terbaca setelah LCD aktif
- [ ] Firmware tetap boot normal saat LCD dicabut

## Phase 2: Empat baris inti
- [x] Task 3: Judul dan baris mode
- [x] Task 4: Baris alat aktif dan perubahan berikutnya

## Checkpoint: Tampilan inti (menunggu alat)
- [ ] Keempat baris pas 20 kolom, tidak terpotong
- [ ] Mode siang dan malam berganti sesuai `dayStartHour` / `dayEndHour`

## Phase 3: Keadaan hidup dan peringatan
- [x] Task 5: Keadaan saat berbunyi
- [x] Task 6: Tandai override lampu manual
- [x] Task 7: Baris 1 berganti saat RTC, WiFi, atau server bermasalah

## Checkpoint: Kelengkapan (menunggu alat)
- [ ] Semua keadaan pada tabel spesifikasi pernah terlihat di layar
- [ ] Tidak ada teks terpotong di semua keadaan

## Phase 4: Efisiensi dan bukti
- [x] Task 8: Render hanya baris berubah, tiap 500 ms
- [x] Task 9: Compile dan bandingkan ukuran flash
- [x] Task 10: Pastikan kontrol tidak berubah (Compare-Object terhadap firmware PMM; uji Serial menunggu upload)

## Checkpoint: Selesai
- [x] `arduino-cli compile` sukses, ukuran flash tercatat
- [x] Perintah `BIRD`, `LED_ON`, `LED_OFF`, `ALL_OFF` masih berperilaku sama
- [x] Jadwal otomatis tetap memakai rumus yang sama
- [ ] Pengguna menyetujui hasil di alat
## Pekerjaan sesudah LCD: satu keadaan untuk semua perangkat

- [x] Heartbeat alat dipadatkan dari 30 detik ke 10 detik
- [x] Alat melaporkan `mode` (SIANG/MALAM) dan `override` (detik sisa) di heartbeat
- [x] Dashboard memakai `mode` dan `override` dari alat, bukan hitungan `localStorage`
- [x] Jadwal di alat diambil tiap 1 menit (gagal: ulangi 20 detik)
- [x] Jam panel ditulis `18:40`, tanpa detik
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run build`, `arduino-cli compile` semuanya 0
- [ ] Firmware baru diunggah ke ESP32 lewat Arduino IDE (USB), belum dikerjakan di sesi ini
- [ ] Dicek di dua perangkat sekaligus oleh pengguna

## Koreksi tampilan dan logika (7 Desember)

- [x] Hitung mundur manual hanya saat lampu menyimpang dari jadwal
- [x] Mengembalikan lampu ke keadaan otomatis menghentikan hitung mundur
- [x] Pengusir burung 10 detik, tiap 15 menit, manual juga 10 detik
- [x] Header beranda menulis AGROPUMA
- [x] Panel jam menulis WIB, bukan RTC alat atau NTP
- [x] Keterangan offline memakai waktu terakhir alat terhubung
- [x] Menu samping berisi identitas di atas dan copyright di bawah
- [x] Aksen sawah lebih tinggi (42% menjadi 58%)
- [x] Palet malam dicerahkan, tetap hijau
- [x] Halaman Pengaturan ikut mode siang dan malam
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run build`, `arduino-cli compile` semuanya 0
- [ ] Firmware baru diunggah ke ESP32 lewat Arduino IDE
- [ ] Dicek pengguna di alat

## Palet malam dan kaki menu (7 Desember)

- [x] Malam tidak lagi satu hijau gelap: kertas teal `#0e1f26`, kartu teal muda `#1b3d43`, instrumen hampir hitam `#0b1b21`
- [x] Aksen malam memakai mint `#7ad0b0` dan emas `#f0c674`, bukan hijau semua
- [x] Pendar bulan di bagian atas bidang malam
- [x] Siang tetap krem hangat `#f5f2e7` dengan hijau tua `#142f1f`
- [x] Kaki menu hanya AGROPUMA dan © 2026, rata tengah, tanpa nama panjang
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run build` semuanya 0
- [x] Deploy 47815369907 sukses, CSS produksi memuat `#0e1f26`, `#7ad0b0`, `#f0c674`
- [ ] Dilihat pengguna di ponsel dan laptop

## Nama SIHAMA untuk pameran (sementara)

Pameran selesai, semua dikembalikan ke AGROPUMA.

- [x] `BRANDING.productName` menjadi SIHAMA saat pameran, judul tab ikut berubah
- [x] Header beranda membaca `BRANDING`, tidak lagi tulisan tetap
- [x] Nama alat di toast menjadi "SIHAMA 1" saat pameran, `id` tetap `AGROPUMA1`
- [x] Firmware baru `firmware/SIHAMA/SIHAMA.ino`, baris pertama LCD menulis SIHAMA
- [x] Alamat cloud, rute API, dan namespace Preferences tetap agropuma
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run build` semuanya 0
- [x] Compile `firmware/SIHAMA/SIHAMA.ino` berhasil (1192957 byte, 91%)
- [x] Dikembalikan: `productName` AGROPUMA, label alat "AGROPUMA 1", folder `firmware/SIHAMA` dihapus
- [ ] Firmware `firmware/AGROPUMA/AGROPUMA.ino` diunggah ulang lewat Arduino IDE supaya LCD kembali menulis AGROPUMA

## Keterangan terhubung (8 Desember)

- [x] Saat alat melapor, panel jam menulis "Langsung terhubung ke alat"
- [x] "Terakhir terhubung ... lalu" hanya muncul saat alat berhenti melapor
- [x] "Belum pernah terhubung" tetap untuk alat yang belum pernah melapor
- [x] Ambang offline tidak diubah (server 90 detik, layar 4 detik)
- [x] Diuji dengan heartbeat lokal: teks panel berubah sesuai keadaan
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run build` semuanya 0
- [x] Deploy 47999252040 sukses, berkas JS produksi memuat teks baru
- [ ] Dilihat pengguna saat alat benar-benar online

## Nama SIPADU (8 Desember)

- [x] `productName` SIPADU, `productLongName` "Sinergi Cahaya dan Gerak untuk Perlindungan Tanaman Padi"
- [x] Header, menu, kaki menu, dan judul tab ikut berubah
- [x] Kalimat kepanjangan di menu dibuat rata dua baris (`text-balance`)
- [x] Label alat di toast menjadi "SIPADU 1", `id` tetap `AGROPUMA1`
- [x] LCD firmware di repo menulis SIPADU, sesuai yang sudah terpasang di alat
- [x] Alamat web, rute API, dan kunci penyimpanan tetap agropuma
- [x] Kredensial WiFi lokal tidak dicatat di git (repo publik)
- [x] `npx tsc --noEmit`, `npm run lint`, `npm run build` semuanya 0
- [x] Deploy 48038303537 dan 48038512961 sukses, produksi memuat SIPADU
- [ ] Dilihat pengguna di ponsel
