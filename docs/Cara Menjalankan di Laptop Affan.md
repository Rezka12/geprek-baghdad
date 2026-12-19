# Cara Menjalankan geprek-baghdad di Laptop Affan

Disesuaikan dengan isi laptop `laptop-tlafpqok` per 19 Des 2026.

| Komponen | Yang ada di laptop | Status |
| --- | --- | --- |
| Repo | `C:\affan\kulyeah\Sem 7\Capstone\geprek-baghdad` (patch nama Arjuna sudah diterapkan) | Siap |
| PHP XAMPP | `C:\xampp\php`, versi 8.2.12, ekstensi `zip`, `gd`, `mbstring`, `pdo_mysql` aktif | **Pakai yang ini** |
| PHP lain | `C:\php`, versi 8.5.0 | **Jangan dipakai** untuk proyek ini |
| MySQL | MariaDB XAMPP, port 3306, user `root` tanpa kata sandi | Siap, database belum dibuat |
| Composer | `C:\ProgramData\ComposerSetup`, memanggil `php` dari PATH | Siap, asal PATH diatur (langkah 1) |
| Node.js | `C:\Program Files\nodejs`, npm 11.6.2 | Siap |
| Python | Tidak ditemukan di lokasi instalasi biasa | Hanya perlu untuk menu Prediksi |

## Kenapa PHP 8.5 di C:\php tidak boleh dipakai

Paket `openspout/openspout` 4.24.5 (dipakai untuk unduh laporan Excel) hanya mendukung PHP 8.1 sampai 8.3. Kalau `composer install` jalan dengan PHP 8.5, Composer akan menolak dengan pesan "openspout/openspout requires php ~8.1.0 || ~8.2.0 || ~8.3.0". PHP XAMPP 8.2.12 lolos.

Composer di laptopmu memanggil `php` yang pertama ditemukan di PATH. Karena itu setiap terminal backend harus diawali langkah 1.

## 1. Arahkan terminal ke PHP XAMPP (setiap buka terminal backend)

Buka PowerShell, lalu:

```powershell
$env:Path = "C:\xampp\php;" + $env:Path
php -v
```

Pastikan keluarannya `PHP 8.2.12`. Perubahan ini hanya berlaku di jendela terminal itu, jadi PHP 8.5 untuk keperluan lain tidak terganggu.

## 2. Nyalakan MySQL dan buat database (sekali)

Buka XAMPP Control Panel, klik **Start** di baris MySQL. Lalu di PowerShell:

```powershell
& 'C:\xampp\mysql\bin\mysql.exe' -u root -e "CREATE DATABASE IF NOT EXISTS ayam_baghdad CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
```

Tidak perlu `-p`, root XAMPP-mu tanpa kata sandi.

## 3. Siapkan dan jalankan Laravel (terminal 1)

Di terminal yang sama dengan langkah 1:

```powershell
cd "C:\affan\kulyeah\Sem 7\Capstone\geprek-baghdad\apps\server"
Copy-Item .env.example .env
composer install
php artisan key:generate
php artisan migrate
php artisan baghdad:user pemilik@example.com --name="Pemilik"
```

Empat baris terakhir sampai `baghdad:user` cukup sekali. Saat diminta, isi kata sandi minimal 10 karakter. `.env` tidak perlu diubah karena isinya (database `ayam_baghdad`, user `root`, kata sandi kosong) sudah cocok dengan XAMPP-mu.

Setiap kali mau menjalankan aplikasi:

```powershell
$env:Path = "C:\xampp\php;" + $env:Path
cd "C:\affan\kulyeah\Sem 7\Capstone\geprek-baghdad\apps\server"
php artisan serve --host=127.0.0.1 --port=8000
```

Biarkan jendela ini terbuka.

## 4. Jalankan website (terminal 2)

Buka PowerShell baru:

```powershell
cd "C:\affan\kulyeah\Sem 7\Capstone\geprek-baghdad"
npm.cmd ci
npm.cmd run dev:web
```

`npm.cmd ci` cukup sekali (atau setiap `package-lock.json` berubah). Pakai `npm.cmd`, bukan `npm`, supaya tidak terhalang execution policy PowerShell.

Buka **http://127.0.0.1:5173** (pakai `127.0.0.1`, bukan `localhost`, kalau tidak login akan gagal). Masuk dengan akun Pemilik, lalu isi **Kelola bahan** dan **Menu & resep**.

## 5. Prediksi penjualan (opsional, terminal 3)

Python belum ditemukan di laptopmu. Cek dulu:

```powershell
python --version
```

Kalau yang muncul Microsoft Store atau error, pasang Python 3.12 dari python.org dan centang **Add python.exe to PATH** saat instalasi. Setelah itu:

```powershell
cd "C:\affan\kulyeah\Sem 7\Capstone\geprek-baghdad\apps\forecast"
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn main:app --host 127.0.0.1 --port 8001
```

Tanpa langkah ini aplikasi tetap jalan normal. Menu Prediksi hanya menampilkan "Layanan prediksi sedang tidak tersedia".

## Data demo untuk presentasi (opsional)

Isinya 35 hari transaksi dan 3 akun, kata sandi semua `BaghdadDemo!2026`: `pemilik@baghdad.test`, `dapur@baghdad.test`, `kasir@baghdad.test`. Seeder hanya mau jalan di database bernama `ayam_baghdad_demo`, jadi data aslimu tidak tertimpa.

```powershell
$env:Path = "C:\xampp\php;" + $env:Path
& 'C:\xampp\mysql\bin\mysql.exe' -u root -e "CREATE DATABASE IF NOT EXISTS ayam_baghdad_demo CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
cd "C:\affan\kulyeah\Sem 7\Capstone\geprek-baghdad\apps\server"
$env:DB_DATABASE = 'ayam_baghdad_demo'
php artisan migrate
php artisan db:seed --class=DemoSeeder
php artisan serve --host=127.0.0.1 --port=8000
```

Terminal 2 dijalankan seperti biasa.

## Kalau ada error

| Gejala | Penyebab | Perbaikan |
| --- | --- | --- |
| `openspout/openspout requires php ~8.1.0 \|\| ~8.2.0 \|\| ~8.3.0` | Terminal masih memakai PHP 8.5 | Jalankan langkah 1, cek `php -v` |
| `No application encryption key` | `key:generate` belum dijalankan | `php artisan key:generate` |
| `SQLSTATE[HY000] [2002]` | MySQL XAMPP belum Start | Start MySQL di XAMPP Control Panel |
| `Unknown database 'ayam_baghdad'` | Langkah 2 belum dijalankan | Jalankan perintah `CREATE DATABASE` |
| Login gagal atau error 419 | Dibuka lewat `localhost` | Buka `http://127.0.0.1:5173` |
| `Port 5173 is already in use` | Vite lama masih jalan | Tutup terminal lama |
| `npm.ps1 cannot be loaded` | Execution policy PowerShell | Pakai `npm.cmd` |
