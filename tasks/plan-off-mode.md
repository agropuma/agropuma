# Implementation Plan: Mode Mati Total (3 Mode Terjadwal)

Sumber kebutuhan: permintaan SMKN 5 Jember melalui pengguna, 11 Desember 2026.

## Overview

Menambahkan **Mode Mati Total** opsional pada jadwal otomatis SIPADU.
- Jika **Mati Total nonaktif**: perilaku sama seperti sekarang (2 mode: Siang dan Malam, saling melengkapi 24 jam).
- Jika **Mati Total aktif**: ada 3 rentang waktu dalam 24 jam (**Siang**, **Malam**, **Mati Total**) yang saling bersambung/tidak bertabrakan (contoh: Siang `05:30–17:00`, Malam `17:00–00:00`, Mati Total `00:00–05:30`). Pada mode Mati Total, baik pengusir burung maupun lampu wereng berada dalam kondisi nonaktif/padam.

## Catatan Penting: Ketergantungan Firmware

Saat ini firmware di alat hanya membaca `dayStart` dan `dayEnd` (jam bulat) dan hanya mengenal 2 mode (`SIANG` dan `MALAM`).
- **Website & API** dapat langsung diperbarui dan di-deploy.
- **Alat fisik** baru akan benar-benar menjalankan mode Mati Total (serta presisi menit seperti `05:30`) setelah firmware `firmware/AGROPUMA/AGROPUMA.ino` diperbarui dan di-upload ke ESP32.

## Architecture Decisions

1. **Skema Jadwal Baru (`AgropumaSchedule`):**
   - `dayStart`: `HH:MM` (contoh `"05:30"` atau `"06:00"`)
   - `dayEnd`: `HH:MM` (contoh `"17:00"` atau `"18:00"`)
   - `offEnabled`: `boolean` (default `false`)
   - `offStart`: `HH:MM` (contoh `"00:00"`)
   - `offEnd`: `HH:MM` (contoh `"05:30"`)
   - **Backward-compatible**: jika data lama hanya punya `{ dayStart, dayEnd }`, otomatis dianggap `offEnabled: false`.

2. **Aturan Sinkronisasi & Anti-Tabrakan (24 Jam):**
   - Semua rentang waktu dihitung dalam menit `0..1439` dengan dukungan lintas tengah malam (`start > end`, misal `18:00–06:00` atau `22:00–05:30`).
   - Saat `offEnabled = false`: `Malam` otomatis = kebalikan `Siang` (`dayEnd` sampai `dayStart`).
   - Saat `offEnabled = true`:
     - `Siang` (`dayStart`–`dayEnd`) dan `Malam` (`dayEnd`–`offStart`) dan `Mati Total` (`offStart`–`offEnd`, dengan `offEnd = dayStart` atau divalidasi tidak tumpang tindih dengan `Siang` dan `Malam`).
     - Validasi di server (`isValidAgropumaSchedule`) dan di UI: menolak jika ada irisan waktu antar mode atau durasi mode 0 menit.

3. **UI Halaman Pengaturan (`/pengaturan`):**
   - Menambahkan sakelar/toggle **"Gunakan mode mati total"**.
   - Saat toggle **mati**: hanya tampil pengaturan **Mode Siang** (Mulai – Selesai) dan ringkasan **Mode Malam** (otomatis sisanya), persis seperti sekarang.
   - Saat toggle **aktif**: tampil pilihan jam untuk **Mode Mati Total** (Mulai – Selesai), **Mode Siang**, dan **Mode Malam** dengan validasi langsung jika jadwal bertabrakan sebelum tombol Simpan aktif.
   - Pilihan waktu mendukung kelipatan 30 menit (misal `05:30`, `06:00`, ..., `23:30`) agar kebutuhan `05:30–17:00` terpenuhi tanpa membuat dropdown terlalu panjang.

4. **Tampilan Beranda (`/`) & Panel Jam:**
   - `getAgropumaMode()` mengembalikan `"Siang" | "Malam" | "Mati Total"`.
   - Saat mode `"Mati Total"`:
     - Panel utama menampilkan status **Mati Total** (tema gelap/malam).
     - Baris pemantauan: Pengusir burung **Nonaktif**, Lampu wereng **Padam**.

## Task List

### Phase 1: Model Jadwal & Validasi (Web + API)
- [ ] Task 1: Perbarui tipe `AgropumaSchedule`, `getAgropumaMode()`, dan fungsi validasi anti-tabrakan 3 mode di `src/lib/agropumaSchedule.ts`.
- [ ] Task 2: Perbarui `src/lib/agropumaScheduleStore.ts` dan `src/app/api/agropuma/schedule/route.ts` untuk menyimpan & memvalidasi `offEnabled`, `offStart`, `offEnd` (tetap kompatibel dengan data lama).

### Checkpoint: Phase 1
- [ ] `npx tsc --noEmit` lulus tanpa error.

### Phase 2: Antarmuka Pengguna (Pengaturan & Beranda)
- [ ] Task 3: Perbarui `src/app/pengaturan/page.tsx` dengan toggle Mode Mati Total, pilihan jam kelipatan 30 menit, dan validasi sinkronisasi 3 mode.
- [ ] Task 4: Perbarui `src/app/page.tsx` dan `src/components/ModePanel.tsx` untuk menampilkan mode `"Mati Total"` serta status aktuator nonaktif/padam.

### Checkpoint: Phase 2
- [ ] `npx tsc --noEmit`, `npm run lint`, dan `npm run build` lulus.
- [ ] Uji simpan jadwal 2 mode dan 3 mode di `/pengaturan` serta tampilan di `/`.

### Phase 3: Firmware ESP32 (Opsional jika ada akses upload)
- [ ] Task 5: Perbarui `firmware/AGROPUMA/AGROPUMA.ino` untuk membaca `offEnabled`, `offStart`, `offEnd` (presisi menit), menambah state `MATI_TOTAL` (relay lampu & pengusir mati), dan menampilkannya di LCD & heartbeat.
- [ ] Task 6: Compile firmware dengan `arduino-cli` dan verifikasi ukuran flash.

## Risks and Mitigations
| Risk | Impact | Mitigation |
|---|---|---|
| Alat di SMK belum di-upload ulang | Mode Mati Total hanya tampil di web, alat fisik tetap Siang/Malam | Dokumentasikan dengan jelas; siapkan firmware siap upload jika pihak SMK ingin mem-flash |
| Jadwal lintas tengah malam (misal Malam `17:00–00:00`, Mati `00:00–05:30`) | Salah hitung jika hanya pakai `start < end` | Gunakan aritmetika modulo 1440 menit untuk semua pengecekan rentang dan irisan |
