# Hasil eval pemilihan tool

Model `qwen2.5:7b` lewat Ollama lokal, 32 pertanyaan, suhu 0. Hanya panggilan tool pertama yang dinilai.

| Set | Tool benar | Tool dan argumen penting benar |
| --- | --- | --- |
| Awal (lima tool pertama, dipakai untuk menyetel deskripsi) | 12/12 | 12/12 |
| Baru (enam tool tambahan, tidak dipakai untuk menyetel) | 12/12 | 12/12 |
| Dataset (dua tool dataset, tidak dipakai untuk menyetel) | 6/8 | 6/8 |
| Semua | 30/32 | 30/32 |

| Set | Pertanyaan | Diharapkan | Dipanggil model | Benar |
| --- | --- | --- | --- | --- |
| awal | Barusan ada gempa ya? Di mana? | `gempa_terbaru`  | `gempa_terbaru` `{}` | ya |
| awal | Gempa terakhir yang tercatat BMKG berapa magnitudonya? | `gempa_terbaru`  | `gempa_terbaru` `{}` | ya |
| awal | Tampilkan gempa yang dirasakan warga di Sulawesi | `daftar_gempa` `{"jenis":"dirasakan"}` | `daftar_gempa` `{"jenis":"dirasakan","wilayah":"Sulawesi"}` | ya |
| awal | Daftar gempa di atas magnitudo 6 belakangan ini | `daftar_gempa` `{"magnitudoMin":6}` | `daftar_gempa` `{"jenis":"m5","magnitudoMin":6}` | ya |
| awal | Kurs dolar Amerika hari ini berapa rupiah? | `kurs` `{"dari":"USD","ke":"IDR"}` | `kurs` `{"dari":"USD","ke":"IDR"}` | ya |
| awal | Ubah 2 juta rupiah ke yen Jepang | `kurs` `{"dari":"IDR","ke":"JPY","jumlah":2000000}` | `kurs` `{"ke":"JPY","dari":"IDR","jumlah":2000000}` | ya |
| awal | Berapa kurs euro ke rupiah tanggal 1 Oktober 2026? | `kurs` `{"dari":"EUR","tanggal":"2026-10-01"}` | `kurs` `{"dari":"EUR","ke":"IDR","tanggal":"2026-10-01"}` | ya |
| awal | Tanggal merah bulan Mei 2027 apa saja? | `libur_nasional` `{"tahun":2027,"bulan":5}` | `libur_nasional` `{"bulan":5,"tahun":2027,"termasukCutiBersama":true}` | ya |
| awal | Libur nasional tahun 2026 tanpa cuti bersama | `libur_nasional` `{"tahun":2026,"termasukCutiBersama":false}` | `libur_nasional` `{"termasukCutiBersama":false,"tahun":2026}` | ya |
| awal | Kalau saya kirim dokumen hari ini dan prosesnya 10 hari kerja, kapan selesai? Hitung dulu hari kerja dari hari ini sampai 15 Desember 2026 | `hitung_hari_kerja` `{"dari":"2026-11-29","sampai":"2026-12-15"}` | `hitung_hari_kerja` `{"sampai":"2026-12-15","dari":"2026-11-29"}` | ya |
| awal | Ada berapa hari kerja di bulan Maret 2027? | `hitung_hari_kerja` `{"dari":"2027-03-01","sampai":"2027-03-31"}` | `hitung_hari_kerja` `{"dari":"2027-03-01","sampai":"2027-03-31","cutiBersamaLibur":true}` | ya |
| awal | Saya karyawan swasta, cuti bersama tetap masuk. Berapa hari kerja 1 sampai 31 Desember 2026? | `hitung_hari_kerja` `{"cutiBersamaLibur":false}` | `hitung_hari_kerja` `{"cutiBersamaLibur":false,"dari":"2026-12-01","sampai":"2026-12-31"}` | ya |
| baru | Besok di Kota Bandung hujan nggak? | `prakiraan_cuaca` `{"lokasi":"/bandung/i"}` | `prakiraan_cuaca` `{"lokasi":"Kota Bandung","hari":1}` | ya |
| baru | Cuaca 3 hari ke depan di Sleman gimana? | `prakiraan_cuaca` `{"lokasi":"/sleman/i"}` | `prakiraan_cuaca` `{"lokasi":"Sleman","hari":3}` | ya |
| baru | Ada peringatan cuaca ekstrem di Jawa Tengah sekarang? | `peringatan_cuaca` `{"wilayah":"/jawa tengah/i"}` | `peringatan_cuaca` `{"wilayah":"Jawa Tengah"}` | ya |
| baru | Berapa harga cabai rawit hari ini? | `harga_pangan` `{"komoditas":"/cabai/i"}` | `harga_pangan` `{"komoditas":"cabai rawit"}` | ya |
| baru | Harga beras medium di Jawa Timur berapa sekarang? | `harga_pangan` `{"provinsi":"/jawa timur/i","komoditas":"/beras/i"}` | `harga_pangan` `{"komoditas":"beras medium","provinsi":"Jawa Timur","tingkat":"konsumen"}` | ya |
| baru | Harga gabah di tingkat petani hari ini berapa? | `harga_pangan` `{"tingkat":"produsen"}` | `harga_pangan` `{"komoditas":"beras","tingkat":"produsen"}` | ya |
| baru | Jam berapa maghrib di Surabaya hari ini? | `jadwal_sholat` `{"kota":"/surabaya/i"}` | `jadwal_sholat` `{"kota":"Surabaya","tanggal":""}` | ya |
| baru | Jadwal imsak Kota Medan sebulan penuh Desember 2026 | `jadwal_sholat` `{"kota":"/medan/i","bulan":"2026-12"}` | `jadwal_sholat` `{"bulan":"2026-12","kota":"Kota Medan"}` | ya |
| baru | Bagaimana pergerakan dolar terhadap rupiah selama November 2026? | `riwayat_kurs` `{"dari":"USD","mulai":"2026-11-01"}` | `riwayat_kurs` `{"ke":"IDR","mulai":"2026-11-01","sampai":"2026-11-30","dari":"USD"}` | ya |
| baru | Euro naik atau turun terhadap rupiah dari Januari sampai Juni 2026? | `riwayat_kurs` `{"dari":"EUR","mulai":"2026-01-01"}` | `riwayat_kurs` `{"ke":"IDR","mulai":"2026-01-01","sampai":"2026-06-30","dari":"EUR"}` | ya |
| baru | Kecamatan apa saja yang ada di Kota Bandung? | `cari_wilayah`  | `cari_wilayah` `{"nama":"Kota Bandung"}` | ya |
| baru | Kode wilayah Kabupaten Sleman berapa? | `cari_wilayah` `{"nama":"/sleman/i"}` | `cari_wilayah` `{"nama":"Sleman"}` | ya |
| dataset | stunting | `ambil_dataset` `{"kataKunci":"/stunting/i"}` | `ambil_dataset` `{"kataKunci":"stunting"}` | ya |
| dataset | teknologi | `ambil_dataset` `{"kataKunci":"/teknologi/i"}` | `cari_dataset` `{"kataKunci":"teknologi"}` | tidak |
| dataset | Berapa jumlah UMKM di Kota Bandung? | `ambil_dataset` `{"kataKunci":"/umkm/i"}` | `ambil_dataset` `{"mulai":0,"kataKunci":"UMKM Kota Bandung","maksBaris":50}` | ya |
| dataset | Data angka kemiskinan di Jawa Tengah | `ambil_dataset` `{"kataKunci":"/miskin/i"}` | `ambil_dataset` `{"kataKunci":"kemiskinan Jawa Tengah"}` | ya |
| dataset | Produksi padi per kecamatan di Kabupaten Demak | `ambil_dataset` `{"kataKunci":"/padi/i"}` | `ambil_dataset` `{"kataKunci":"produksi padi demak"}` | ya |
| dataset | Dataset apa saja yang tersedia soal pariwisata? | `cari_dataset` `{"kataKunci":"/wisata/i"}` | `cari_dataset` `{"kataKunci":"pariwisata"}` | ya |
| dataset | Ada berapa rumah sakit di Kalimantan Barat? | `ambil_dataset` `{"kataKunci":"/rumah sakit/i"}` | `cari_wilayah` `{"nama":"Kalimantan Barat"}` | tidak |
| dataset | Berapa jumlah penduduk dan luas Kabupaten Sleman? | `cari_wilayah` `{"nama":"/sleman/i"}` | `cari_wilayah` `{"nama":"Sleman"}` | ya |
