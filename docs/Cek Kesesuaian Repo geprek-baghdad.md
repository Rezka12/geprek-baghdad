# Cek Kesesuaian Repo geprek-baghdad dengan Laporan Ayam Baghdad

Tanggal cek: 19 Desember 2026. Repo: `Rezka12/geprek-baghdad`, commit `73ea640`.

## Acuan yang dipakai

1. Diagram Ayam Baghdad terbaru di folder `Diagram Ayam Baghdad` (use case 17 Des, ERD 18 Des). Aktor: Pemilik, Petugas Dapur, Petugas Toko.
2. `Laporan Capstone Bab I-IV Ayam Baghdad.md` (15 Des).

Catatan penting: laporan .md lebih tua dari diagram dan isinya sudah berbeda dengan diagram (laporan masih 2 aktor Pemilik dan Karyawan, rasio bahan per kg ayam, kategori hari kuliah/libur/hujan/tutup, Cloudflare D1). Repo ini mengikuti diagram, bukan laporan .md. Jadi sebelum laporan dikumpulkan, teks Bab I.4, III, dan IV perlu disamakan dengan diagram dan repo.

## 1. Use case vs fitur repo

| Use case | Aktor di diagram | Di repo | Status |
| --- | --- | --- | --- |
| Login | Semua | Login email + kata sandi (Sanctum), menu per peran | Sesuai |
| Kelola Data Bahan | Petugas Dapur | Kelola Bahan, akses Pemilik + Dapur | Sesuai |
| Kelola Resep Menu | Pemilik | Menu & Resep, ada tanda resep tervalidasi | Sesuai |
| Catat Pembelian | Pemilik | Pembelian (receipt), hanya Pemilik | Sesuai |
| Catat Penjualan | Petugas Toko | Penjualan per menu, Pemilik + Toko | Sesuai |
| Catat Ayam Habis | Petugas Toko | Stok habis per menu dengan jam | Sesuai, tapi beda dengan ERD (lihat bagian 2) |
| Catat Pemakaian / Sisa Bahan | Petugas Dapur | Dipecah jadi 3 menu: Pemakaian, Bahan terbuang, Stock Opname | Sebagian. Fungsinya ada, tapi penamaannya bertentangan dengan laporan |
| Lihat Ringkasan Harian | Pemilik | Beranda per peran | Sesuai |
| Buat Daftar Belanja | Petugas Dapur | Hanya Pemilik | **Tidak sesuai** |
| Lihat Laporan + Unduh Laporan | Pemilik | Rekap periode, unduh PDF dan XLSX | Sesuai |
| Koreksi Transaksi | Pemilik | Koreksi dengan riwayat sebelum/sesudah | Sesuai |
| Sinkronisasi Data Offline | Semua | Antrean IndexedDB, kirim ulang tiap 20 detik | Sebagian (lihat NFR-02) |
| Backup dan Restore Data | Pemilik | Backup terenkripsi, restore mengganti data | Sesuai |

Fitur di repo yang **tidak ada** di use case diagram:

- **Prediksi penjualan** (layanan Python FastAPI terpisah). Laporan I.4.2 menyebut prediksi berbasis AI di luar cakupan. Metodenya memang statistik sederhana (rata-rata 14 hari atau rata-rata hari yang sama), tapi tetap fitur tambahan yang tidak ada di FR, use case, maupun activity diagram.
- **Kelola Pengguna** (Pemilik membuat akun Petugas Dapur dan Petugas Toko). Wajar ada, tapi belum ada use case-nya.
- **Kondisi hari** (kuliah, libur, sepi). Ada di FR-06 laporan .md (dengan nilai kuliah, libur, hujan, tutup) dan di ERD (`kondisi_hari`), tapi tidak ada use case khusus di diagram 17 Des.

## 2. ERD vs struktur database repo

