# Task List: Mode Mati Total (3 Mode Terjadwal)

## Phase 1: Model Jadwal & Validasi
- [ ] Task 1: Perbarui `src/lib/agropumaSchedule.ts` (tipe 3 mode, `getAgropumaMode`, validasi irisan 24 jam)
- [ ] Task 2: Perbarui `src/lib/agropumaScheduleStore.ts` & `src/app/api/agropuma/schedule/route.ts`

## Checkpoint: Phase 1
- [ ] `npx tsc --noEmit` bersih

## Phase 2: UI Pengaturan & Beranda
- [ ] Task 3: Perbarui `src/app/pengaturan/page.tsx` (toggle Mati Total, kelipatan 30 menit, validasi)
- [ ] Task 4: Perbarui `src/app/page.tsx` & `src/components/ModePanel.tsx` (tampilan Mati Total)

## Checkpoint: Phase 2
- [ ] `npx tsc --noEmit`, `npm run lint`, `npm run build` semuanya 0

## Phase 3: Firmware ESP32
- [ ] Task 5: Perbarui `firmware/AGROPUMA/AGROPUMA.ino` untuk 3 mode & presisi menit
- [ ] Task 6: Compile firmware dan verifikasi ukuran flash
