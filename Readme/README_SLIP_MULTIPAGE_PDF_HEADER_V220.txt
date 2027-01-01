IIBMS - Perbaikan Margin Atas Multi-Halaman PDF Quotation Slip & Placing Slip (v2.20)
=====================================================================================
Perubahan pada v2.20 (`scripts/apply_slip_multipage_pdf_header_v220.js` -> `frontend/js/app.js`):
1. Pembungkus Tabel Berulang (`<table class="print-page-frame">`) pada Quotation Slip & Placing Slip:
   - Memperbarui `openPrintWindowForSlip()` (live Quotation/Placing Slip) dan
     `openHistoricalSlipWindow()` (historical Quotation/Placing Slip) agar membungkus isi
     slip dengan `<table class="print-page-frame">` yang memiliki:
     * `<thead class="print-page-header-spacer-group">` (`118px`, `display: table-header-group !important`)
       sehingga paragraf pertama pada halaman 2, 3, dan seterusnya di PDF (Nitro PDF / printer)
       otomatis selalu dimulai rapi di bawah garis header.
     * `<tfoot class="print-page-footer-spacer-group">` (`88px`, `display: table-footer-group !important`)
       sehingga baris paling bawah pada setiap halaman tidak bertabrakan dengan `footer_kanan.png`.
2. Penyelarasan CSS `@media print` di `buildPrintLetterheadPageCss()`:
   - Menghilangkan padding atas-bawah ganda pada `table.print-page-frame .print-doc-page-sheet`
     dan `table.print-page-frame #printableQuotationSlip` (`padding: 0 48px 0 48px !important;`)
     sehingga halaman 1 dan halaman 2+ sama-sama memiliki jarak atas tepat `118px`.
   - Tidak menyentuh cetakan Debit Note (DN) & Credit Note (CN) (`printBillingNoteDocument`).
3. Menambahkan unit test `tests/unit/slip_multipage_pdf_header_v220.test.js` dan menjaga seluruh
   167 unit test eksisting tetap lulus (target: 169 pass, 0 fail).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_slip_multipage_pdf_header_v220.js
   (Pastikan muncul pesan SUCCESS dan seluruh 12 test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 169 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser, lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   simpan Quotation Slip / Placing Slip sebagai PDF (Paper: A4, Scale: Default 100%,
   Margins: None, Background graphics: ON), lalu buka di Nitro PDF untuk memverifikasi
   bahwa halaman 2, 3, dan seterusnya dimulai tepat di bawah garis header.
