IIBMS - Perbaikan 1 Unit Test v1.76 pasca-v2.19 (v2.19.1 -> 167 pass, 0 fail)
=============================================================================
Akar Masalah:
- Pada v2.19, `buildPrintLetterheadPageCss()` mengganti CSS `@media print` sehingga
  aturan `thead { display: table-header-group }` dan `tfoot { display: table-footer-group }`
  yang diperiksa oleh `tests/unit/per_page_header_footer_letterhead_v176.test.js`
  ikut terhapus.

Perbaikan v2.19.1 (`scripts/apply_pdf_print_layout_sync_v219_1.js`):
- Mengembalikan aturan `.print-page-frame > thead` (`display: table-header-group !important`)
  dan `.print-page-frame > tfoot` (`display: table-footer-group !important`) beserta
  `.print-page-header-spacer` / `.print-page-footer-spacer` di dalam `buildPrintLetterheadPageCss()`,
  sambil mempertahankan 100% perbaikan sinkronisasi PDF v2.19 (`padding: 114px 48px 88px 48px !important`,
  margin 48px sejajar, `min-height: auto !important`, dan `mix-blend-mode: multiply`).
- Tidak mengubah backend, database, maupun fitur lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_pdf_print_layout_sync_v219_1.js
   (Pastikan muncul pesan SUCCESS dan 6 file test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 167 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
