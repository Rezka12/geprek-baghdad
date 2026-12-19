# Rencana verifikasi

Pemeriksaan scaffold: `npm run typecheck`, `npm run build`, migrasi SQLite/D1 lokal, smoke `/api/health`, serta penolakan endpoint bisnis tanpa sesi.

## Hasil verifikasi scaffold — 13 November 2026

- Instalasi npm berhasil dan menghasilkan `package-lock.json`; audit saat instalasi melaporkan 0 kerentanan.
- `npm run typecheck` lulus untuk API, web, dan shared.
- `npm run build` lulus: bundel Worker dry-run dan bundel produksi Vite. Dalam sandbox, `XDG_CONFIG_HOME` dan `WRANGLER_LOG_PATH` diarahkan ke `.wrangler/` di workspace serta `WRANGLER_SEND_METRICS=false` untuk menghindari penulisan konfigurasi ke profil pengguna.
- Migrasi dieksekusi pada SQLite in-memory: 13 tabel, foreign key aktif, `integrity_check=ok`. Migrasi melalui runtime D1 lokal/remote belum dijalankan.
- Smoke test langsung pada bundel Hono: health 200, bahan tanpa sesi 401, auth placeholder 501, sync tanpa sesi 401, route tidak dikenal 404.
- Pengujian browser, alur bisnis, PWA, dan sinkronisasi belum dilakukan karena fitur tersebut masih scaffold.

## Pengujian setelah implementasi

Sebelum uji operasional, implementasikan dan uji:

- Semua peran, rangkap peran, akun nonaktif, perubahan ROP hanya Pemilik, koreksi/backup hanya Pemilik.
- Saldo: terima 10, pakai 3, buang 1 => 6; opname fisik 5 => selisih -1 dan saldo 5. Penjualan tidak memotong stok kedua kali.
- Biaya: stok 10 senilai 100.000 + terima 10 senilai 140.000 => biaya satuan 12.000; laporan historis memakai snapshot.
- Koreksi mempertahankan transaksi lama, identitas pengoreksi dan alasan; biaya dan laporan efektif diperbarui konsisten.
- Offline reload setelah pernah online, pencatatan seluruh transaksi harian, restart browser, retry jaringan, ACK hilang, UUID ganda, payload konflik, sinkron dari dua perangkat, opname terlambat.
- Perangkat bersama: antrean pengguna A tidak dikirim atas nama pengguna B; akun nonaktif ditolak saat server memvalidasi ulang.
- SS/ROP sementara dan hasil baseline; nol porsi tidak menghasilkan pembagian nol; terbuang dan selisih stok tidak dihitung dua kali.
- Backup lengkap dapat dibaca dan dipulihkan dalam prosedur uji terpisah; password hash/secret tidak terbuka pada laporan umum.

UAT mengikuti alur pagi → penerimaan → produksi → penjualan → stok toko habis → bahan terbuang → opname → laporan. Target UAT/SUS menunggu kesepakatan pemilik.
