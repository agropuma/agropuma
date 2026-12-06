import type { NextConfig } from "next";
import { networkInterfaces } from "node:os";

// Server dev dibuka dari HP lewat IP LAN, bukan localhost. Tanpa daftar ini
// Next menolak permintaan dari alamat LAN, sehingga halaman tampil tetapi
// tidak bisa ditekan karena skripnya tidak pernah dimuat. Alamat dibaca dari
// kartu jaringan supaya tetap benar saat IP LAN dari router berganti.
const lanHosts = Object.values(networkInterfaces())
  .flatMap((list) => list ?? [])
  .filter((nic) => nic.family === "IPv4" && !nic.internal)
  .map((nic) => nic.address);

const nextConfig: NextConfig = {
  allowedDevOrigins: [...new Set([...lanHosts, "192.168.1.15", "localhost", "127.0.0.1"])],
  // Penanda dev Next menutupi isi halaman di pojok kiri bawah saat
  // dashboard dipakai untuk mencoba alat sungguhan.
  devIndicators: false,
};

export default nextConfig;