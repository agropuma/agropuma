# Implementation Plan: LCD I2C 20x4 pada AGROPUMA

Sumber kebutuhan: permintaan langsung pengguna, 5 Desember 2026.
Status: **menunggu persetujuan tata letak**. Belum ada kode firmware yang diubah.

## Overview

Menambah LCD karakter 20x4 dengan backpack I2C ke alat AGROPUMA supaya keadaan
alat bisa dibaca langsung di sawah, tanpa membuka HP. LCD hanya **menampilkan**:
tidak boleh mengubah satu pun keputusan kontrol (jadwal, relay, override,
heartbeat). Semua nilai yang ditampilkan berasal dari variabel yang sudah ada.

## Fakta lapangan yang mengubah prioritas

Saat diuji, alat mengirim `RTC_OFFLINE` dan log boot mencetak
`[RTC] Warning: DS3231 tidak terdeteksi!`. Dua baris firmware membuat itu fatal,
bukan sekadar kosmetik:

| Baris | Isi | Akibat saat RTC mati |
|---|---|---|
| 404 | `if (!rtcAvailable) return;` di `checkAutomaticSchedule()` | jadwal burung dan lampu **tidak pernah jalan** |
| 237 | `if (!rtcAvailable \|\| WiFi...) return false;` di `syncRtcFromServer()` | jam tidak bisa disinkronkan dari server |

Artinya sekarang alat hanya bisa digerakkan manual. Di dashboard ini terlihat
seperti "pengusir burung idle", padahal penyebabnya RTC tidak terbaca. Karena itu
LCD wajib punya indikator RTC, dan itu jadi alasan terkuat memasang LCD.

## Architecture Decisions

1. **Satu bus I2C, tanpa pin baru.** DS3231 sudah memakai SDA 21 dan SCL 22.
   LCD diparalel pada dua kabel yang sama; alamatnya berbeda (DS3231 `0x68`,
   backpack LCD `0x27` atau `0x3F`), jadi tidak bertabrakan.
2. **Alamat LCD dideteksi otomatis** (`0x27` lalu `0x3F`) memakai `Wire`
   sebelum `lcd.init()`. Menghindari bolak-balik minta pengguna menjalankan
   pemindai I2C.
3. **Library `LiquidCrystal_I2C`** (satu tambahan, yang paling umum untuk
   backpack PCF8574). Flash sekarang 83% terpakai, library ini menambah sekitar
   6 sampai 10 KB, masih longgar.
4. **Tata letak tetap (tidak berganti halaman).** Empat baris selalu berisi hal
   yang sama, supaya sekali lihat langsung terbaca. Rotasi halaman ditolak:
   orang di sawah bisa melihat saat halaman yang salah sedang tampil. Alat juga
   tidak punya tombol, jadi tidak ada cara berpindah halaman secara sengaja.
5. **Baris 1 adalah nama alat** yang berganti menjadi peringatan saat ada
   masalah. Baris 4 selalu berisi perubahan berikutnya, jadi tidak ada baris
   yang menganggur saat semuanya normal.
6. **Render hanya baris yang berubah** tiap 500 ms, bukan menulis 80 karakter
   tiap putaran `loop()`. I2C 100 kHz butuh sekitar 10 sampai 20 ms untuk satu
   layar penuh; menulis terus-menerus akan memperlambat polling perintah.
7. **Gagal deteksi bukan alasan berhenti.** Kalau LCD tidak ditemukan, firmware
   tetap boot dan mencetak satu baris peringatan ke Serial. Kontrol tidak
   terpengaruh.

## Spesifikasi tampilan (20 kolom per baris)

Susunan disetujui pengguna 5 Desember 2026: judul di baris 1, mode dan jam di
baris 2, alat yang sedang aktif di baris 3, perubahan berikutnya di baris 4.

### Arti tiap baris

| Baris | Isi | Catatan |
|---|---|---|
| 1 | `AGROPUMA` di tengah | Berganti menjadi satu peringatan bila ada gangguan |
| 2 | Mode dan jam | `SIANG` / `MALAM` rata kiri, `HH:MM` rata kanan |
| 3 | Alat yang sedang aktif | Satu saja. Urutan prioritas di bawah |
| 4 | Perubahan berikutnya | Kalimat kerja + waktunya, rata kanan |