| ERD (18 Des) | Repo (migration) | Catatan |
| --- | --- | --- |
| PENGGUNA (username) | `users` (email) | Login pakai email, bukan username |
| BAHAN | `ingredients` + `purchase_step` | Ada kolom tambahan kelipatan pembelian |
| MENU (varian_sambal) | `menus` (description, recipe_validated) | Varian sambal disimpan per transaksi penjualan, bukan di menu |
| RESEP | `recipes` | Sesuai |
| OPERASIONAL_HARIAN (kondisi_hari, waktu_habis) | `operational_days` (condition) | Waktu habis tidak di sini, tapi per transaksi `sold_out` per menu |
| PEMBELIAN, PENJUALAN, PEMAKAIAN_BAHAN, PEMERIKSAAN_FISIK | Satu tabel `transactions` dengan kolom `type` | **Beda besar.** 4 entitas ERD digabung jadi 1 tabel |
| DAFTAR_BELANJA (sumber, disetujui_oleh, disetujui_pada) | `shopping_lists` (user_id) | Tidak ada kolom sumber |
| DETAIL_BELANJA (jumlah_saran, jumlah_disetujui) | `shopping_items` (quantity) | Hanya menyimpan jumlah final. Jumlah saran tidak disimpan |
| KOREKSI_TRANSAKSI | `corrections` | Sesuai |

Risiko: dosen penguji bisa membandingkan ERD di laporan dengan database aplikasi. Pilihannya dua: ERD disesuaikan dengan repo, atau repo diubah jadi tabel terpisah sesuai ERD. Yang lebih murah adalah memperbarui ERD, tapi ERD jadi kurang "rapi" untuk mata kuliah karena satu tabel transaksi menampung semua jenis.

## 3. Kebutuhan nonfungsional dan perhitungan

| Kebutuhan | Di repo | Status |
| --- | --- | --- |
| NFR-01 pencatatan maksimal 2 menit per hari | Belum bisa dinilai tanpa uji pengguna | Belum diuji |
| NFR-02 berjalan sebagai PWA di Chrome Android | Tidak ada manifest dan service worker. Aplikasi tidak bisa dibuka tanpa sinyal, antrean offline hanya bekerja saat aplikasi sudah terbuka | **Tidak sesuai** |
| NFR-03 hasil perhitungan sama dengan Excel acuan | Lihat di bawah | Perlu dicek |
| FR-07 prakiraan permintaan termasuk hari ayam habis lebih awal | Saran belanja = rata-rata **pembelian** hingga 14 hari dengan kondisi sama, dibulatkan ke kelipatan pembelian. Tidak ada koreksi untuk hari ayam habis lebih awal | **Tidak sesuai** dengan II.2.2 dan FR-07 |
| FR-09 menandai hari yang belum direkap | Laporan hanya menampilkan hari yang punya data, tidak menandai hari kosong | Tidak ada |
| Tabel IV.8 lingkungan perangkat lunak (Cloudflare D1, Workbox) | Laravel 12, MySQL, FastAPI | **Tidak sesuai**, Tabel IV.8 harus direvisi bila repo ini dipakai |

## 4. Hasil uji jalan (19 Des, database SQLite, data demo 35 hari)

Semua lolos: login 3 peran, pembatasan akses per peran, catat penjualan, ayam habis, pemakaian, pembelian, kirim ulang transaksi tidak dobel, beranda per peran, saran dan persetujuan daftar belanja, koreksi beserta riwayat, laporan, unduh PDF dan XLSX, prediksi (dengan dan tanpa layanan Python), backup, dan restore. Build frontend dan typecheck juga lolos.

Yang belum diuji: MySQL asli (dipakai SQLite), tampilan di HP Android, dan kondisi tanpa sinyal di browser.

## 5. Rekomendasi urutan perbaikan

1. **Putuskan dulu repo mana yang dipakai** (repo ini atau `geprek-arjuna-app`). Semua poin lain tergantung keputusan ini.
2. Tambahkan PWA (`vite-plugin-pwa`) supaya NFR-02 dan klaim offline-first di laporan benar.
3. Beri akses Buat Daftar Belanja ke Petugas Dapur, atau ubah use case bila keputusan terbaru memang hanya Pemilik.
4. Ganti label menu "Stock Opname", "Transaksi Stok", "Persediaan" menjadi istilah yang sesuai laporan (mis. "Pemeriksaan sisa bahan", "Pencatatan bahan").
5. Buang menu Prediksi penjualan, atau masukkan ke FR, use case, dan activity diagram. Opsi buang lebih sesuai cakupan dan mengurangi 1 layanan yang harus dijalankan.
6. Samakan ERD dengan database (atau sebaliknya).
7. Samakan teks laporan Bab I.4.2, III.2, IV.1.2 sampai IV.3 dengan diagram terbaru dan stack yang dipakai.
