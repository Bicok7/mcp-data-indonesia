export type Penanda = {
  lintang: number;
  bujur: number;
  label?: string;
  ukuran: number;
  aktif?: boolean;
  judul: string;
};

type Batas = { barat: number; timur: number; utara: number; selatan: number; zoom: number };

/** Seluruh Indonesia, dari Sabang sampai Merauke. */
export const INDONESIA: Batas = { barat: 94, timur: 142, utara: 7, selatan: -12, zoom: 5 };

export function sekitar(lintang: number, bujur: number): Batas {
  return { barat: bujur - 8, timur: bujur + 8, utara: lintang + 3.2, selatan: lintang - 3.2, zoom: 6 };
}

const TILE = 256;

function px(bujur: number, zoom: number) {
  return ((bujur + 180) / 360) * TILE * 2 ** zoom;
}

function py(lintang: number, zoom: number) {
  const r = (lintang * Math.PI) / 180;
  return ((1 - Math.log(Math.tan(r) + 1 / Math.cos(r)) / Math.PI) / 2) * TILE * 2 ** zoom;
}

/** Peta OpenStreetMap dari potongan tile, tanpa pustaka peta. Titik ditaruh dengan persen supaya ikut melebar. */
export function Peta({ batas, penanda, label }: { batas: Batas; penanda: Penanda[]; label: string }) {
  const { zoom } = batas;
  const x0 = px(batas.barat, zoom);
  const x1 = px(batas.timur, zoom);
  const y0 = py(batas.utara, zoom);
  const y1 = py(batas.selatan, zoom);
  const w = x1 - x0;
  const h = y1 - y0;

  const tiles: { x: number; y: number }[] = [];
  for (let x = Math.floor(x0 / TILE); x <= Math.floor(x1 / TILE); x++)
    for (let y = Math.floor(y0 / TILE); y <= Math.floor(y1 / TILE); y++) tiles.push({ x, y });

  const persen = (v: number) => `${v * 100}%`;

  return (
    <figure className="map" style={{ aspectRatio: `${w} / ${h}`, margin: 0 }}>
      <div className="map-gambar" role="img" aria-label={label}>
        <div className="map-tiles">
          {tiles.map(({ x, y }) => (
            <img
              key={`${x}-${y}`}
              src={`https://tile.openstreetmap.org/${zoom}/${x}/${y}.png`}
              alt=""
              loading="lazy"
              style={{
                left: persen((x * TILE - x0) / w),
                top: persen((y * TILE - y0) / h),
                width: persen(TILE / w),
                height: persen(TILE / h),
              }}
            />
          ))}
        </div>
        {penanda.map((p, i) => {
          const left = (px(p.bujur, zoom) - x0) / w;
          const top = (py(p.lintang, zoom) - y0) / h;
          if (left < 0 || left > 1 || top < 0 || top > 1) return null;
          return (
            <span
              key={i}
              className="marker"
              data-active={p.aktif ? 'true' : undefined}
              title={p.judul}
              style={{ left: persen(left), top: persen(top), width: p.ukuran, height: p.ukuran }}
            >
              {p.label}
            </span>
          );
        })}
      </div>
      <figcaption className="map-credit">
        © <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>
      </figcaption>
    </figure>
  );
}
