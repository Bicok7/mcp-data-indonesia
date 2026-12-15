/**
 * Hari libur nasional dan cuti bersama, disalin dari SKB 3 Menteri (Menteri Agama, Menteri Ketenagakerjaan,
 * Menteri PANRB) sebagaimana diumumkan di setneg.go.id. Nama ditulis persis seperti di pengumuman; jenisnya (libur nasional atau cuti bersama) ada di field terpisah.
 *
 * Tidak memakai API pihak ketiga karena yang tersedia (misalnya Nager.Date) tidak memuat hari raya
 * keagamaan Islam, Imlek, Nyepi, Waisak, maupun cuti bersama untuk Indonesia.
 *
 * Saat SKB tahun baru terbit, tambahkan blok tahun baru di sini beserta sumbernya.
 */

type HolidayKind = 'libur-nasional' | 'cuti-bersama';
export type Holiday = { tanggal: string; nama: string; jenis: HolidayKind };

export type YearData = { sumber: string; url: string; libur: Holiday[] };

const L = (tanggal: string, nama: string): Holiday => ({ tanggal, nama, jenis: 'libur-nasional' });
const C = (tanggal: string, nama: string): Holiday => ({ tanggal, nama, jenis: 'cuti-bersama' });

export const HOLIDAYS: Record<number, YearData> = {
  2026: {
    sumber: 'SKB Menteri Agama, Menteri Ketenagakerjaan, dan Menteri PANRB Nomor 1497, 2, dan 5 Tahun 2025',
    url: 'https://www.setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2026',
    libur: [
      L('2026-01-01', 'Tahun Baru 2026 Masehi'),
      L('2026-01-16', 'Isra Mikraj Nabi Muhammad saw.'),
      C('2026-02-16', 'Tahun Baru Imlek 2577 Kongzili'),
      L('2026-02-17', 'Tahun Baru Imlek 2577 Kongzili'),
      C('2026-03-18', 'Hari Suci Nyepi (Tahun Baru Saka 1948)'),
      L('2026-03-19', 'Hari Suci Nyepi (Tahun Baru Saka 1948)'),
      C('2026-03-20', 'Idulfitri 1447 H'),
      L('2026-03-21', 'Idulfitri 1447 H'),
      L('2026-03-22', 'Idulfitri 1447 H'),
      C('2026-03-23', 'Idulfitri 1447 H'),
      C('2026-03-24', 'Idulfitri 1447 H'),
      L('2026-04-03', 'Wafat Yesus Kristus'),
      L('2026-04-05', 'Kebangkitan Yesus Kristus (Paskah)'),
      L('2026-05-01', 'Hari Buruh Internasional'),
      L('2026-05-14', 'Kenaikan Yesus Kristus'),
      C('2026-05-15', 'Kenaikan Yesus Kristus'),
      L('2026-05-27', 'Iduladha 1447 H'),
      C('2026-05-28', 'Iduladha 1447 H'),
      L('2026-05-31', 'Hari Raya Waisak 2570 BE'),
      L('2026-06-01', 'Hari Lahir Pancasila'),
      L('2026-06-16', '1 Muharam Tahun Baru Islam 1448 H'),
      L('2026-08-17', 'Proklamasi Kemerdekaan'),
      L('2026-08-25', 'Maulid Nabi Muhammad saw.'),
      C('2026-12-24', 'Kelahiran Yesus Kristus'),
      L('2026-12-25', 'Kelahiran Yesus Kristus'),
    ],
  },
  2027: {
    sumber: 'SKB Menteri Agama, Menteri Ketenagakerjaan, dan Menteri PANRB Nomor 1205, 3, dan 2 Tahun 2026',
    url: 'https://setneg.go.id/baca/index/inilah_skb_3_menteri_libur_nasional_dan_cuti_bersama_2027',
    libur: [
      L('2027-01-01', 'Tahun Baru 2027 Masehi'),
      L('2027-01-05', 'Isra Mikraj Nabi Muhammad saw.'),
      C('2027-02-05', 'Tahun Baru Imlek 2578 Kongzili'),
      L('2027-02-06', 'Tahun Baru Imlek 2578 Kongzili'),
      L('2027-03-08', 'Hari Suci Nyepi (Tahun Baru Saka 1949)'),
      C('2027-03-09', 'Hari Raya Idulfitri 1448 Hijriah'),
      L('2027-03-10', 'Idulfitri 1448 Hijriah'),
      L('2027-03-11', 'Idulfitri 1448 Hijriah'),
      C('2027-03-12', 'Hari Raya Idulfitri 1448 Hijriah'),
      C('2027-03-15', 'Hari Raya Idulfitri 1448 Hijriah'),
      C('2027-03-25', 'Wafat Yesus Kristus'),
      L('2027-03-26', 'Wafat Yesus Kristus'),
      L('2027-03-28', 'Hari Kebangkitan Yesus Kristus (Paskah)'),
      L('2027-05-01', 'Hari Buruh Internasional'),
      L('2027-05-06', 'Kenaikan Yesus Kristus'),
      L('2027-05-17', 'Iduladha 1448 Hijriah'),
      C('2027-05-18', 'Iduladha 1448 H'),
      C('2027-05-19', 'Waisak 2571 BE'),
      L('2027-05-20', 'Hari Raya Waisak 2571 BE'),
      L('2027-06-01', 'Hari Lahir Pancasila'),
      L('2027-06-06', '1 Muharam Tahun Baru Islam 1449 Hijriah'),
      L('2027-08-15', 'Maulid Nabi Muhammad SAW'),
      L('2027-08-17', 'Proklamasi Kemerdekaan'),
      C('2027-12-24', 'Kelahiran Yesus Kristus (Natal)'),
      L('2027-12-25', 'Kelahiran Yesus Kristus (Natal)'),
      // Isra Mikraj jatuh dua kali di 2027 karena tahun Hijriah sekitar 11 hari lebih pendek dari tahun Masehi.
      L('2027-12-26', 'Isra Mikraj Nabi Muhammad saw.'),
    ],
  },
};

export const SUPPORTED_YEARS = Object.keys(HOLIDAYS).map(Number);
