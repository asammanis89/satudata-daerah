# SatuData Daerah — Panduan Pengguna

> Demo portofolio independen, bukan portal Satu Data Indonesia. Semua data sintetis.

## Pengunjung umum
- **Beranda**: cari dataset atau pilih topik. **Katalog**: saring menurut topik/produsen, urutkan terbaru/terpopuler/judul.
- **Halaman dataset**: deskripsi, metadata, struktur kolom, pratinjau (25 baris per halaman), **Grafik cepat** (pilih kolom
  pengelompokan, nilai, jumlah/rata-rata/banyak baris, batang/garis), **Unduh** CSV/Excel/JSON, riwayat versi, contoh API.
- **API**: dokumentasi dan tautan "Coba" untuk setiap endpoint.

## Produsen data
Akun demo `produsen@satudata-demo.test` / `Demo12345` (Dinas Kesehatan fiktif).
1. **Kelola Dataset → Dataset Baru**: isi metadata. Kelengkapan minimal 75% agar bisa diajukan.
2. Di halaman dataset, **seret atau pilih berkas CSV/Excel**. Sistem langsung menampilkan tipe kolom, peringatan, galat,
   dan 10 baris pertama setelah dibersihkan. Galat harus diperbaiki; peringatan boleh diabaikan.
   - Format angka Indonesia (`1.234,5`) dan tanggal `31/12/2024` dikonversi otomatis.
   - Contoh berkas ada di folder `samples/` repositori.
3. **Simpan sebagai versi baru** → **Ajukan verifikasi**.
4. Jika dikembalikan (**Perlu revisi**), baca catatan walidata, perbaiki metadata atau unggah ulang, lalu ajukan lagi.
5. Untuk memperbarui dataset yang sudah terbit, unggah versi baru dan ajukan. Versi lama tetap tampil sampai disetujui.

## Walidata
Akun `walidata@satudata-demo.test`. Dasbor menampilkan antrean. Buka dataset berstatus *Menunggu verifikasi*, periksa
kelengkapan metadata, skor kualitas, peringatan, struktur kolom, dan pratinjau → **Setujui & terbitkan** atau **Minta revisi**.

## Administrator
Semua fitur + **Topik**, **Produsen Data**, **Manajemen Akun** (akun produsen wajib memilih organisasi), **Log Aktivitas**,
dan **Pulihkan data demo**.

## Alat Python (offline)
```bash
python -I tools/datacheck.py data.csv            # laporan
python -I tools/datacheck.py data.csv --json     # laporan JSON
python -I tools/datacheck.py data.csv --clean bersih.csv
```
Kode keluar 1 jika ada galat yang menghalangi unggah.
