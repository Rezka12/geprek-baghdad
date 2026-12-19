# Perbandingan Website geprek-baghdad vs Prototype Figma Ayam Baghdad

Pembaruan: 20 Desember 2026, setelah website disesuaikan dengan prototype.
Prototype: 20 layar di folder `Prototype Ayam Baghdad` (ekspor 18 Des).
Website: dibuka di ukuran HP 390 x 844 dengan data demo, masuk sebagai Pemilik, Petugas Dapur, dan Petugas Toko.
Gambar berdampingan (kiri prototype, kanan website) ada di folder `perbandingan-prototype`.

## Ringkasan

Keputusan tim: website mengikuti prototype. Semua 6 perbedaan prioritas tinggi dan 8 perbedaan prioritas sedang dari pengecekan 19 Des sudah diperbaiki. Sisa perbedaan ada di bagian D, semuanya kecil atau memang disengaja.

## A. Perbedaan prioritas tinggi (sudah diperbaiki)

| No | Layar | Sebelum | Sekarang |
| --- | --- | --- | --- |
| 1 | Laporkan Stok Habis | Form tanggal, jam, dropdown menu | Daftar "Ayam (semua varian)" dan tiap varian, tombol **Catat habis** satu ketukan, jam otomatis, status "Habis sejak 15.10 · dicatat Dina" |
| 2 | Penjualan | Per menu, varian diketik bebas, tanpa sesi | Per varian sambal + **sesi** (pagi/siang/sore/malam), total ayam, riwayat "Sesi siang · 94 potong" |
| 3 | Koreksi transaksi | Nilai lama ditimpa | **Entri pembalik**: transaksi lama tetap, sistem menambah selisihnya. Ada pratinjau "Akan dicatat entri pembalik: Ayam potong −5 kg" |
| 4 | Pemeriksaan fisik | Satu bahan per input lewat dropdown | Semua bahan tampil sekaligus dengan sisa menurut catatan dan selisih langsung per bahan |
| 5 | Ringkasan harian | Tidak ada | Layar baru: pembelian per bahan dibanding rata-rata hari sebanding, label Sesuai / Di bawah rata-rata / Di atas rata-rata |
| 6 | Biaya per porsi | Hanya total di daftar menu | Layar baru: rincian takaran × harga beli terakhir per bahan, total, dan peringatan bila harga belum lengkap |

## B. Perbedaan prioritas sedang (sudah diperbaiki)

| No | Bagian | Sekarang |
| --- | --- | --- |
| 7 | Header | Merah, "Sinkron 23.17" atau "Offline", jumlah **pending**, tombol Keluar bergaris putih. Saat offline muncul banner kuning |
| 8 | Navigasi bawah | Hanya ikon, isi per peran sesuai prototype. Tab di dalam halaman dihapus |
| 9 | Login | Username dan Password |
| 10 | Daftar belanja | "Daftar belanja besok", rata-rata beli dan saran per bahan, **Tambah bahan manual**, **Setujui dan simpan**, **Salin sebagai teks** |
| 11 | Pemakaian | Waktu produksi, **sesi produksi**, beberapa bahan, info "Dibeli hari ini" |
| 12 | Pembelian | Tanggal **dan waktu** beli, tempat beli (opsional), beberapa bahan |
| 13 | Beranda Pemilik | Ayam terjual per sesi, bahan terbuang 7 hari, selisih fisik, grafik pembelian ayam potong 7 hari |
| 14 | Lainnya | Kelompok Operasional, Pemilik, Data master seperti prototype |

Ikut disesuaikan: Bahan terbuang memakai tombol chip untuk alasan, Beranda Petugas Dapur dan Petugas Toko memakai kartu ikon "Catat sekarang", Sinkronisasi menampilkan daftar "Ditolak server" dengan tombol Kirim ulang dan Hapus.

## C. Fitur website yang tidak ada di prototype

| Fitur | Keputusan |
| --- | --- |
| Prediksi penjualan | **Dihapus** dari menu dan server |
| Persediaan / Sisa bahan | **Dihapus** dari menu. Data sisa bahan tetap dipakai di layar Pemeriksaan fisik |
| Kelola pengguna | Dipertahankan di Lainnya. Tanpa menu ini Pemilik tidak bisa membuat akun Petugas |
| Laporan: rekap harian dan selisih pemeriksaan fisik | Dipertahankan di bawah bagian yang ada di prototype |

## D. Sisa perbedaan

| No | Layar | Perbedaan | Alasan |
| --- | --- | --- | --- |
| 1 | Ringkasan harian | Ada isian tanggal dan kondisi hari di atas daftar | Prototype tidak punya tempat lain untuk menandai kondisi hari (FR-06) |
| 2 | Lainnya | Tambahan Biaya per porsi, Kelola pengguna, dan kelompok "Pencatatan petugas" | Pemilik mewarisi semua use case petugas, jadi perlu jalan masuk ke layar mereka |
| 3 | Menu & resep | Form resep memakai pilihan bahan + takaran per baris, bukan satu kolom per bahan | Jumlah bahan per resep berbeda-beda |
| 4 | Backup | Tidak ada progres per tabel | Data diambil sekaligus dalam satu file terenkripsi |
| 5 | Kelola bahan | Form tambah bahan memakai kolom "kelipatan pembelian" | Dipakai untuk membulatkan saran daftar belanja |
| 6 | Semua layar | Membuka aplikasi tanpa sinyal belum bisa. Yang sudah bisa: mencatat saat sinyal putus ketika aplikasi sudah terbuka | Perlu service worker (PWA), belum dikerjakan |

## Catatan pengujian 20 Des

- 26 pengecekan API lolos, termasuk login username, penjualan per sesi, ayam semua varian habis, koreksi entri pembalik (jumlah asli tetap, jumlah efektif berubah), ringkasan harian, unduh PDF dan Excel, serta backup dan restore.
- Uji offline: transaksi pemakaian tersimpan dengan status "1 pending", lalu terkirim otomatis setelah online.
- Akun lama yang dibuat dengan email tetap bisa masuk. Username diambil dari bagian depan email.
- Database yang dipakai saat uji adalah SQLite. MySQL/MariaDB XAMPP belum diuji langsung.
