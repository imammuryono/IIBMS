IIBMS - Sinkronisasi Unit Test Colspan 9 Kolom Queries Closed Quotations (v2.05.1)
==================================================================================
Akar Penyebab 1 Error pada npm test (126 pass, 1 fail):
- Seluruh 126 unit test (termasuk v2.05) sudah LULUS (PASS).
- 1 test tersisa (tests/unit/queries_closed_search_history_v174.test.js baris 30) gagal
  karena masih memeriksa colspan="10" (format 10 kolom lama), sedangkan pada v2.05 tabel
  Closed Quotations (Production Records) (#txnClosedQueryTable) telah diubah menjadi
  9 kolom (tanpa Quotation Late) dengan colspan="9".

Perbaikan v2.05.1:
- Menambahkan scripts/sync_queries_closed_test_v2051.js untuk menyelaraskan assertion
  colspan="10" -> colspan="9" pada tests/unit/queries_closed_search_history_v174.test.js
  (membuat cadangan .bak.v2051 otomatis) dan langsung memverifikasinya.
- Tidak mengubah frontend/js/app.js, backend, skema database, maupun unit test lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/sync_queries_closed_test_v2051.js
   (Pastikan muncul pesan SUCCESS dan test langsung PASS).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 127 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
