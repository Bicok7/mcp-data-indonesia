# Demo: model lokal memakai server ini

Dijalankan dengan `npm run contoh -- "..."`, model `qwen2.5:7b` lewat Ollama, 29 November 2026.
Model hanya diberi daftar tool dari server (nama, deskripsi, skema). Tool dan argumennya dipilih sendiri oleh model.

## Gempa yang dirasakan

```
Pertanyaan: Ada gempa yang dirasakan di Aceh akhir-akhir ini?

> model memanggil daftar_gempa({"batas":5,"jenis":"dirasakan","wilayah":"Aceh"})
  hasil: Gempa dirasakan terakhir menurut BMKG (wilayah "Aceh"): …

Jawaban model:
Terakhir ini terjadi gempa yang dirasakan di wilayah Aceh. Gempa tersebut memiliki magnitudo 4,6, kedalaman 11 km,
dan terjadi pada 28 November 2026 pukul 15:30:40 WIB. Lokasinya berada di laut 125 km barat Jantho-Aceh Besar.
Gempa ini dirasakan dengan skala intensitas II - III di Banda Aceh dan II - III di Aceh Besar. Sumber informasi: BMKG.
```

## Hari kerja untuk karyawan swasta

Model mengubah "tetap masuk saat cuti bersama" menjadi `cutiBersamaLibur: false` hanya berdasarkan deskripsi tool.

```
Pertanyaan: Berapa hari kerja dari 16 Maret sampai 27 Maret 2026 kalau saya karyawan swasta yang tetap masuk saat cuti bersama?

> model memanggil hitung_hari_kerja({"sampai":"2026-03-27","cutiBersamaLibur":false,"dari":"2026-03-16"})
  hasil: 9 hari kerja dari Senin 2026-03-16 sampai 2026-03-27 (12 hari kalender, 2 hari Sabtu/Minggu, 1 hari libur). …

Jawaban model:
Dari 16 Maret sampai 27 Maret 2026, ada 9 hari kerja jika Anda karyawan swasta yang tetap masuk saat cuti bersama.
- Total hari kalender: 12 hari (16 Maret - 27 Maret)
- Hari Sabtu dan Minggu: 2 hari
- Libur nasional: 1 hari (Kamis, 2026-03-19: Hari Suci Nyepi)
Jadi, tersisa 9 hari kerja selama periode tersebut.
```

## Kurs

```
Pertanyaan: Kalau saya punya 500 dolar Singapura, jadi berapa rupiah?

> model memanggil kurs({"ke":"IDR","dari":"SGD","jumlah":500})
  hasil: 500 SGD = 7.124.500 IDR (kurs tanggal 2026-11-27). …

Jawaban model:
Anda memiliki 500 dolar Singapura yang setara dengan 7.124.500 rupiah (kurs tanggal 2026-11-27).
1 SGD setara dengan 14.249 IDR. Sumber: Frankfurter (kurs referensi Bank Sentral Eropa).
```
