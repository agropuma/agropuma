# Konteks Proyek

## Cakupan

Dashboard ini hanya menangani **AGROPUMA 1**. SIMAPADI tidak termasuk.

## Perangkat

AGROPUMA 1, satu petak sawah.

- ESP32 dengan RTC DS3231
- Relay lampu wereng (pin 4)
- Relay buzzer pengusir burung (pin 5)
- Relay motor pengusir burung (pin 18)

## Keadaan yang dipantau

- Mode siang atau malam, dihitung dari RTC perangkat
- Waktu RTC perangkat
- Status pengusir burung (berjalan atau siaga)
- Status lampu wereng (menyala atau padam)
- Koneksi perangkat ke server

## Kontrol

- Jalankan pengusir burung secara manual, berhenti sendiri setelah 20 detik
- Nyalakan atau matikan lampu wereng

## Aturan jadwal

Mode siang ditentukan oleh jam mulai dan jam selesai yang bisa diubah dari
halaman pengaturan. Mode malam adalah kebalikannya.

Pengusir burung:

- Jam pertama dan jam terakhir mode siang: menyala tiap 8 menit
- Sisa mode siang: menyala tiap 15 menit
- Mode malam: tidak aktif
- Setiap aktivasi berlangsung 20 detik

Lampu wereng:

- Mode siang: padam
- Mode malam: menyala terus

## Kontrol manual

Kontrol manual lampu berlaku 60 detik, lalu alat kembali mengikuti jadwal.
Override hanya dimulai setelah perintah mendapat ACK fisik dari ESP32, bukan
dari heartbeat. Setelah override selesai, tampilan langsung mengikuti keadaan
otomatis walaupun heartbeat terakhir masih membawa state lama.

## Gaya tampilan

- Mobile first, kartu besar, teks jelas
- Palet dari sawah: hijau padi, jerami, kertas hijau pucat
- Warna menandai keadaan, bukan dekorasi
- Tampilan ikut berubah terang atau gelap mengikuti mode alat yang sebenarnya

## Aturan pengembangan

- Jangan mengubah logika kontrol tanpa alasan yang jelas
- Jangan menambah dependency tanpa alasan kuat
- Jangan menghapus komponen yang dipakai halaman lain
- Satu sumber identitas produk ada di `src/lib/branding.ts`
