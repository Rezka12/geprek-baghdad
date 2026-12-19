# Kontrak awal API

Prefix `/api`. `GET /api/health` berjalan dan mengembalikan `{status:"ok",stage:"scaffold"}`.
Route auth saat ini 501; seluruh route bisnis dan sync 401 sampai verifikasi sesi diimplementasikan. Setelah sesi, stub bisnis 501. Tidak ada CRUD aktif, akun awal, maupun bypass autentikasi.
Endpoint modul mengikuti nama file di `apps/api/src/routes/`. Web memakai proxy Vite ke port 8787 saat pengembangan; produksi membutuhkan routing `/api` ke Worker atau konfigurasi origin/cookie/CORS yang dibatasi.

## Rencana sinkronisasi (belum implementasi)

1. UUID dibuat sekali di perangkat untuk setiap transaksi. Tanggal bisnis lokal `YYYY-MM-DD`, timestamp audit UTC ISO-8601; pelaporan hari usaha memakai Asia/Jakarta.
2. Simpan di IndexedDB sebelum menampilkan keberhasilan lokal; cache master/resep dan snapshot sesi harus dirancang untuk perangkat bersama.
3. Server mengambil pencatat dari sesi, memvalidasi jenis, payload dan peran per operasi. Jangan percaya role/actor dari klien.
4. Klaim ID + fingerprint dan tulis ledger dalam batch D1 atomik. Duplikat identik mengembalikan ACK tanpa menambah stok lagi; payload berbeda atau actor berbeda ditolak sebagai konflik.
5. Hapus outbox hanya setelah ACK. Retry gagal dengan backoff; konflik butuh resolusi, tidak dibuang diam-diam. Sinkron opname terlambat dan koreksi harus direkonsiliasi kronologis.

`sinkronisasi` adalah fondasi DDL saja: atomicity, hash, ACK, dan anti duplikasi harus diimplementasikan dan diuji sebelum dipakai.
