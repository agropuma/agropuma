// Satu sumber identitas produk.
// Saat nama produk diganti, cukup ubah file ini.
export type Branding = {
  productName: string;
  productLongName: string;
  description: string;
  /** Kosongkan bila grup Telegram belum ada. Tautannya otomatis disembunyikan. */
  telegramUrl: string;
};

export const BRANDING: Branding = {
  productName: "SIPADU",
  productLongName: "Sinergi Cahaya dan Gerak untuk Perlindungan Tanaman Padi",
  description:
    "Pantau dan kendalikan pengusir burung serta lampu wereng dari satu layar.",
  telegramUrl: "",
};
