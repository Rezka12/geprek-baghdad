# Ayam Baghdad · Persediaan harian

Aplikasi pencatatan pembelian, penjualan, pemakaian bahan, dan perencanaan belanja. Antarmuka mobile mengacu pada prototipe Figma dan revisi laporan Ayam Baghdad.

| Direktori | Layanan |
| --- | --- |
| `apps/web` | React, Vite, TypeScript, Tailwind CSS |
| `apps/server` | Laravel 12, Sanctum, MySQL |
| `apps/forecast` | Tidak dipakai lagi (menu Prediksi dihapus karena tidak ada di prototype dan laporan) |

## Menjalankan di Windows

Siapkan Node.js 22.12+, PHP 8.2+ dengan PDO MySQL, Composer, Python 3.11+, dan MySQL yang sedang berjalan. Buat database kosong dengan nama `ayam_baghdad` atau gunakan nama lain yang Anda tetapkan di `apps/server/.env`.

Di direktori proyek:

```powershell
npm ci
cd apps/server
Copy-Item .env.example .env
composer install
php artisan key:generate
```

Isi `DB_HOST`, `DB_PORT`, `DB_DATABASE`, `DB_USERNAME`, dan `DB_PASSWORD` di `apps/server/.env` sesuai instalasi lokal. Jalankan migrasi dan buat akun Pemilik pertama. Perintah akan meminta kata sandi.

```powershell
php artisan migrate
php artisan baghdad:user pemilik --name="Pemilik"
cd ../..
npm run dev:api
```

Di terminal kedua, mulai frontend dari direktori proyek.

```powershell
npm run dev:web
```

Buka [website lokal](http://127.0.0.1:5173). Setelah masuk sebagai Pemilik, gunakan **Kelola pengguna** untuk membuat akun Petugas Dapur dan Petugas Toko. Gunakan **Kelola bahan** dan **Menu & resep** untuk mengisi data usaha. Ubah nama yang ditampilkan lewat `VITE_BUSINESS_NAME` di `apps/web/.env.local`.

Masuk memakai **username** (bukan email). Frontend memakai proxy Vite untuk `/api` dan `/sanctum` pada pengembangan lokal. Jika memasang build pada server, arahkan kedua jalur itu ke Laravel pada origin HTTPS yang sama dengan frontend, teruskan rute lain ke `index.html`, dan isi `SANCTUM_STATEFUL_DOMAINS` sesuai hostname pemasangan.

## Aturan operasional

- Sisa bahan dihitung per hari. Pemakaian aktual per bahan diprioritaskan apabila tersedia. Resep tervalidasi menjadi dasar estimasi saat pemakaian aktual kosong. Hasil pemeriksaan fisik menyimpan selisih untuk ditinjau.
- Daftar belanja memakai rata-rata pembelian pada hingga 14 hari sebanding, dibulatkan sesuai kelipatan pembelian. `SHOPPING_MINIMUM_DAYS` berawal dari 3. Pemilik dapat mengisi manual dan menyetujui hasilnya.
- Ringkasan harian membandingkan pembelian per bahan dengan rata-rata hari berkondisi sama. Selisih paling banyak 5% dianggap "Sesuai".
- Koreksi tidak mengubah transaksi lama. Sistem menambah entri pembalik sebesar selisihnya, lalu mencatat alasannya di riwayat koreksi. Koreksi berlaku untuk pembelian, pemakaian, bahan terbuang, dan penjualan.
- Penjualan dicatat per varian dan per sesi (pagi, siang, sore, malam). Stok habis dicatat dengan satu tombol, termasuk pilihan "Ayam (semua varian)".
- Jika koneksi terputus saat aplikasi masih terbuka, transaksi tersimpan di IndexedDB dan dikirim kembali saat koneksi pulih. Bahan atau menu harus pernah dimuat pada akun yang sama. Transaksi yang ditolak tampil di **Sinkronisasi**.
- Backup terenkripsi dapat dipulihkan dengan kunci aplikasi yang sama. Simpan `APP_KEY` bersama konfigurasi pemasangan secara terpisah. Pemulihan mengganti data operasional dan mengakhiri sesi pengguna.

## Data demo

Siapkan database MySQL kosong bernama `ayam_baghdad_demo` dengan akun database lokal Anda.

```sql
CREATE DATABASE IF NOT EXISTS ayam_baghdad_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

Di terminal backend, gunakan database demo untuk sesi PowerShell tersebut.

```powershell
cd apps/server
$env:APP_ENV = 'local'
$env:DB_DATABASE = 'ayam_baghdad_demo'
$env:APP_URL = 'http://127.0.0.1:8014'
$env:SANCTUM_STATEFUL_DOMAINS = 'localhost:5181'
$env:SESSION_COOKIE = 'ayam_baghdad_demo_session'
php artisan migrate
php artisan db:seed --class=DemoSeeder
php artisan serve --host=127.0.0.1 --port=8014
```

Di terminal kedua, jalankan frontend demo dari direktori proyek.

```powershell
$env:LARAVEL_PROXY_URL = 'http://127.0.0.1:8014'
$env:VITE_BUSINESS_NAME = 'Ayam Baghdad (Demo)'
npm.cmd run dev --workspace @ayam-baghdad/web -- --port 5181
```

Buka [Ayam Baghdad (Demo)](http://localhost:5181). Alamat ini memakai penyimpanan browser tersendiri dari alamat operasional `http://127.0.0.1:5173`. Semua akun berikut memakai password `BaghdadDemo!2026`.

| Peran | Username |
| --- | --- |
| Pemilik | `pemilik` |
| Petugas Dapur | `dapur` |
| Petugas Toko | `toko` |

Data mencakup 35 hari hingga tanggal seeding, resep dan harga, pembelian, pemakaian, bahan terbuang, penjualan, stok habis, opname, satu koreksi, serta daftar belanja yang disetujui untuk besok. Riwayat tersebut dapat dipakai untuk melihat laporan PDF dan Excel.

Untuk melihat antrean **Sinkronisasi**, masuk sebagai Petugas Dapur, buka **Pemakaian** saat online, aktifkan **Offline** pada Network di DevTools, lalu simpan satu transaksi. Setelah kembali online, buka **Sinkronisasi** untuk memantau pengiriman.

## Pemeriksaan

```powershell
npm run typecheck
npm run build
php apps/server/artisan route:list --path=api
```

Prototipe ini menggunakan IndexedDB dan ikon Lucide React. Pemasangan PWA dan cache Service Worker, Dexie, Recharts, Pandas, Scikit-learn, Statsmodels, Docker, dan integrasi GitHub dijadwalkan terpisah.