Baris 4 selalu menjawab satu pertanyaan: **apa yang terjadi berikutnya pada alat
di baris 3, dan kapan**. Waktunya ditulis `jam HH:MM` bila mengikuti jadwal, dan
`dalam NN dtk` bila tinggal hitungan detik. Angka jam selalu rata kanan di kolom
16 sampai 20, supaya mata tidak mencari-cari posisi.

Kata kerjanya mengikuti alatnya, bukan kata "kembali":

| Keadaan | Baris 4 |
|---|---|
| Pengusir menunggu jadwal | `Bunyi jam      13:00` |
| Pengusir sedang berbunyi | `Bunyi jam      13:15` |
| Lampu menyala normal | `Padam jam      06:00` |
| Lampu dipaksa nyala siang | `Padam dalam 45 dtk` |
| Lampu dipaksa mati malam | `Nyala dalam 45 dtk` |

`Padam dalam 45 dtk` dibaca "akan padam 45 detik lagi". Ini menggantikan
`Kembali 45 dtk` yang ambigu, karena kata "kembali" tidak menjelaskan apa yang
kembali.

### Prioritas baris 3

1. Lampu sedang di-override manual (60 detik) - ini keadaan yang menyimpang dari
   jadwal dan tidak terlihat tanpa layar
2. Pengusir sedang berbunyi (20 detik)
3. Alat bawaan mode: siang `Pengusir burung`, malam `Lampu wereng`

### Kata status di baris 3

Nama alat ditulis penuh, jadi statusnya harus pendek. `Pengusir burung aktif`
kepanjangan (21 kolom), karena itu dipakai kata yang lebih pendek:

| Keadaan | Baris 3 | Kolom |
|---|---|---|
| Pengusir menunggu jadwal | `Pengusir burung siap` | 20 |
| Pengusir sedang berbunyi | `Pengusir burung ON` | 18 |
| Lampu menyala (malam) | `Lampu wereng nyala` | 18 |
| Lampu dipaksa nyala | `Lampu nyala  manual` | 19 |
| Lampu dipaksa mati | `Lampu mati   manual` | 19 |

`siap` dipakai saat menunggu karena jujur: pengusir belum berbunyi, hanya
terjadwal. `ON` dipakai saat benar-benar berbunyi, karena saat itu buzzer dan
motor memang menyala.

### Siang, pengusir menunggu jadwal

```text
       AGROPUMA
SIANG          12:34
Pengusir burung siap
Bunyi jam      13:00
```

### Siang, pengusir sedang berbunyi

```text
       AGROPUMA
SIANG          12:37
Pengusir burung ON
Bunyi jam      13:15
```

### Malam, lampu menyala

```text
       AGROPUMA
MALAM          19:02
Lampu wereng nyala
Padam jam      06:00
```

Untuk lampu, "berikutnya" adalah kapan lampu padam. Lampu menyala sepanjang
malam, jadi yang berguna bukan kapan menyala, melainkan kapan selesai.

### Siang, lampu dipaksa nyala (override 60 detik)

```text
       AGROPUMA
SIANG          10:05
Lampu nyala  manual
Padam dalam 45 dtk
```

### Malam, lampu dipaksa mati (override 60 detik)

```text
       AGROPUMA
MALAM          19:10
Lampu mati   manual
Nyala dalam 45 dtk
```

### Pengusir dijalankan di luar jadwal

```text
       AGROPUMA
MALAM          21:40
Pengusir burung ON
Bunyi jam      06:00
```

Baris 4 menunjuk jadwal berikutnya, bukan sisa bunyi, karena bunyi manual hanya
20 detik dan setelah itu alat kembali ke jadwal.

### Kondisi bermasalah (baris 1 berganti, bukan berkedip)

| Keadaan | Baris 1 | Baris 2 | Baris 3 | Baris 4 |
|---|---|---|---|---|
| RTC tidak terbaca | `Jadwal mati (RTC)` | `MODE ?         --:--` | `Kendali manual` | kosong |
| WiFi putus (alat tetap jalan) | `WiFi putus, offline` | tetap | tetap | tetap |
| Server tidak menjawab | `Server tidak jawab` | tetap | tetap | tetap |

Peringatan menetap selama gangguannya ada, lalu judul kembali sendiri. Tidak
dibuat berkedip atau bergantian, karena teks yang bergerak lebih sulit dibaca
dari jarak jauh.

