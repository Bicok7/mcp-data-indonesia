# mcp-data-indonesia

Server [MCP](https://modelcontextprotocol.io) yang memberi asisten AI (Claude, Cursor, atau model lokal) akses ke data publik Indonesia yang tidak ada di data latihannya: gempa, prakiraan cuaca, dan peringatan dini cuaca dari BMKG; harga pangan harian dari Badan Pangan Nasional; jadwal sholat Kemenag; kode wilayah, penduduk, dan luas daerah sampai desa; kurs rupiah beserta riwayatnya; hari libur nasional serta cuti bersama sesuai SKB 3 Menteri; dan dataset instansi pemerintah di [data.go.id](https://data.go.id), dari stunting sampai produksi padi, cukup dengan kata kunci. Empat belas tool, semuanya gratis dan tanpa API key. Data yang jarang berubah bisa [ditarik dulu ke komputer sendiri](#data-lokal), lalu dijawab dari sana dalam hitungan milidetik.

```
Pertanyaan: Berapa hari kerja dari 16 Maret sampai 27 Maret 2026 kalau saya karyawan swasta yang tetap masuk saat cuti bersama?

> model memanggil hitung_hari_kerja({"dari":"2026-03-16","sampai":"2026-03-27","cutiBersamaLibur":false})
  hasil: 9 hari kerja dari Senin 2026-03-16 sampai 2026-03-27 (12 hari kalender, 2 hari Sabtu/Minggu, 1 hari libur).
```

Contoh lengkapnya, dijalankan dengan model lokal, ada di [docs/demo-ollama.md](docs/demo-ollama.md).

## Demo

![Konsol demo: pertanyaan hari kerja dijawab tanpa MCP dan dengan MCP](docs/screenshots/06-bandingkan.png)

Folder [demo/](demo/) berisi klien kecil untuk mencoba server ini di browser. Model lokal berjalan lewat Ollama, server ini dijalankan lewat stdio, dan hasil setiap tool ditampilkan dari `structuredContent`-nya sebagai tabel, peta, atau kalender. Mode **Bandingkan** menjalankan pertanyaan yang sama dua kali, tanpa dan dengan MCP. Pada gambar di atas, tanpa MCP model menjawab 12 hari kerja (semua hari kalender ikut dihitung); dengan MCP jawabannya 9, sesuai kalender di bawahnya.

```bash
ollama pull qwen2.5:7b
npm ci && npm run build   # server di folder root
cd demo
npm ci
npm start                 # buka http://localhost:4310
```

Model bisa diganti dengan `OLLAMA_MODEL`, alamat Ollama dengan `OLLAMA_URL`. Ada 18 pertanyaan contoh; `1`-`9` dan `0` menjalankan sepuluh yang pertama, sisanya lewat klik atau palet perintah. Pintasan lain: `/` ke kolom pertanyaan, `J`/`K` pindah baris riwayat, `Ctrl K` palet perintah.

| Contoh | Tool | Tampilan |
| --- | --- | --- |
| Barusan ada gempa di mana? Berapa magnitudonya, dan ada potensi tsunami? | `gempa_terbaru` | [Peta lokasi, magnitudo, kedalaman](docs/screenshots/01-gempa-terbaru.png) |
| Tampilkan 5 gempa terakhir yang dirasakan warga | `daftar_gempa` | [Peta dan tabel yang bisa diurutkan](docs/screenshots/02-gempa-dirasakan.png) |
| 100 dolar Singapura berapa rupiah hari ini? | `kurs` | [Hasil konversi dan tabel cepat](docs/screenshots/03-kurs.png) |
| Libur nasional dan cuti bersama apa saja di bulan Desember 2026? | `libur_nasional` | [Daftar libur dan jarak harinya](docs/screenshots/04-libur-desember.png) |
| Berapa hari kerja dari 16 sampai 27 Maret 2026 untuk karyawan swasta? | `hitung_hari_kerja` | [Kalender hari kerja](docs/screenshots/05-hari-kerja.png) |
| Gempa magnitudo 5 ke atas yang terakhir terjadi di mana saja? | `daftar_gempa` | [Peta gempa M5+](docs/screenshots/11-gempa-m5.png) |
| Berapa kurs 1 dolar Amerika ke rupiah pada 2 Januari 2020? | `kurs` | [Kurs tanggal tertentu](docs/screenshots/12-kurs-2020.png) |
| Apa saja libur nasional dan cuti bersama di tahun 2027? | `libur_nasional` | [Libur satu tahun penuh](docs/screenshots/13-libur-2027.png) |
| Ada berapa hari kerja di bulan Mei 2026 untuk ASN? | `hitung_hari_kerja` | [Kalender satu bulan](docs/screenshots/14-hari-kerja-mei.png) |
| 1 juta rupiah kalau ditukar ke yen Jepang dapat berapa? | `kurs` | [Rupiah ke yen](docs/screenshots/15-rupiah-yen.png) |
| Besok di Kota Bandung hujan nggak? Tampilkan prakiraan per jamnya. | `prakiraan_cuaca` | [Prakiraan per 3 jam](docs/screenshots/16-cuaca-bandung.png) |
| Peringatan dini cuaca ekstrem apa saja yang sedang berlaku sekarang? | `peringatan_cuaca` | [Tabel peringatan per provinsi](docs/screenshots/17-peringatan-cuaca.png) |
| Harga cabai hari ini berapa? Naik atau turun dari kemarin? | `harga_pangan` | [Harga dan perubahannya](docs/screenshots/18-harga-cabai.png) |
| Harga bahan pokok di Jawa Timur hari ini berapa saja? | `harga_pangan` | [Harga per provinsi](docs/screenshots/19-pangan-jatim.png) |
| Jam berapa maghrib di Surabaya hari ini? | `jadwal_sholat` | [Jadwal satu hari](docs/screenshots/20-maghrib-surabaya.png) |
| Jadwal imsak dan sholat Kota Bandung untuk sebulan penuh Desember 2026 | `jadwal_sholat` | [Jadwal satu bulan](docs/screenshots/21-imsakiyah.png) |
| Bagaimana pergerakan dolar Amerika terhadap rupiah selama November 2026? | `riwayat_kurs` | [Grafik dan KPI](docs/screenshots/22-dolar-november.png) |
| Kode wilayah Kabupaten Sleman berapa, dan kecamatan apa saja di dalamnya? | `cari_wilayah` | [Kode dan kecamatannya](docs/screenshots/23-kode-wilayah.png) |

Halaman **Data** mencari langsung tanpa model. Ketik kata kunci seperti `stunting`, `cabai jatim`, `penduduk sleman`, atau `libur mei 2027`; [aturan sederhana](demo/server/cari.ts) mengubahnya ke satu panggilan tool dan menampilkan panggilan itu di atas hasilnya. Kata yang tidak cocok dengan tool mana pun dicari sebagai dataset di data.go.id: berkasnya diunduh, dibaca, ditampilkan beserta instansi dan tautan asalnya, lalu disimpan. Di halaman yang sama ada isi data lokal dan tombol untuk menariknya.

![Dataset stunting dari data.go.id beserta interpretasinya](docs/screenshots/26-interpretasi.png)

Tombol **Interpretasi** meminta model menjelaskan data yang sedang tampil: apa isinya, angka yang menonjol, dan apa yang tidak bisa disimpulkan. Terendah, tertinggi, rata-rata, dan total dihitung oleh kode lalu diberikan ke model, supaya model kecil tidak menghitung sendiri. Model 7B tetap bisa salah baca, jadi tabelnya selalu tampil di bawahnya.

### Memakai Claude sebagai model

Bawaannya Ollama. Claude bisa dipilih di demo kalau ada kredensial Claude API:

```bash
ant auth login            # atau isi ANTHROPIC_API_KEY
npm start
```

Model bawaannya `claude-opus-5-5` (ganti dengan `ANTHROPIC_MODEL`). Pemakaiannya berbayar per token, dan pertanyaan beserta hasil tool dikirim ke Anthropic. Kalau sistem keamanan model menolak permintaan, API mengalihkannya ke model Claude lain. Tanpa kredensial, pilihan Claude menampilkan petunjuk dan sisanya tetap jalan dengan Ollama. Jalur Claude di demo diuji terhadap API tiruan, belum terhadap API sungguhan.

Claude Code tidak butuh API key terpisah: buka folder repo ini setelah `npm ci && npm run build`, dan server terdaftar lewat [.mcp.json](.mcp.json). Lihat [Pemasangan](#pemasangan).

Gambar lain: [tema gelap](docs/screenshots/07-gelap.png), [palet perintah](docs/screenshots/08-palet.png), [daftar tool dan argumennya](docs/screenshots/09-tool.png), [pencarian langsung](docs/screenshots/24-data-cari.png), dan [MCP Inspector](docs/screenshots/10-mcp-inspector.png) yang memvalidasi `structuredContent` terhadap `outputSchema`.

## Tool

| Tool | Isi | Sumber |
| --- | --- | --- |
| `gempa_terbaru` | Satu gempa terakhir: magnitudo, kedalaman, lokasi, potensi tsunami, daerah yang merasakan, peta guncangan | [BMKG](https://data.bmkg.go.id/gempabumi/) |
| `daftar_gempa` | 15 gempa M5+ terakhir, atau 15 gempa yang dirasakan. Bisa disaring per wilayah dan magnitudo | BMKG |
| `kurs` | Konversi antar sekitar 30 mata uang, termasuk IDR, untuk kurs terbaru atau tanggal tertentu sejak 1999 | [Frankfurter](https://frankfurter.dev), kurs referensi ECB |
| `libur_nasional` | Libur nasional dan cuti bersama 2026-2027 per tahun atau per bulan | SKB 3 Menteri via [setneg.go.id](https://www.setneg.go.id) |
| `hitung_hari_kerja` | Jumlah hari kerja di antara dua tanggal, dengan cuti bersama dianggap libur atau tidak | Data SKB di atas |
| `riwayat_kurs` | Kurs harian antara dua tanggal (maksimal 1 tahun): awal, akhir, tertinggi, terendah, perubahan persen | Frankfurter |
| `prakiraan_cuaca` | Prakiraan 3 jam-an sampai 3 hari: cuaca, suhu, kelembapan, angin, curah hujan. Nama kota/kabupaten dan kecamatan diubah otomatis ke kode desa BMKG | [BMKG](https://data.bmkg.go.id/prakiraan-cuaca/) |
| `peringatan_cuaca` | Peringatan dini cuaca ekstrem yang sedang berlaku, per provinsi, dengan kecamatan terdampak dan batas waktunya | BMKG nowcast |
| `harga_pangan` | Harga harian 27 komoditas (beras, cabai, bawang, daging, telur, gula, minyak, dll.) dibanding kemarin, nasional atau per provinsi, tingkat konsumen atau produsen | [Panel Harga Badan Pangan Nasional](https://panelharga.badanpangan.go.id) |
| `jadwal_sholat` | Imsak sampai isya untuk satu tanggal atau satu bulan, per kabupaten/kota | Data Kemenag (Bimas Islam) lewat [api.myquran.com](https://api.myquran.com) |
| `cari_wilayah` | Kode wilayah provinsi sampai desa/kelurahan, jumlah penduduk, luas, dan pencarian nama | Kemendagri (kode dan penduduk) dan BIG (luas) lewat [cahyadsn/wilayah](https://github.com/cahyadsn/wilayah); tanpa data lokal, kode saja lewat [wilayah.id](https://wilayah.id) |
| `cari_dataset` | Daftar dataset pemerintah yang cocok dengan kata kunci: judul, instansi, format | [data.go.id](https://data.go.id) (Satu Data Indonesia) |
| `ambil_dataset` | Isi satu dataset dari kata kunci atau id: berkasnya dicari, diunduh, dibaca, dan disimpan. Bisa disaring, dan kolom angkanya diringkas | Server instansi pemilik data, ditemukan lewat data.go.id |
| `status_data` | Data apa saja yang sudah ada di komputer ini dan kapan terakhir ditarik | Folder data lokal |

Ada juga prompt MCP `interpretasi`: di Claude Code, `/mcp__data-indonesia__interpretasi stunting` mengambil data topik itu lalu menjelaskannya.

Setiap tool mengembalikan teks untuk dibaca model, plus `structuredContent` yang divalidasi `outputSchema`, sehingga klien bisa memakai angkanya langsung. Tool tidak mengubah apa pun di sumbernya; yang ditulis hanya folder data lokal.

## Pemasangan

Butuh Node.js 20 atau lebih baru.

**Claude Code**

```bash
claude mcp add data-indonesia -- npx -y mcp-data-indonesia
```

Di folder repo ini langkah itu tidak perlu, karena [.mcp.json](.mcp.json) sudah mendaftarkannya; Claude Code meminta persetujuan saat pertama dibuka.

**Claude Desktop** (`claude_desktop_config.json`) dan **Cursor** (`.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "data-indonesia": {
      "command": "npx",
      "args": ["-y", "mcp-data-indonesia"]
    }
  }
}
```

Sebelum paket ini terbit di npm, ganti `npx -y mcp-data-indonesia` dengan `node /path/ke/mcp-data-indonesia/dist/index.js` setelah menjalankan `npm ci && npm run build`.

**Mencoba tanpa asisten AI**, pakai MCP Inspector:

```bash
npx @modelcontextprotocol/inspector --cli node dist/index.js --method tools/call --tool-name kurs --tool-arg dari=SGD --tool-arg jumlah=100
```

## Data lokal

Tanpa langkah ini semua tool tetap jalan dan mengambil data langsung dari sumbernya. Kalau ingin lebih cepat, tarik datanya sekali:

```bash
npm run sync                                        # semua bagian
npm run sync -- --hanya kurs,pangan                 # sebagian saja
npm run sync -- --lengkap                           # jadwal sholat 12 bulan ke depan
npm run sync -- --dataset "stunting,padi" --maks 50 # dataset data.go.id untuk topik tertentu
npm run sync -- --dataset semua                     # 52 topik umum, dari penduduk sampai olahraga
```

| Data | Yang disimpan | Request pertama kali |
| --- | --- | --- |
| Wilayah | 38 provinsi, 514 kabupaten/kota, 7.285 kecamatan, 83.762 desa/kelurahan, beserta penduduk dan luas | 3 |
| Kurs | Kurs harian ECB sejak 2010 untuk 30 mata uang | 1 |
| Harga pangan | Potret hari ini: nasional dan 38 provinsi, konsumen dan produsen | 78 |
| Jadwal sholat | 517 kabupaten/kota, bulan ini (atau 12 bulan dengan `--lengkap`) | sekitar 520 per bulan |
| Dataset | Semua berkas yang bisa dibaca dari topik yang diminta | tergantung topik |

Hasilnya berkas JSON di `~/.mcp-data-indonesia` (ganti dengan `MCP_DATA_INDONESIA_DIR`). Tool membaca dari sana dulu dan baru ke sumbernya kalau yang diminta tidak ada. Kolom `asal` di `structuredContent` menyebut `lokal` atau `sumber`.

- **Gempa, prakiraan cuaca, dan peringatan cuaca tidak pernah disimpan**, karena data lama di sini bisa menyesatkan.
- **Kurs terbaru** hanya dijawab dari data lokal kalau ditarik hari itu juga. **Harga pangan** disimpan per tanggal. Harga yang diambil langsung saat tool dipanggil juga ikut disimpan, jadi riwayatnya terkumpul sendiri. Kalau Badan Pangan sedang mati, potret terakhir dikirim dengan tanggalnya.
- **Dataset** yang pernah diambil tersimpan bersama kata kuncinya, jadi pencarian yang sama berikutnya tidak perlu internet. Setelah 30 hari isinya diambil ulang; kalau server instansinya mati, yang lama tetap dipakai.
- **Bisa dilanjutkan.** Harga pangan, jadwal sholat, dan dataset yang sudah ada tidak ditarik ulang. Badan Pangan membatasi 60 request per menit dan myquran 600 per jendela waktu; kalau terkena batas, sinkronisasi menunggu sesuai permintaan server, atau berhenti dan menyimpan yang sudah didapat kalau diminta menunggu lebih dari 90 detik.

## Yang tidak bisa ditarik

- **Seluruh katalog data.go.id.** Isinya sekitar 720 ribu dataset, dan portal hanya menyimpan tautan; berkasnya ada di server masing-masing instansi. Karena itu data ditarik per topik.
- **Dataset yang berkasnya bermasalah.** Pada satu penarikan 52 topik, sekitar 1.100 dataset terbaca dan 2.353 gagal: 506 server tidak menjawab, 434 alamat salah atau jaringan internal instansi, 345 berkas sudah dihapus (404), 432 kesalahan server lain, 253 sertifikat HTTPS tidak valid, 343 bukan tabel (PDF, peta, gambar, atau halaman web), dan 40 sebab lain. Sertifikat yang tidak valid tidak dilewati, karena isinya jadi tidak bisa dipercaya.
- **PDF, peta, dan gambar.** Yang dibaca: CSV, XLSX, XLS, JSON, dan tabel HTML, paling besar 15 MB dan 50.000 baris.
- **Tabel BPS.** API BPS mewajibkan API key, sedangkan server ini sengaja tanpa key. Sebagian angka BPS tetap muncul lewat data.go.id.
- **Jadwal sholat Kota Sofifi.** Kotanya ada di daftar myquran, jadwalnya tidak.
- **Gempa dan cuaca tanpa internet**, karena selalu diambil langsung.

## Saat sumber data bermasalah

- **Timeout 8 detik dan satu kali percobaan ulang**, tapi hanya untuk gangguan yang mungkin sementara (jaringan putus, timeout, HTTP 5xx). Error 4xx tidak diulang.
- **Cache di memori**: gempa 60 detik, peringatan cuaca 5 menit, kurs terbaru, prakiraan cuaca, dan harga pangan 1 jam, kurs tanggal lampau dan kode wilayah 7 hari, jadwal sholat 30 hari. Panggilan bersamaan berbagi satu request.
- **Data lama lebih baik daripada error.** Kalau BMKG tidak bisa dihubungi tapi data dari kurang dari 24 jam lalu masih ada, data itu dikirim dengan tanda `dataLama: true` dan kalimat PERHATIAN di teksnya. Instruksi server meminta model menyampaikan hal itu ke pengguna.
- **Kalau format data BMKG berubah** (kolom hilang, angka atau waktu tidak terbaca, daftar kosong), server mengembalikan pesan yang jelas, bukan crash atau angka `NaN`.

## Keputusan dan trade-off

| Keputusan | Alasan | Harganya |
| --- | --- | --- |
| Data libur disalin ke kode, bukan diambil dari API | API libur gratis yang ada (misalnya Nager.Date) hanya memuat 8 hari untuk Indonesia 2026, tanpa Idulfitri, Iduladha, Imlek, Nyepi, Waisak, dan cuti bersama | Harus diperbarui manual setiap SKB baru terbit, biasanya September |
| Kurs dari ECB lewat Frankfurter, bukan Bank Indonesia | Gratis, tanpa API key, ada data historis, dan formatnya stabil. JISDOR Bank Indonesia tidak punya API publik | Bukan kurs resmi BI. Deskripsi tool dan setiap jawaban menyebut hal ini |
| `strictObject` untuk semua skema input | Eval menemukan model mengirim argumen salah ketik (`termasikutiBersama`), dan skema biasa diam-diam membuangnya lalu memakai nilai bawaan | Model harus mengirim nama argumen persis |
| Cuti bersama dianggap libur secara bawaan | Berlaku untuk ASN dan banyak perusahaan | Untuk swasta yang tetap masuk, model harus memilih `cutiBersamaLibur: false`. Deskripsi tool menjelaskan kapan memakainya |
| Prakiraan cuaca untuk satu desa di kecamatan yang disebut, atau di kecamatan pertama kalau tidak disebut | API BMKG hanya menerima kode desa (adm4), dan cuaca antardesa dalam satu kecamatan jarang berbeda jauh | Untuk kabupaten yang luas, kecamatan pertama belum tentu mewakili. Jawaban menyebut kecamatan dan desa yang dipakai |
| Jadwal sholat lewat api.myquran.com | Kemenag tidak menyediakan API publik; myquran menyajikan data jadwal Kemenag per kabupaten/kota | API komunitas, bukan resmi. Kalau mati, tool ini error (data lama tetap dipakai selama masih di cache) |
| Data wilayah dari satu berkas SQL di GitHub, bukan API | 91.599 wilayah selesai dalam 3 request. Lewat wilayah.id butuh sekitar 7.800, dan server itu memutus koneksi setelah kira-kira 3.000 | Pihak ketiga; pemekaran wilayah baru terlambat kalau mereka terlambat |
| Pencarian data.go.id dibaca dari data yang tertanam di halaman hasilnya | Memakai pencarian yang sama dengan yang dilihat pengunjung, tanpa API key | Bisa rusak kalau portal mengubah halamannya. Kata kunci harus cocok dengan judul atau instansi |
| `ambil_dataset` mencoba beberapa hasil sampai ada yang terbaca | Banyak tautan di portal sudah mati, jadi hasil teratas sering gagal | Dataset yang didapat belum tentu yang paling relevan. Judul, instansi, dan tautannya selalu disebut |
| Kata kunci yang salah ketik diperbaiki lewat saran pencarian Wikipedia Indonesia | "teonologi" tidak menghasilkan apa pun di data.go.id | Kata kunci itu ikut terkirim ke Wikipedia, hanya kalau pencarian pertama kosong |
| Tabel dirapikan dengan aturan sebelum disimpan ([src/rapikan.ts](src/rapikan.ts)) | Berkas instansi dibuat untuk dicetak: kepala bertingkat dengan sel gabungan, baris "(1) (2) (3)", catatan di luar tabel. Aturannya disusun dari 1.422 berkas asli; dataset dengan kolom tanpa nama turun dari 340 menjadi 36 | Aturan bisa salah pada susunan yang belum pernah ditemui, misalnya dua tabel bersebelahan. Kolom yang tidak ditampilkan disebut di bawah tabel, dan tautan ke berkas asli selalu ada |
| Pembaca `.xls` ditulis sendiri | Banyak berkas pemerintah masih berformat Excel 97. Hasilnya dicocokkan dengan `xlrd` pada 10 berkas pemerintah: 8.905 sel, tanpa perbedaan | Hanya nilai sel; berkas berkata sandi ditolak |
| Harga 0 dari Badan Pangan dianggap "belum ada laporan", bukan Rp0 | Panel harga mengisi 0 untuk komoditas yang belum dilaporkan hari itu, terutama di tingkat provinsi | Komoditas itu tampil tanpa angka, bukan disembunyikan |
| String kosong untuk argumen opsional dianggap tidak diisi; `komoditas` boleh berupa daftar | Eval dan demo menemukan qwen2.5 mengirim `tanggal: ""` untuk "hari ini" dan `komoditas: ["beras", "cabai"]` | Skema input jadi sedikit lebih longgar |
| Lebih dari 8 peringatan cuaca tanpa saringan diringkas per provinsi di teks | Dengan 30-an peringatan, model 7B menyalin datanya mentah-mentah sebagai JSON | Kecamatan terdampak baru muncul setelah model bertanya per provinsi; `structuredContent` tetap berisi semuanya |
| Pencarian nama yang cocok persis dengan satu kabupaten/kota langsung menyertakan kecamatannya | Model 7B berhenti setelah satu panggilan lalu mengarang daftar kecamatan | Hasil sedikit lebih panjang untuk pertanyaan yang hanya butuh kodenya |
| Data lokal berupa berkas JSON, bukan SQLite | Datanya dibaca per kunci, dan tiap dataset punya berkas sendiri. `better-sqlite3` butuh binary native (dan crash di mesin pengembangan ini dengan Node 20), sedangkan `node:sqlite` baru ada di Node 22 | Tidak ada kueri bebas antar-dataset. Kalau riwayat harga sudah bertahun-tahun, SQLite lebih masuk akal |
| Pencarian di halaman Data memakai aturan, bukan model | Model 7B butuh 5-55 detik untuk menulis jawaban, padahal datanya sudah ada dalam milidetik | Hanya mengerti pola yang ditulis di `cari.ts`. Kata yang tidak dikenal dicari sebagai dataset |
| Transport stdio saja | Dipakai Claude Desktop, Claude Code, dan Cursor untuk server lokal. Tanpa server HTTP, tidak ada yang perlu diamankan atau di-hosting | Tidak bisa dipakai sebagai server jarak jauh |

## Evaluasi pemilihan tool

Server MCP hanya berguna kalau model memanggil tool yang tepat dengan argumen yang tepat, dan itu sepenuhnya bergantung pada nama, deskripsi, dan skema tool. [evals/pemilihan-tool.ts](evals/pemilihan-tool.ts) mengirim 32 pertanyaan sehari-hari ke `qwen2.5:7b` lewat Ollama, lalu memeriksa panggilan tool pertamanya. Hasil terakhir: [evals/hasil-pemilihan-tool.md](evals/hasil-pemilihan-tool.md).

| Versi | Set | Tool benar | Tool dan argumen benar | Yang diubah |
| --- | --- | --- | --- | --- |
| 1 | Awal | 11/12 | 11/12 | |
| 2 | Awal | 12/12 | 12/12 | Deskripsi `hitung_hari_kerja` menjelaskan cara menghitung satu bulan penuh, dan semua skema input jadi strict |
| 3 | Awal | 12/12 | 11/12 | Enam tool baru ditambahkan; deskripsi lima tool pertama tidak diubah |
| 3 | Baru | 12/12 | 12/12 | |
| 4 | Awal | 12/12 | 12/12 | Deskripsi `gempa_terbaru` menyebut kapan harus memakai `daftar_gempa` |
| 4 | Baru | 12/12 | 12/12 | |
| 5 | Awal | 12/12 | 12/12 | `status_data` ditambahkan |
| 5 | Baru | 12/12 | 12/12 | |
| 6 | Awal | 12/12 | 12/12 | Dua tool dataset ditambahkan, deskripsi `daftar_gempa` diperjelas |
| 6 | Baru | 12/12 | 12/12 | |
| 6 | Dataset | 6/8 | 6/8 | |

Set awal (12 pertanyaan) dipakai untuk memperbaiki deskripsi lima tool pertama, jadi angkanya terlalu optimistis. Set baru (12 pertanyaan untuk enam tool tambahan) ditulis sebelum eval pertama dijalankan dan tidak dipakai untuk menyetel deskripsi. Set dataset (8 pertanyaan) juga tidak.

Dua kegagalan di set dataset: "teknologi" dijawab dengan daftar dataset (`cari_dataset`), bukan isinya, dan "Ada berapa rumah sakit di Kalimantan Barat?" dijawab dengan `cari_wilayah`.

Kegagalan di versi 1: "Ada berapa hari kerja di bulan Maret 2027?" dijawab dengan memanggil `libur_nasional`. Kasus kedua tidak terhitung salah oleh eval, tapi terlihat di log: model mengirim `termasikutiBersama` (salah ketik), dan nilainya diam-diam diabaikan.

Di versi 3, "Tanggal merah bulan Mei 2027" kini dipanggil tanpa `bulan`, jadi model menerima libur setahun penuh dan harus memilih sendiri. Dengan sebelas tool, daftar tool yang dibaca model jauh lebih panjang, dan ini tampaknya cukup untuk menggeser satu jawaban. Set baru juga menemukan dua masalah yang lolos dari test: model mengirim `tanggal: ""` untuk "hari ini" (dulu ditolak validasi, sekarang dianggap kosong), dan memanggil `cari_wilayah` dengan `nama: "Kota Bandung", kodeInduk: "32.73"` untuk "kecamatan di Kota Bandung" (dulu hanya memberi tiga kecamatan yang namanya mengandung "Bandung", sekarang nama yang sama dengan induknya diabaikan). Keduanya kini punya test sendiri.

Versi 4 lahir dari demo, bukan dari eval: "Gempa magnitudo 5 ke atas yang terakhir terjadi di mana saja?" dijawab dengan `gempa_terbaru` (satu gempa) setelah tool bertambah jadi sebelas. Deskripsinya kini menyebut kapan harus memakai `daftar_gempa`. Pertanyaan Mei 2027 ikut benar lagi di versi ini, padahal tidak ada yang diubah untuk itu; pada model 7B, perubahan kecil di daftar tool bisa menggeser jawaban lain, jadi satu kali lulus belum berarti stabil.

Versi 6 mengulang kejadian itu. Setelah tool bertambah jadi 14, pertanyaan yang sama kembali dijawab dengan `gempa_terbaru`, dan lagi-lagi yang menemukannya tes demo, bukan eval. Larangan di deskripsi `gempa_terbaru` ternyata tidak cukup; `daftar_gempa` kini juga menyebut sendiri kapan ia dipakai.

Model yang lebih besar (Claude, GPT) kemungkinan lebih jarang salah daripada model 7B ini.

## Pengujian

```bash
npm test            # unit + integrasi lewat protokol MCP, tanpa internet
npm run test:live   # build, lalu jalankan dist/index.js lewat stdio ke semua sumber sungguhan
npm run eval        # 32 pertanyaan ke qwen2.5:7b lewat Ollama: apakah tool dan argumennya tepat
npm run contoh -- "Ada gempa di Aceh minggu ini?"   # contoh host MCP dengan Ollama
```

| Jenis | Jumlah | Yang diuji |
| --- | --- | --- |
| Unit | 93 | Parsing format BMKG (koordinat lintang selatan, koma desimal, kolom kosong `-`, format yang berubah, waktu yang tidak terbaca), kurs, jumlah dan validitas data SKB per tahun, hitung hari kerja (minggu Lebaran, libur di hari Minggu, lintas tahun, tanggal terbalik, tahun tanpa data), percobaan ulang HTTP, cache (TTL, data lama, error yang bukan dari sumber tidak disembunyikan, permintaan bersamaan), parsing RSS peringatan BMKG, normalisasi dan pencarian nama wilayah, harga 0 jadi tanpa laporan, penyimpanan lokal, sinkronisasi yang kena batas request atau gagal sebagian, pembaca CSV/XLSX/XLS/JSON/HTML, kepala tabel bertingkat dan sel gabungan, gambar yang diberi label CSV, ringkasan kolom angka (baris total, kode, dan tahun tidak ikut dihitung), penolakan alamat jaringan internal |
| Integrasi | 56 | Client dan server MCP sungguhan lewat `InMemoryTransport` dengan respons BMKG yang direkam: daftar tool, tool gempa, kurs, dan libur, cache 60 detik, sumber mati tanpa dan dengan data lama, BMKG mengirim daftar kosong, validasi input, argumen salah ketik, tool libur tanpa akses internet, nama kota ke kode desa BMKG, provinsi atau kecamatan yang salah, kota vs kabupaten bernama sama, riwayat kurs dengan rentang yang tidak valid, string kosong dan daftar komoditas dari model, ringkasan peringatan per provinsi, jawaban dari data lokal dan kembali ke sumber kalau datanya tidak ada, dataset dari kata kunci sampai isi tabel, portal yang mati |
| Live | 11 | Server hasil build lewat stdio ke sumber sungguhan dengan folder data kosong, termasuk BMKG cuaca, Badan Pangan, myquran, riwayat kurs, dan data.go.id |

Selain itu diuji manual dengan [MCP Inspector](https://github.com/modelcontextprotocol/inspector) dan model lokal (lihat demo). Demo punya pengujian end-to-end sendiri (`cd demo && npm run test:e2e`): kedelapan belas pertanyaan contoh, mode Bandingkan, halaman Data beserta tombol tarik datanya, dataset dan interpretasinya, tema gelap, palet perintah, dan layar ponsel, masing-masing diperiksa dengan axe. Karena butuh Ollama dan internet, pengujian ini hanya dijalankan lokal; `SCREENSHOTS=1` sekaligus memperbarui gambar di `docs/screenshots`. Aturan pencarian halaman Data diuji terpisah tanpa internet (`cd demo && npm test`).

## Memperbarui data libur

Saat SKB 3 Menteri untuk tahun berikutnya terbit, tambahkan satu blok tahun di [src/sources/libur-data.ts](src/sources/libur-data.ts) beserta nomor SKB dan tautan sumbernya. Test akan gagal kalau tanggalnya tidak valid, tidak urut, atau dobel. Tambahkan juga jumlah hari libur dan cuti bersama tahun itu ke test `data SKB`, supaya kesalahan salin langsung ketahuan.

## Yang akan saya tambah

- Memeriksa data libur otomatis terhadap pengumuman setneg.go.id di CI, supaya perubahan susulan dari pemerintah ketahuan.
- Lebih banyak pertanyaan di set eval baru, termasuk pertanyaan yang butuh dua tool berurutan (cari kode wilayah, lalu cuaca).

## Lisensi

MIT. Data gempa dan cuaca milik BMKG, data harga milik Badan Pangan Nasional, jadwal sholat milik Kemenag, dan dataset data.go.id milik instansi masing-masing; sebutkan sumbernya saat menampilkan. Setiap jawaban tool sudah menyertakan sumber.
