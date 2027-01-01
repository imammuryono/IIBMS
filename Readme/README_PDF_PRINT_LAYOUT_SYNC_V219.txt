IIBMS - Sinkronisasi Layout Save as PDF (Nitro PDF) agar Identik dengan Tampilan Aplikasi (v2.19)
==================================================================================================
Perubahan pada v2.19 (`scripts/apply_pdf_print_layout_sync_v219.js` -> `frontend/js/app.js`):
1. Ruang Aman Header & Footer pada `@media print`:
   - Menetapkan `padding: 114px 48px 88px 48px !important;` pada `.print-doc-page-sheet`,
     `#printableQuotationSlip`, dan `.dn-cn-print-doc` khusus saat cetak / Save as PDF.
   - Judul `DEBIT NOTE / NOTA DEBET` (serta CN, Quotation Slip, Placing Slip) kini tampil
     persis di bawah garis pemisah header dan blok `To / Kepada` tidak lagi tertimpa logo kiri.
2. Penjajaran Margin Kiri-Kanan & Anti Halaman Kosong:
   - Menyamakan margin kiri-kanan (`48px`) antara `.print-page-header-fixed`, konten dokumen,
     dan `.print-page-footer-fixed` serta mengatur `min-height: auto !important;` agar DN/CN
     1 halaman tidak meluber ke halaman kosong ke-2.
3. Blending Transparan Logo Header & Footer:
   - Menambahkan `mix-blend-mode: multiply;` pada gambar header & footer agar latar kotak
     putih PNG menyatu bersih di atas `letterhead.png`.
4. Menambahkan unit test `tests/unit/pdf_print_layout_sync_v219.test.js` dan menjaga seluruh
   fitur eksisting (v2.12-v2.18, QR anti-pemalsuan, `rp#N` biru 6px di bottom 0, Company Profile,
   Invoice, Queries, Reports, RBAC) tetap utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_pdf_print_layout_sync_v219.js
   (Pastikan muncul pesan SUCCESS dan 6 file test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (target 167 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser, lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   cetak DN/CN -> Save as PDF (Paper: A4, Scale: Default 100%, Margins: None,
   Background graphics: ON), lalu buka di Nitro PDF untuk memastikan tampilan 100% identik.