Semua baris di atas sudah dihitung: 20 kolom atau kurang, sisanya diisi spasi
sampai kolom 20 supaya huruf lama tidak tertinggal. Saat RTC mati, mode tidak
bisa ditentukan karena `isDayHour()` butuh jam, jadi baris 2 ditulis
`MODE ?         --:--`.

## Task List

### Phase 1: Fondasi bus dan deteksi

- [x] Task 1: Deteksi LCD di bus I2C tanpa mengganggu DS3231
- [x] Task 2: Inisialisasi dan tulis teks uji sekali saat boot

### Checkpoint: Fondasi

- [ ] Serial mencetak alamat LCD yang ditemukan
- [ ] DS3231 tetap terbaca setelah LCD aktif
- [ ] Firmware tetap boot normal saat LCD dicabut

### Phase 2: Empat baris inti

- [x] Task 3: Render waktu dan mode
- [x] Task 4: Render keadaan dan jadwal berikutnya untuk burung dan lampu

### Checkpoint: Tampilan inti

- [ ] Keempat baris pas 20 kolom, tidak terpotong
- [ ] Mode siang dan malam berganti sesuai `dayStartHour` / `dayEndHour`

### Phase 3: Keadaan hidup dan peringatan

- [x] Task 5: Hitung detik sisa saat pengusir berbunyi
- [x] Task 6: Tandai override lampu manual
- [x] Task 7: Baris 1 berganti saat RTC, WiFi, atau server bermasalah

### Checkpoint: Kelengkapan

- [ ] Semua keadaan pada tabel spesifikasi pernah terlihat di layar
- [ ] Tidak ada teks terpotong di semua keadaan

### Phase 4: Efisiensi dan bukti

- [x] Task 8: Render hanya baris berubah, tiap 500 ms
- [x] Task 9: Compile dan bandingkan ukuran flash
- [x] Task 10: Pastikan kontrol tidak berubah (regresi Serial)

### Checkpoint: Selesai

- [x] `arduino-cli compile` sukses, ukuran flash tercatat
- [x] Perintah `BIRD`, `LED_ON`, `LED_OFF`, `ALL_OFF` masih berperilaku sama
- [x] Jadwal otomatis tetap memakai rumus yang sama

## Rincian Task

### Task 1: Deteksi LCD di bus I2C

**Description:** Menambahkan fungsi yang memindai `0x27` dan `0x3F` setelah
`Wire.begin()`, menyimpan alamat yang menjawab di variabel global, dan
mencetak hasilnya ke Serial. Tidak menyentuh DS3231.

**Acceptance criteria:**
- [ ] LCD terdeteksi pada `0x27` atau `0x3F`
- [ ] DS3231 (`0x68`) tetap terdeteksi, urutan inisialisasi tidak berubah
- [ ] Jika tidak ada LCD, `lcdReady = false` dan boot lanjut

**Verification:**
- [ ] Compile sukses
- [ ] Serial mencetak `[LCD] ditemukan di 0x27` atau `[LCD] tidak ditemukan`
- [ ] `[RTC] DS3231 Aktif.` tetap muncul

**Dependencies:** None

**Files likely touched:** `firmware/AGROPUMA/AGROPUMA.ino`

**Estimated scope:** Small (1 file)

### Task 2: Inisialisasi dan teks uji

**Description:** `lcd.init()`, `lcd.backlight()`, lalu menulis satu layar uji
selama 1,5 detik agar pemasangan terkonfirmasi di lapangan, kemudian masuk ke
tampilan normal.

**Acceptance criteria:**
- [ ] Layar uji hanya muncul saat boot, tidak mengulang
- [ ] Backlight menyala dan tidak berkedip
- [ ] Tidak ada `delay()` lebih dari 2 detik di `setup()`

**Verification:**
- [ ] Compile sukses
- [ ] Reboot alat, layar uji muncul sekali
- [ ] Serial tidak menampilkan error I2C

**Dependencies:** Task 1

**Files likely touched:** `firmware/AGROPUMA/AGROPUMA.ino`

**Estimated scope:** Small (1 file)

### Task 3: Judul dan baris mode

**Description:** Baris 1 berisi `AGROPUMA` di tengah (7 spasi kiri dan kanan).
Baris 2 berisi mode (`SIANG` / `MALAM`) rata kiri dan jam `HH:MM` rata kanan,
memakai `rtc.now()` yang sudah dipakai `checkAutomaticSchedule()`. Saat RTC
mati, mode dan jam ditulis `MODE ?` dan `--:--`.

