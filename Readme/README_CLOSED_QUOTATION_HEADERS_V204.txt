IIBMS - Penyesuaian Header Tabel Transactions — Closed Quotation (v2.04)
========================================================================
Perubahan pada frontend/js/app.js (khusus renderTxnClosedQuotationView):
1. Header tabel "Transactions — Closed Quotation" (#closedQuotationTable) diubah menjadi
   9 kolom persis sesuai permintaan:
   Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status | Actions
2. Kolom "Quotation Late" dihapus dari #closedQuotationTable dan colspan baris kosong
   disesuaikan menjadi 9.
3. Fitur klik Reg No (Form History), tombol History / Quotation Slip / Placing Slip,
   serta paging 10 baris tetap dipertahankan penuh.
4. Unit test diselaraskan (txn_table_headers_v203.test.js, closed_quotation_v184.test.js,
   dan test baru closed_quotation_headers_v204.test.js) agar npm test tetap 0 fail.
5. Seluruh tabel dan modul lain tidak diubah.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang sedang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_closed_quotation_headers_v204.js
   (Pastikan muncul pesan: SUCCESS: Updated #closedQuotationTable to 9 columns in frontend/js/app.js for v2.04)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
