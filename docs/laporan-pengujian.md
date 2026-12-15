# Laporan Pengujian: mcp-data-indonesia

Tanggal: 29 November 2026, diperbarui 8 Desember 2026 sebelum rilis
Lingkungan: Windows 11, Node 20.19.5, @modelcontextprotocol/sdk 1.32.2, Ollama 0.40 dengan `qwen2.5:7b`

Bagian Ringkasan sampai Pemeriksaan sebelum rilis mencatat versi pertama, yang baru punya lima tool. Jumlah tool dan test yang sekarang ada di [README](../README.md#pengujian).

## Ringkasan

| Pemeriksaan | Hasil |
| --- | --- |
| TypeScript strict, Prettier | Bersih |
| Unit test | 29 / 29 lulus |
| Integrasi lewat protokol MCP (InMemoryTransport) | 18 / 18 lulus |
| Live: `dist/index.js` lewat stdio ke BMKG dan Frankfurter sungguhan | 4 / 4 lulus |
| MCP Inspector resmi (`tools/list`, `tools/call`) | 5 tool terdaftar, panggilan berhasil |
| Paket npm: `npm pack`, pasang dari tarball, jalankan lewat `npx` | Berhasil, termasuk wrapper `.cmd` di Windows. Ukuran 14 KB |
| Eval pemilihan tool (12 pertanyaan, qwen2.5:7b) | Versi 1: 11/12. Versi 2: 12/12 |
| Demo dengan model lokal (3 pertanyaan) | Tool dan argumen yang dipilih model benar semua, lihat [demo-ollama.md](demo-ollama.md) |

## Verifikasi data libur

Daftar libur disalin dari pengumuman setneg.go.id untuk SKB 2026 (Nomor 1497, 2, 5 Tahun 2025) dan SKB 2027 (Nomor 1205, 3, 2 Tahun 2026). Test memeriksa jumlah harinya terhadap total yang tertulis di pengumuman:

| Tahun | Libur nasional | Cuti bersama | Sesuai pengumuman |
| --- | --- | --- | --- |
| 2026 | 17 | 8 | Ya |
| 2027 | 18 | 8 | Ya |

Selain itu dicek bahwa semua tanggal valid, berada di tahunnya, urut, dan tidak dobel.

## Masalah yang ditemukan dan diperbaiki

| # | Masalah | Ditemukan oleh | Perbaikan |
| --- | --- | --- | --- |
| 1 | API libur gratis (Nager.Date) hanya memuat 8 hari libur Indonesia 2026, tanpa hari raya Islam, Imlek, Nyepi, Waisak, dan cuti bersama | Cek manual sebelum menulis kode | Data diambil dari SKB 3 Menteri |
| 2 | Model mengirim argumen salah ketik (`termasikutiBersama`), dan skema membuangnya diam-diam lalu memakai nilai bawaan | Log eval pemilihan tool | Semua skema input memakai `strictObject`, sehingga argumen asing ditolak dengan pesan yang menyebut namanya |
| 3 | "Ada berapa hari kerja di bulan Maret 2027?" membuat model memanggil `libur_nasional` | Eval pemilihan tool | Deskripsi `hitung_hari_kerja` menjelaskan cara menghitung satu bulan, dan deskripsi `libur_nasional` menunjuk ke tool itu |
| 4 | Pesan filter memakai "M9.5", padahal format angka di tempat lain "M9,5" | Review keluaran test | Memakai format angka Indonesia |
| 5 | Nama cuti bersama ditulis "Cuti bersama ... (cuti bersama)" | Keluaran MCP Inspector | Nama dikembalikan persis seperti di SKB; jenisnya sudah ada di field `jenis` |

## Batasan

- Eval pemilihan tool memakai pertanyaan yang sama untuk memperbaiki deskripsi dan untuk mengukur, jadi angka 12/12 optimistis.
- Kurs memakai referensi ECB, bukan JISDOR Bank Indonesia.
- Data libur hanya 2026 dan 2027, dan harus ditambah manual setiap SKB baru terbit.
- Belum terbit di npm, karena butuh akun npm.
- Demo berupa transkrip teks, bukan GIF dari Claude Desktop atau Cursor.

## Perapian kode

- Eval pemilihan tool dan contoh host Ollama sekarang punya script npm (`npm run eval`, `npm run contoh`), menggantikan perintah `npx tsx` yang ditulis manual.
- `export` pada fungsi dan konstanta yang hanya dipakai di filenya sendiri dilepas (dicari dengan knip).

Setelah perapian: typecheck dan Prettier bersih, 46 test lulus.

## Pemeriksaan sebelum rilis

Tanggal: 8 Desember 2026.

| # | Temuan | Akibat | Perbaikan | Bukti |
| --- | --- | --- | --- | --- |
| 1 | Kolom `DateTime` BMKG yang tidak terbaca membuat `toISOString()` melempar `RangeError` | Model menerima pesan "Invalid time value", dan data lama di cache tidak dipakai karena error ini tidak dianggap gangguan sumber | Waktu dicek dulu; kalau tidak terbaca, keluar pesan "Format waktu dari BMKG berubah" sebagai gangguan sumber | Unit test gagal sebelum perbaikan, lulus sesudahnya |
| 2 | BMKG mengirim daftar gempa kosong | `gempa_terbaru` crash dengan "Cannot read properties of undefined" | Pesan "BMKG tidak mengirim data gempa" | Test integrasi gagal sebelum perbaikan, lulus sesudahnya |

Ditambahkan juga `repository`, `homepage`, dan `bugs` di `package.json`, supaya halaman npm nanti menautkan ke repo GitHub.

Hasil: typecheck dan Prettier bersih; 29 unit test, 18 test integrasi, dan 4 test live lulus; `gempa_terbaru` lewat MCP Inspector mengembalikan gempa terbaru dari BMKG; `npm audit` 0 kerentanan; knip bersih; `npm pack` berisi 12 file (14 KB).

## Pemeriksaan versi 14 tool

Tanggal: 15 Desember 2026.

| # | Temuan | Akibat | Perbaikan |
| --- | --- | --- | --- |
| 1 | Cache harga pangan tidak memuat tanggal | Harga yang diambil pukul 23.30 bisa tersimpan sebagai harga hari berikutnya, lalu dipakai seharian | Tanggal ikut di kunci cache, dan waktu ambil yang disimpan adalah waktu ambil sebenarnya |
| 2 | Server instansi mengalihkan ke alamat yang rusak | `ambil_dataset` gagal total, bukan mencoba dataset berikutnya | Dihitung sebagai berkas gagal |
| 3 | Dataset lokal yang ditemukan lewat kata kunci lain disimpan ulang dengan tanggal hari ini | Data lama terlihat baru, dan tidak pernah diambil ulang | Tanggal ambil dipertahankan; setelah 30 hari diambil ulang, dan yang lama tetap dipakai kalau servernya mati |
| 4 | Tanggal sinkronisasi kurs dibaca dalam UTC | Kurs yang ditarik pukul 00.00-07.00 WIB dianggap kurs kemarin | Dibandingkan dalam WIB |
| 5 | Batas waktu peringatan cuaca diurutkan sebagai teks | Di pergantian bulan, "30 November" dianggap lebih akhir daripada "1 December" | Diurutkan sebagai waktu |
| 6 | Server demo menerima koneksi dari jaringan dan dari halaman web lain | Orang di jaringan yang sama bisa memakai kredit Claude API atau menjalankan sinkronisasi | Hanya mendengarkan di 127.0.0.1, dan `Host` serta `Origin` diperiksa |

Nomor 1 sampai 3 punya test integrasi sendiri.