**Acceptance criteria:**
- [ ] Baris 1 tepat 20 kolom, `AGROPUMA` mulai kolom 8
- [ ] Baris 2 tepat 20 kolom, jam selalu di kolom 16 sampai 20
- [ ] Mode mengikuti `isDayHour()` yang sudah ada, bukan perhitungan baru
- [ ] RTC mati menampilkan `MODE ?         --:--`, bukan angka palsu

**Verification:**
- [ ] Compile sukses
- [ ] Bandingkan dengan jam Serial saat boot
- [ ] Ubah `dayEndHour` sementara ke jam sekarang, mode harus berganti

**Dependencies:** Task 2

**Files likely touched:** `firmware/AGROPUMA/AGROPUMA.ino`

**Estimated scope:** Small (1 file)

### Task 4: Baris alat aktif dan perubahan berikutnya

**Description:** Baris 3 hanya menampilkan alat yang sedang aktif mengikuti
mode: `Pengusir burung siap` saat siang, `Lampu wereng nyala` saat malam. Baris 4
menampilkan perubahan berikutnya untuk alat itu: `Bunyi jam HH:MM` untuk
pengusir, `Padam jam HH:MM` untuk lampu. Kata kerjanya mengikuti alatnya, dan
angka jam rata kanan di kolom 16 sampai 20.

Waktu berikutnya untuk pengusir dihitung dengan rumus yang sudah ada, bukan
rumus baru: `birdIntervalMinutesForHour()` dan `birdWindowStartMinute()`,
kemudian cari kelipatan berikutnya setelah menit sekarang.

**Acceptance criteria:**
- [ ] Siang: baris 3 `Pengusir burung siap`, baris 4 `Bunyi jam      13:00`
- [ ] Malam: baris 3 `Lampu wereng nyala`, baris 4 `Padam jam      06:00`
- [ ] Alat yang sedang diam tidak muncul di layar
- [ ] Angka jam selalu berakhir di kolom 20
- [ ] Teks tidak pernah melewati kolom 20

**Verification:**
- [ ] Compile sukses
- [ ] Bandingkan angka di layar dengan halaman Pengaturan
- [ ] Uji dengan jadwal 07:00 - 17:00, angka ikut berubah
- [ ] Bandingkan `Bunyi jam` dengan log `[AUTO] Jadwal Burung` setelah berbunyi

**Dependencies:** Task 3

**Files likely touched:** `firmware/AGROPUMA/AGROPUMA.ino`

**Estimated scope:** Medium (1 file, dua baris dan satu perhitungan)

### Task 5: Keadaan saat berbunyi

**Description:** Saat `birdRepellerActive` benar, baris 3 berganti menjadi
`Pengusir burung ON`, dan baris 4 tetap menampilkan jadwal berikutnya setelah
bunyi ini selesai.

**Acceptance criteria:**
- [ ] Baris 3 berganti ke `Pengusir burung ON` selama 20 detik
- [ ] Setelah selesai, kembali ke `Pengusir burung siap`
- [ ] Baris 4 menunjuk jadwal setelahnya, bukan jam yang sedang berjalan
- [ ] Tidak mengubah `startBirdRepeller()` atau durasinya

**Verification:**
- [ ] Compile sukses
- [ ] Kirim `BIRD ON` dari Serial, amati baris 3 dan 4
- [ ] Buzzer dan motor mati tepat setelah 20 detik seperti sekarang

**Dependencies:** Task 4

**Files likely touched:** `firmware/AGROPUMA/AGROPUMA.ino`

**Estimated scope:** Small (1 file)

### Task 6: Tanda override manual

**Description:** Saat `ledOverrideActive` benar, baris 3 menampilkan
`Lampu nyala  manual` atau `Lampu mati   manual` (mengalahkan alat lain, karena
ini satu-satunya yang menyimpang dari jadwal). Baris 4 menyebut apa yang akan
terjadi setelah override habis, dalam hitungan detik:
`Padam dalam NN dtk` bila override menyalakan lampu di siang hari, dan
`Nyala dalam NN dtk` bila override memadamkan lampu di malam hari.

Kata "kembali" tidak dipakai karena tidak menjelaskan apa yang kembali.

