# Acuan kebutuhan

PRD Aplikasi Persediaan Geprek Arjuna, 13 November 2026, disalin sebagai `PRD Aplikasi Persediaan Geprek Arjuna.pdf`.
Lingkup satu lokasi, pencatatan bahan harian, tiga peran yang dapat dirangkap.
Seluruh kode saat ini scaffold. Pemetaan berikut menunjukkan lokasi pengembangan, bukan status selesai.

| ID | Kebutuhan | Modul web | API | Iterasi | Prioritas |
| --- | --- | --- | --- | --- | --- |
| F-01 | Login dan menu per peran | auth; app/providers | auth; middleware | 1 | Wajib |
| F-02 | Kelola/nonaktifkan pengguna | users | users | 1 | Wajib |
| F-03 | Data bahan dan satuan | bahan | bahan | 1 | Wajib |
| F-04 | Menu dan resep per porsi | menu-resep | resep | 1 | Wajib |
| F-05 | Penerimaan dan biaya rata-rata | penerimaan | penerimaan; costing | 1 | Wajib |
| F-06 | Pemakaian per sesi | pemakaian | pemakaian | 1 | Wajib |
| F-07 | Bahan terbuang dan alasan | bahan-terbuang | bahan-terbuang | 1 | Wajib |
| F-08 | Stock opname dan penyesuaian | stock-opname | stock-opname | 1 | Wajib |
| F-09 | Porsi terjual per menu | penjualan | penjualan | 1 | Wajib |
| F-10 | Koreksi tanpa menghapus transaksi lama | koreksi | koreksi | 1 | Wajib |
| F-11 | Pencatatan offline dan sinkron | offline; SyncProvider | sync | 1 | Wajib |
| F-12 | Permintaan toko, kirim/kosong | permintaan-stok | permintaan-stok | 2 | Sebaiknya |
| F-13 | Peringatan stok mencapai ROP | persediaan | persediaan; rop | 2 | Wajib |
| F-14 | Pemilik mengubah batas dan ROP | bahan; persediaan | bahan; rop | 2 | Wajib |
| F-15 | Saran daftar belanja | daftar-belanja | daftar-belanja | 2 | Sebaiknya |
| F-16 | Biaya bahan per porsi | menu-resep; laporan | laporan; costing | 2 | Wajib |
| F-17 | Laporan selisih, terbuang, stok habis | laporan | laporan; reporting | 2 | Wajib |
| F-18 | Unduh seluruh data | backup | backup | 2 | Sebaiknya |
| F-19 | Ringkasan stok dan penjualan | dashboard | dashboard | 2 | Sebaiknya |

## Keputusan rancangan

- Pemilik memperoleh semua fitur. F-14 hanya Pemilik walaupun F-03 juga dapat diakses Dapur: otorisasi akhir harus per operasi/field, bukan hanya per modul.
- 10 tabel inti mengikuti PRD; `pengguna_peran` mendukung rangkap peran, `koreksi` menyimpan audit, `sinkronisasi` mendukung ID global. Ketiganya adalah perluasan teknis, bukan perubahan lingkup bisnis.
- `bahan` tidak memiliki kolom saldo stok. Saldo dihitung dari transaksi dan penyesuaian opname.
- Porsi terjual untuk pemakaian teoretis, tidak mengurangi stok lagi setelah pemakaian produksi.
- Draf menyimpan snapshot biaya saat pemakaian/terbuang dan resep saat penjualan agar laporan historis tidak berubah setelah master diedit.
- Koreksi masih rancangan: tentukan proyeksi transaksi efektif dan hitung ulang biaya kronologis sebelum endpoint koreksi dibuka. Audit JSON saja belum mengubah saldo.
- Daftar belanja dapat dihitung dari ROP; bila daftar edit pengguna perlu disimpan, tambahkan migrasi setelah keputusan kebutuhan.
- Batas stok/ROP awal dari pemilik sampai baseline 14–28 hari cukup. Tidak memasukkan target KPI, toleransi atau lead time buatan.

## Pertanyaan terbuka PRD

Toleransi per bahan, bahan selain ayam/tepung/cabai, waktu tunggu pemasok, perangkat dan penggunaan bersama, serta target KPI/UAT/SUS masih harus disepakati. Tidak menghalangi pembuatan struktur.

Tidak mencakup pembayaran, data pelanggan, akuntansi lengkap, integrasi pesanan, AI, atau multi-cabang.
