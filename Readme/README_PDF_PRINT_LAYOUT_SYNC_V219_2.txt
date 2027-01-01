IIBMS - Penyelarasan 1 Baris CSS Print untuk Unit Test v1.76 (v2.19.2 -> 167 pass, 0 fail)
==========================================================================================
Akar Masalah (9 pass, 1 fail pada v2.19.1):
- Aturan CSS untuk menyembunyikan header/footer inline saat cetak di `frontend/js/app.js`
  ditulis terpecah 4 baris, sedangkan `tests/unit/per_page_header_footer_letterhead_v176.test.js`
  baris 14 memeriksa format 1 baris:
  `.print-inline-header, .print-inline-footer { display: none !important; }`

Perbaikan v2.19.2 (`scripts/apply_pdf_print_layout_sync_v219_2.js`):
- Menyatukan aturan `.print-inline-header, .print-inline-footer { display: none !important; }`
  menjadi 1 baris di dalam `buildPrintLetterheadPageCss()` (`frontend/js/app.js`) dengan
  cadangan otomatis `.bak.v2192`.
- Mempertahankan 100% perbaikan sinkronisasi Save as PDF / Nitro PDF v2.19 dan tidak mengubah
  backend, database, maupun fitur lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_pdf_print_layout_sync_v219_2.js
   (Pastikan muncul pesan SUCCESS dan seluruh 10 test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 167 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
