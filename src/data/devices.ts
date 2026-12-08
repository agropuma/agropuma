// Daftar perangkat yang dilayani dashboard ini.
// Tambah entri baru di sini bila nanti ada AGROPUMA 2.
//
// `id` adalah kunci protokol: firmware mengirim deviceId "AGROPUMA1" di setiap
// heartbeat. Jangan diubah, atau alat tidak lagi dikenali server.
// `name` hanya label yang tampil di layar.
export type AgropumaDevice = {
  id: "AGROPUMA1";
  name: string;
  field: string;
};

export const agropumaDevices: AgropumaDevice[] = [
  {
    id: "AGROPUMA1",
    // SEMENTARA pameran: label layar memakai SIHAMA. `id` tetap AGROPUMA1.
    name: "SIHAMA 1",
    field: "Sawah 1",
  },
];

export const primaryDevice = agropumaDevices[0];
