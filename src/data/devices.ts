// Daftar perangkat yang dilayani dashboard ini.
// Tambah entri baru di sini bila nanti ada SIPADU 2.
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
    // Nama tampilan. `id` tetap AGROPUMA1 karena itu kunci protokol firmware.
    name: "SIPADU 1",
    field: "Sawah 1",
  },
];

export const primaryDevice = agropumaDevices[0];
