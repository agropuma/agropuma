// Satu sumber identitas produk.
// Saat nama produk diganti, cukup ubah file ini.
export type Branding = {
  productName: string;
  productLongName: string;
  description: string;
  /** Kosongkan bila grup Telegram belum ada. Tautannya otomatis disembunyikan. */
  telegramUrl: string;
};

// SEMENTARA: nama tampilan dipakai untuk pameran. Kembalikan ke "AGROPUMA"
// setelah acara selesai. Alamat, deviceId, dan nama kunci tidak ikut berubah.
export const BRANDING: Branding = {
  productName: "SIHAMA",
  productLongName: "Agrotech Pengusir Hama",
  description:
    "Pantau dan kendalikan pengusir burung serta lampu wereng dari satu layar.",
  telegramUrl: "",
};
