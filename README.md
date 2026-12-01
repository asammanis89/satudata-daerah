<div align="center">

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="public/brand/logo-on-dark.svg">
  <img src="public/brand/logo.svg" alt="SatuData Daerah" height="64">
</picture>

### Data daerah yang sudah diperiksa, tinggal unduh

Portal data terbuka: dataset dari tiap dinas diperiksa otomatis dan oleh walidata, lalu terbit untuk diunduh siapa saja.

[**Coba demo langsung →**](https://satudata-daerah-demo.space.fast/) &nbsp;·&nbsp; [Tentang aplikasi](https://satudata-daerah-demo.space.fast/tentang.html) &nbsp;·&nbsp; [Panduan pengguna](docs/USER_GUIDE.md) &nbsp;·&nbsp; [Dokumentasi teknis](#dokumentasi)

![Demo live](https://img.shields.io/badge/demo-live-2563EB?style=flat-square)
![TypeScript](https://img.shields.io/badge/TypeScript-0F172A?style=flat-square&logo=typescript&logoColor=white)
![Hono](https://img.shields.io/badge/Hono-0F172A?style=flat-square&logo=hono&logoColor=white)
![Python](https://img.shields.io/badge/Python_3-0F172A?style=flat-square&logo=python&logoColor=white)
![Tes](https://img.shields.io/badge/tes-56%2F56_%2B_9_Python-2563EB?style=flat-square)

<img src="docs/screenshots/01-beranda.webp" alt="Beranda SatuData Daerah: banner foto sawah, kotak pencarian, kartu jumlah dataset, baris data, unduhan" width="100%">

</div>

> **Demo portofolio independen.** Tidak berafiliasi dengan portal Satu Data Indonesia atau instansi mana pun, dan bukan prosedur
> resmi. "Kabupaten Contoh", dinas-dinasnya, dan semua angka **sintetis**.

## Apa ini?

Data dari dinas sering tersimpan dalam format yang berbeda-beda dan susah dipakai ulang. Di SatuData Daerah, produsen data
mengunggah CSV atau Excel, sistem **memeriksa isinya secara otomatis** (kolom kosong, baris ganda, format angka Indonesia,
tanggal), memberi **skor kualitas**, lalu walidata menyetujui sebelum dataset terbit. Pengunjung bisa melihat isinya dalam
tabel dan grafik, lalu mengunduhnya sebagai CSV, Excel, atau JSON, tanpa perlu akun.

## Alur kerjanya

<img src="docs/screenshots/00-alur.webp" alt="Alur: unggah data, diperiksa otomatis, diajukan, disetujui walidata, terbit dan diunduh" width="100%">

## Fitur andalan

### Lihat isi data sebelum mengunduh
Pratinjau tabel, grafik cepat, metadata, dan tombol unduh CSV, Excel, atau JSON.

<img src="docs/screenshots/04-halaman-dataset.webp" alt="Halaman dataset dengan pratinjau dan tombol unduh" width="100%">

### Katalog yang mudah dijelajah
Cari dataset, saring per topik atau produsen, urutkan yang terbaru atau terpopuler.

<img src="docs/screenshots/03-katalog.webp" alt="Katalog dataset" width="100%">

### Ruang kerja walidata
Antrean dataset yang menunggu pemeriksaan, lengkap dengan skor kualitas.

<img src="docs/screenshots/05-dasbor-walidata.webp" alt="Dasbor walidata" width="100%">

## Tampilan lain

<table>
  <tr>
    <td width="50%" valign="top"><img src="docs/screenshots/02-beranda-gelap.webp" alt="Tema gelap"><br><sub><b>Tema gelap</b> — Satu klik di tombol bulan/matahari.</sub></td>
    <td width="50%" align="center" valign="top"><img src="docs/screenshots/06-hp.webp" alt="Tampilan di HP" width="240"><br><sub><b>Di HP</b> — Nyaman dibuka di HP.</sub></td>
  </tr>
</table>

## Fitur utama

| | |
|---|---|
| **Katalog** | pencarian, filter topik/produsen, urutan terbaru atau terpopuler |
| **Halaman dataset** | metadata, struktur kolom, pratinjau bertahap, grafik cepat, riwayat versi |
| **Unduh** | CSV, Excel (XLSX), JSON |
| **Pemeriksaan otomatis** | deteksi pemisah, jenis kolom, angka format Indonesia (`1.234,5`), tanggal, baris ganda, sel kosong |
| **Persetujuan walidata** | draf → diajukan → terbit, atau revisi dengan catatan; versi lama tetap tayang selama versi baru diperiksa |
| **Alat Python** | `tools/datacheck.py` menjalankan aturan pemeriksaan yang sama tanpa internet |
| **Untuk pengembang** | API data terbuka baca-saja di `/api/v1` (tersembunyi dari menu utama, ada di bagian "Untuk pengembang aplikasi") |
| **Tampilan** | tema terang/gelap, animasi halus, halaman admin "Tampilan Situs" |

## Coba sendiri

1. Buka **https://satudata-daerah-demo.space.fast/** untuk menjelajah katalog tanpa akun.
2. Untuk ruang kerja, masuk dengan akun demo (kata sandi semua akun: `Demo12345`).

| Peran | Email | Yang bisa dicoba |
|---|---|---|
| Produsen data (Dinkes) | `produsen@satudata-demo.test` | buat dataset, unggah CSV/Excel, ajukan |
| Walidata | `walidata@satudata-demo.test` | periksa, setujui, minta revisi |
| Administrator | `admin@satudata-demo.test` | semua fitur, topik, produsen, akun, log |

Contoh file untuk diunggah ada di folder [`samples/`](samples).

## Teknologi

| Bagian | Yang dipakai |
|---|---|
| Tampilan | TypeScript, Vite (multi-halaman), Bootstrap 5.3, Chart.js, GSAP |
| Server | Hono di Spacefast Functions, validasi dengan zod |
| Database | Space DB (MySQL) di produksi, SQLite di komputer lokal |
| Data | read-excel-file, write-excel-file, Python 3 (alat offline) |

## Kualitas & keamanan

- **56 tes otomatis** (SQLite) + **9 tes Python**, plus tes kesamaan hasil TypeScript ↔ Python; rangkaian tes juga diuji di MariaDB 10.4.
- Diuji di browser pada layar desktop dan HP, lalu dicek ulang di situs live.
- Dataset yang belum terbit tidak pernah keluar lewat API publik; unggahan dibatasi ukuran, jumlah baris, dan jenisnya.

Detail: [laporan uji](docs/TEST_REPORT.md) · [review keamanan](docs/SECURITY_REVIEW.md)

## Jalankan di komputer

Butuh Node.js 22.5 atau lebih baru (dan Python 3 untuk alat offline).

```bash
npm install
npm run dev     # API http://127.0.0.1:8789 (SQLite, data demo terisi otomatis) + web http://localhost:5175
python -I tools/datacheck.py samples/posyandu-format-indonesia.csv --clean bersih.csv
```

## Dokumentasi

[Spesifikasi produk](docs/PRODUCT_SPEC.md) · [Arsitektur](docs/ARCHITECTURE.md) · [Database](docs/DATABASE_DESIGN.md) ·
[API](docs/API_DOCUMENTATION.md) · [Sistem desain](docs/DESIGN_SYSTEM.md) · [Panduan pengguna](docs/USER_GUIDE.md) ·
[Laporan uji](docs/TEST_REPORT.md) · [Review keamanan](docs/SECURITY_REVIEW.md) · [Deployment](docs/DEPLOYMENT.md) ·
[Atribusi open source](OPEN_SOURCE_ATTRIBUTIONS.md)

Bagian dari [portofolio 10 aplikasi web layanan publik](https://github.com/asammanis89/government-portfolio).
Foto banner: Silas Baisch / Unsplash.

## Lisensi

Belum ada lisensi. Lisensi pustaka pihak ketiga: lihat [OPEN_SOURCE_ATTRIBUTIONS.md](OPEN_SOURCE_ATTRIBUTIONS.md).