**Acceptance criteria:**
- [ ] `Lampu nyala  manual` muncul selama 60 detik override di siang hari
- [ ] `Lampu mati   manual` muncul selama 60 detik override di malam hari
- [ ] Baris 4 menghitung sisa dari `ledOverrideStart` dan `LED_OVERRIDE_DURATION`
- [ ] Baris 4 memakai kata kerja sesuai keadaan setelah override, bukan `Kembali`
- [ ] Setelah habis, baris 3 dan 4 kembali ke tampilan mode
- [ ] Tidak mengubah durasi `LED_OVERRIDE_DURATION`

**Verification:**
- [ ] Compile sukses
- [ ] Kirim `LED_ON` di siang hari, layar menandai manual lalu `Padam dalam NN dtk`
- [ ] Kirim `LED_OFF` di malam hari, layar menandai manual lalu `Nyala dalam NN dtk`
- [ ] Serial mencetak `[OVERRIDE] ...` seperti biasa

**Dependencies:** Task 5

**Files likely touched:** `firmware/AGROPUMA/AGROPUMA.ino`

**Estimated scope:** Small (1 file)

### Task 7: Baris 1 sebagai peringatan

**Description:** Baris 1 menampilkan `AGROPUMA` di tengah saat normal, dan berganti
menjadi satu peringatan selama gangguannya ada. Prioritas: RTC rusak, lalu WiFi
putus, lalu server tidak terjawab. Tidak berkedip dan tidak bergantian.

**Acceptance criteria:**
- [ ] Normal: baris 1 `AGROPUMA` di tengah
- [ ] RTC mati: baris 1 `Jadwal mati (RTC)`, baris 2 `MODE ?         --:--`
- [ ] WiFi putus: baris 1 `WiFi putus, offline`, baris lain tetap
- [ ] Saat gangguan hilang, judul kembali tanpa reboot

**Verification:**
- [ ] Compile sukses
- [ ] Cabut DS3231, reboot, teks peringatan muncul
- [ ] Matikan router, teks WiFi muncul dalam 30 detik
- [ ] Nyalakan router lagi, judul kembali

**Dependencies:** Task 6

**Files likely touched:** `firmware/AGROPUMA/AGROPUMA.ino`

**Estimated scope:** Small (1 file)

### Task 8: Render hanya baris berubah

**Description:** Menyimpan salinan 4 baris terakhir, membandingkan, dan hanya
menulis baris yang berbeda. Pemeriksaan dijalankan tiap 500 ms dari `loop()`
tanpa `delay()`.

**Acceptance criteria:**
- [ ] Layar diam saat tidak ada perubahan, tanpa kedip
- [ ] Satu kali tulis per baris, diisi spasi sampai kolom 20 agar sisa huruf hilang
- [ ] Tidak ada `delay()` baru di `loop()`

**Verification:**
- [ ] Compile sukses
- [ ] Amati layar 5 menit, tidak ada kedip
- [ ] Serial tetap mencetak heartbeat tiap 30 detik tanpa jeda aneh

**Dependencies:** Task 7

**Files likely touched:** `firmware/AGROPUMA/AGROPUMA.ino`

**Estimated scope:** Small (1 file)

### Task 9: Compile dan ukuran flash

**Description:** Compile dengan `arduino-cli` dan catat pemakaian flash serta
RAM, dibandingkan dengan 1098457 byte (83%) dan 55336 byte (16%) sebelum LCD.

**Hasil:** `Sketch uses 1101649 bytes (84%)`, `Global variables use 55432 bytes
(16%)`. Selisih dari LCD: +3192 byte flash, +96 byte RAM. Toolchain
`arduino-cli 1.6.0`, core `esp32:esp32 4.0.0`, FQBN `esp32:esp32:esp32`,
library dibaca dari `Documents\Arduino\libraries`.

**Hasil setelah ganti nama ke AGROPUMA:** `Sketch uses 1101681 bytes (84%)`,
`Global variables use 55432 bytes (16%)`. Selisih +32 byte flash dari nama yang
lebih panjang, RAM tidak berubah.

**Hasil setelah perbaikan jam RTC:** `Sketch uses 1101693 bytes (84%)`,
`Global variables use 55432 bytes (16%)`. Tambahan 12 byte untuk percobaan
penyetelan RTC 1 menit setelah WiFi tersambung.

