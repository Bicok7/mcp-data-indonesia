import type { Panggilan } from '../lib/riwayat';
import { hariIniWib } from '../lib/format';
import type {
  DataCariDataset,
  DataCuaca,
  DataDataset,
  DataGempa,
  DataHariKerja,
  DataKurs,
  DataLibur,
  DataPangan,
  DataPeringatan,
  DataRiwayatKurs,
  DataSholat,
  DataWilayah,
} from '../types';
import { Cuaca } from './Cuaca';
import { CariDataset, Dataset } from './Dataset';
import { DaftarGempa, GempaTerbaru } from './Gempa';
import { HariKerja } from './HariKerja';
import { Kurs } from './Kurs';
import { DaftarLibur } from './Libur';
import { Pangan } from './Pangan';
import { Peringatan } from './Peringatan';
import { RiwayatKurs } from './RiwayatKurs';
import { Sholat } from './Sholat';
import { Wilayah } from './Wilayah';

/** Tampilan untuk structuredContent tiap tool. Tool yang tidak dikenal hanya ditampilkan teksnya. */
export function VisualTool({
  panggilan,
  onAmbilDataset,
}: {
  panggilan: Panggilan;
  /** Kalau diisi, dataset di daftar bisa dibuka langsung. */
  onAmbilDataset?: (id: string) => void;
}) {
  const h = panggilan.hasil;
  if (!h || h.error || !h.data) return null;
  switch (panggilan.tool) {
    case 'gempa_terbaru':
      return <GempaTerbaru data={h.data as DataGempa} />;
    case 'daftar_gempa':
      return <DaftarGempa data={h.data as DataGempa} />;
    case 'kurs':
      return <Kurs data={h.data as DataKurs} />;
    case 'libur_nasional':
      return <DaftarLibur data={h.data as DataLibur} />;
    case 'hitung_hari_kerja':
      return <HariKerja data={h.data as DataHariKerja} kalender={h.kalender} />;
    case 'riwayat_kurs':
      return <RiwayatKurs data={h.data as DataRiwayatKurs} />;
    case 'prakiraan_cuaca':
      return <Cuaca data={h.data as DataCuaca} />;
    case 'peringatan_cuaca':
      return <Peringatan data={h.data as DataPeringatan} />;
    case 'harga_pangan':
      return <Pangan data={h.data as DataPangan} />;
    case 'jadwal_sholat':
      return <Sholat data={h.data as DataSholat} hariIni={hariIniWib()} />;
    case 'cari_wilayah':
      return <Wilayah data={h.data as DataWilayah} />;
    case 'ambil_dataset':
      return <Dataset data={h.data as DataDataset} onAmbil={onAmbilDataset} />;
    case 'cari_dataset':
      return <CariDataset data={h.data as DataCariDataset} onAmbil={onAmbilDataset} />;
    default:
      return null;
  }
}
