IIBMS - Penutupan 2 Error Test Terakhir v2.12 (v2.12.3 -> 151 pass, 0 fail)
===========================================================================
Akar Masalah 2 Error Tersisa (149 pass, 2 fail):
1. tests/unit/per_page_header_footer_letterhead_v176.test.js:
   printBillingNoteDocument() perlu membungkus dokumen DN/CN di dalam
   `<div class="print-page-frame">` (sama seperti Historical Slip & Registration Slip)
   sehingga total wrapper `print-page-frame` kembali menjadi 3.
2. tests/unit/invoice_insured_qq_lob_v167.test.js:
   Assertion lama pada baris 16 masih memeriksa potongan markup inline style v1.67,
   padahal v2.12 sudah merender baris bilingual `Insured Name` / `Tertanggung`
   lengkap dengan `QQ` (`insuredDisplay` dari `note.client_qq`).

Perbaikan v2.12.3 (`scripts/apply_dn_cn_bilingual_v212_3.js`):
- Menambahkan wrapper `<div class="print-page-frame">` pada `printBillingNoteDocument()`
  di `frontend/js/app.js` (membuat cadangan `.bak.v2123`).
- Menyelaraskan 1 assertion pada `tests/unit/invoice_insured_qq_lob_v167.test.js`
  (membuat cadangan `.bak.v2123`).
- Langsung memverifikasi ketiga file test terkait dengan path eksplisit (kompatibel Node v24 Windows).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_dn_cn_bilingual_v212_3.js
   (Pastikan 3 file test langsung lulus 0 fail).
4. Jalankan: npm test (harus 151 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
