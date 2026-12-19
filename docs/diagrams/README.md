# Arsitektur awal

```text
React + Vite (ponsel)
  |-- IndexedDB: outbox (fondasi tersedia), cache master (rencana)
  |-- PWA manifest + service worker (rencana F-11)
  +-- /api --> Hono / Cloudflare Workers --> Cloudflare D1
                    |-- sesi + izin per operasi (rencana, saat ini fail closed)
                    |-- ledger, biaya, ROP, laporan (slot service)
                    +-- deduplikasi UUID + batch atomik (rencana)

packages/shared: tipe, peran, skema validasi bersama
```

Tidak ada integrasi pemasok, pelanggan, atau pembayaran.