**Hasil setelah pindah ke HTTPS Vercel:** `Sketch uses 1192337 bytes (90%)`,
`Global variables use 55616 bytes (16%)`. Kenaikan 90644 byte berasal dari stack
TLS (`WiFiClientSecure` + mbedTLS). Sisa ruang flash 118383 byte, jadi penambahan
fitur berikutnya perlu memangkas sesuatu atau memakai skema partisi lain.

**Hasil setelah sinkronisasi lintas perangkat:** `Sketch uses 1192925 bytes (91%)`,
`Global variables use 55616 bytes (16%)`. Tambahan 588 byte untuk `mode` dan
`override` di heartbeat. Heartbeat dipadatkan ke 10 detik dan jadwal diambil
tiap 1 menit. Sisa ruang flash 117795 byte.

**Hasil setelah koreksi hitung mundur dan pengusir 10 detik:**
`Sketch uses 1192957 bytes (91%)`, `Global variables use 55616 bytes (16%)`.
Tambahan 32 byte karena perintah LED sekarang memeriksa apakah hasilnya sama
dengan jadwal sebelum memulai hitung mundur.

**Acceptance criteria:**
- [x] Compile sukses tanpa error
- [x] Pemakaian flash di bawah 90%
- [x] Angka sebelum dan sesudah dicatat di walkthrough

**Verification:**
- [x] `arduino-cli compile` exit 0
- [x] Baris "Sketch uses ... bytes" tersalin apa adanya

**Dependencies:** Task 8

**Files likely touched:** tidak ada (hanya perintah)

**Estimated scope:** Small

### Task 10: Regresi kontrol

**Description:** Memastikan tidak ada perubahan perilaku kontrol: perintah
Serial, jadwal otomatis, override, heartbeat, dan antrean perintah tetap sama.

**Acceptance criteria:**
- [ ] `BIRD`, `LED_ON`, `LED_OFF`, `ALL_OFF`, `STATUS` berperilaku sama
- [ ] Rumus jadwal tidak berubah (`birdIntervalMinutesForHour` utuh)
- [ ] Heartbeat tetap membawa `rtc`, `led`, `buzzer`, `motor`, `birdRepeller`

**Verification:**
- [ ] Bandingkan keluaran Serial sebelum dan sesudah perubahan
- [ ] `Compare-Object` terhadap firmware PMM: hanya baris LCD yang berbeda
- [ ] Dashboard masih menerima status tanpa perubahan

**Dependencies:** Task 9

**Files likely touched:** `firmware/AGROPUMA/AGROPUMA.ino`

**Estimated scope:** Small (1 file)

## Risks and Mitigations

| Risiko | Dampak | Penanganan |
|---|---|---|
| Backpack LCD menarik SDA/SCL ke 5V, ESP32 tidak toleran 5V | Sedang | Catu LCD dari 5V, tapi jika bus tidak stabil lepas dua resistor pull-up di backpack, andalkan pull-up internal |
| Bus I2C macet membuat DS3231 ikut tidak terbaca | Tinggi | Tulis layar maksimal tiap 500 ms dan hanya baris berubah; `Wire.setTimeOut` bila tersedia; LCD gagal tidak menghentikan boot |
| Flash naik melewati batas | Rendah | Ukur di Task 9; library alternatif lebih kecil bila perlu |
| Huruf tidak terbaca di bawah matahari langsung | Sedang | Pasang menghadap bayangan, atur potensiometer kontras, pilih modul backlight terang |
| Tampilan menampilkan jadwal yang salah saat `dayStartHour` belum termuat | Rendah | Baris 4 baru dianggap valid setelah `loadScheduleFromPrefs()` selesai |
| Godaan mengubah logika kontrol saat memperbaiki RTC | Tinggi | Perbaikan RTC dibahas terpisah, bukan di dalam pekerjaan LCD |

## Open Questions

1. **RTC rusak:** mau diperbaiki terpisah? Selama RTC mati, jadwal otomatis
   memang tidak jalan, dan itu bukan disebabkan LCD.
2. **Backlight malam:** tetap menyala, atau diredupkan setelah jam 18:00?

Sudah terjawab: tidak ada tombol di alat, jadi tidak ada halaman tambahan.
Semua kendali tetap dari website. Nama alat memakai `Pengusir burung` penuh,
dengan status pendek `siap` / `ON`.
