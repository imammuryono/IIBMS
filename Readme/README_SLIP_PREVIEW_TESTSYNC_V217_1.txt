IIBMS - Sinkronisasi 2 File Unit Test Legacy Slip pasca-v2.17 (v2.17.1 -> 164 pass, 0 fail)
===========================================================================================
Akar Masalah 4 Error pada npm test pasca-v2.17 (160 pass, 4 fail):
- Seluruh 160 pengujian (termasuk seluruh test v2.17, v2.16, dan perbaikan preview
  Quotation Slip & Placing Slip) sudah LULUS (PASS).
- 4 kegagalan pada 2 file test lama (`tests/unit/slip_address_exclude_perils_v202.test.js`
  dan `tests/unit/slip_letterhead_wording_v201.test.js`) terjadi karena keduanya mencari
  string signature 2-parameter lama `function buildFullSlipDocumentHtml(...)` lengkap
  dengan kurung tutup, sedangkan di v2.17 fungsi tersebut menambahkan parameter opsional
  ke-3 `sigQrDataUrl = ''` untuk mengatasi ReferenceError saat preview.

Perbaikan v2.17.1 (`scripts/sync_slip_tests_v217_1.js`):
- Menyelaraskan pencarian `indexOf` pada kedua file test tersebut menjadi
  `'function buildFullSlipDocumentHtml('` (membuat cadangan `.bak.v2171` dan langsung
  memverifikasi ketiga file test terkait).
- Tidak mengubah `frontend/js/app.js`, backend, database, maupun unit test lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/sync_slip_tests_v217_1.js
   (Pastikan muncul pesan SUCCESS dan seluruh test v2.01, v2.02, dan v2.17 langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 164 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
