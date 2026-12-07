// Deret tunas padi menutup bagian bawah halaman: goresan pendek yang rapat,
// lalu makin jarang ke atas. Hiasan ini sengaja dipakai supaya sisa ruang di
// bawah kartu tidak terbaca sebagai bidang kosong.
const ROWS = Array.from({ length: 12 }, (_, row) => 132 + row * 8);
const COLS = Array.from({ length: 46 }, (_, col) => -6 + col * 9);

// Sebaran tetap memakai aritmetika bulat: nilai Math.sin bisa berbeda presisi
// antar mesin JavaScript, dan perbedaan sekecil itu cukup membuat render server
// dan browser tidak cocok.
function spread(index: number, salt: number) {
  return ((index * 9301 + salt * 49297) % 233280) / 233280;
}

const STALKS = ROWS.flatMap((y, row) =>
  COLS.map((x, col) => {
    const seed = row * 46 + col;
    return {
      key: `${row}-${col}`,
      x: x + Math.round(spread(seed, row + 11) * 3),
      y,
      lean: spread(seed, row + 3) > 0.5 ? 2 : -2,
      height: Math.round(6 + spread(seed, row + 7) * 7),
      opacity: Math.round((0.09 + spread(seed, row) * 0.09) * 100) / 100,
    };
  }),
);

/**
 * Lapisan latar, jadi tidak menambah tinggi halaman dan tidak menghalangi
 * ketukan.
 */
export default function FieldPlots() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none absolute inset-x-0 bottom-0 h-[58%] overflow-hidden"
    >
      <svg
        viewBox="0 0 400 220"
        preserveAspectRatio="none"
        className="h-full w-full"
        focusable="false"
      >
        <defs>
          <linearGradient id="sawah-wash" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--field)" stopOpacity="0" />
            <stop offset="100%" stopColor="var(--field)" stopOpacity="0.09" />
          </linearGradient>
        </defs>

        <rect x="0" y="0" width="400" height="220" fill="url(#sawah-wash)" />

        {STALKS.map((stalk) => (
          <path
            key={stalk.key}
            d={`M${stalk.x} ${stalk.y + stalk.height}L${stalk.x + stalk.lean} ${stalk.y}`}
            stroke="var(--field)"
            strokeOpacity={stalk.opacity}
            strokeWidth="1.4"
            strokeLinecap="round"
            fill="none"
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
    </div>
  );
}