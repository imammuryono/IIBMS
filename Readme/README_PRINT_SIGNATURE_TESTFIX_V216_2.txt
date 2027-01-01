IIBMS - Sinkronisasi 1 Unit Test Legacy Terakhir pasca-v2.16 (v2.16.2 -> 162 pass, 0 fail)
==========================================================================================
Akar Masalah (161 pass, 1 fail):
- Seluruh 161 pengujian (termasuk seluruh test v2.16 & v2.16.1) sudah LULUS (PASS).
- 1 test lama yang gagal (`tests/unit/queries_full_slip_v172.test.js` baris 30:
  "openHistoricalSlipWindow must use buildFullSlipDocumentHtml") terjadi karena
  pada v2.16 fungsi `openHistoricalSlipWindow()` mengambil QR tanda tangan dari server
  (`await fetchDocumentSignatureQrUrl(...)`) lalu memanggil
  `buildFullSlipDocumentHtml(rec, stageMode, histQrUrl)` (3 argumen, bukan 2 argumen
  dan posisinya bergeser lebih jauh dari batas slice lama).

Perbaikan v2.16.2 (`scripts/fix_queries_slip_test_v216_2.js`):
- Memperlebar potongan slice `openHistoricalSlipWindow` dan menyelaraskan assertion
  agar menerima argumen ke-3 `histQrUrl` pada `buildFullSlipDocumentHtml(rec, stageMode, histQrUrl)`
  (membuat cadangan `.bak.v2162` dan langsung memverifikasi file test tersebut).
- Tidak mengubah frontend/js/app.js, backend, database, maupun unit test lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/fix_queries_slip_test_v216_2.js
   (Pastikan muncul pesan SUCCESS dan queries_full_slip_v172.test.js langsung lulus 0 fail).
4. Jalankan: npm test (harus 162 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
