/**
 * Pertanyaan contoh. Tombol angka 1-9 menjalankan contoh 1-9, tombol 0 menjalankan contoh ke-10;
 * sisanya lewat klik atau palet perintah.
 */
export const CONTOH = [
  {
    label: 'Gempa terbaru',
    pertanyaan: 'Barusan ada gempa di mana? Berapa magnitudonya, dan ada potensi tsunami?',
  },
  {
    label: 'Gempa dirasakan',
    pertanyaan: 'Tampilkan 5 gempa terakhir yang dirasakan warga, lengkap dengan lokasi dan magnitudonya.',
  },
  { label: 'Kurs', pertanyaan: '100 dolar Singapura berapa rupiah hari ini?' },
  { label: 'Libur Desember', pertanyaan: 'Libur nasional dan cuti bersama apa saja di bulan Desember 2026?' },
  {
    label: 'Hari kerja',
    pertanyaan:
      'Berapa hari kerja dari 16 sampai 27 Maret 2026 kalau saya karyawan swasta yang tetap masuk saat cuti bersama?',
  },
  { label: 'Gempa M5+', pertanyaan: 'Gempa magnitudo 5 ke atas yang terakhir terjadi di mana saja?' },
  { label: 'Kurs 2020', pertanyaan: 'Berapa kurs 1 dolar Amerika ke rupiah pada 2 Januari 2020?' },
  { label: 'Libur 2027', pertanyaan: 'Apa saja libur nasional dan cuti bersama di tahun 2027?' },
  { label: 'Hari kerja Mei', pertanyaan: 'Ada berapa hari kerja di bulan Mei 2026 untuk ASN?' },
  { label: 'Rupiah ke yen', pertanyaan: '1 juta rupiah kalau ditukar ke yen Jepang dapat berapa?' },
  {
    label: 'Cuaca Bandung',
    pertanyaan: 'Besok di Kota Bandung hujan nggak? Tampilkan prakiraan per jamnya.',
  },
  {
    label: 'Peringatan cuaca',
    pertanyaan: 'Peringatan dini cuaca ekstrem apa saja yang sedang berlaku sekarang?',
  },
  { label: 'Harga cabai', pertanyaan: 'Harga cabai hari ini berapa? Naik atau turun dari kemarin?' },
  { label: 'Pangan Jatim', pertanyaan: 'Harga bahan pokok di Jawa Timur hari ini berapa saja?' },
  { label: 'Maghrib Surabaya', pertanyaan: 'Jam berapa maghrib di Surabaya hari ini?' },
  {
    label: 'Imsakiyah sebulan',
    pertanyaan: 'Jadwal imsak dan sholat Kota Bandung untuk sebulan penuh Desember 2026',
  },
  {
    label: 'Dolar November',
    pertanyaan: 'Bagaimana pergerakan dolar Amerika terhadap rupiah selama November 2026?',
  },
  {
    label: 'Kode wilayah',
    pertanyaan: 'Kode wilayah Kabupaten Sleman berapa, dan kecamatan apa saja di dalamnya?',
  },
] as const;

/** Tombol keyboard untuk contoh ke-i: 1-9, lalu 0 untuk yang ke-10. Contoh berikutnya tanpa tombol. */
export const tombolContoh = (i: number): string | null => (i < 10 ? String((i + 1) % 10) : null);
