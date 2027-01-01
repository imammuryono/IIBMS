IIBMS - Penyesuaian Header Tabel Closed Quotations (Production Records) di Queries (v2.05)
==========================================================================================
Perubahan pada frontend/js/app.js (khusus #txnClosedQueryTable di renderTxnQueriesView):
1. Header tabel "Closed Quotations (Production Records)" (#txnClosedQueryTable) pada menu
   Transactions -> Queries diubah menjadi 9 kolom persis sesuai permintaan:
   Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status | Actions
2. Kolom "Quotation Late" dihapus dari #txnClosedQueryTable dan colspan baris kosong serta
   baris pencarian kosong (#txnClosedQueryNoMatchRow) disesuaikan menjadi 9.
3. Fitur klik Reg No (Quotation Registration Form History), tombol Quotation Slip & Placing Slip,
   pencarian real-time (data-search), serta paging 10 baris tetap dipertahankan penuh.
4. Unit test diselaraskan (txn_table_headers_v203.test.js, queries_closed_search_history_v174.test.js,
   dan test baru queries_closed_headers_v205.test.js) agar npm test tetap 0 fail.
5. Seluruh tabel dan modul lain (Risk Register & Document Inquiry, Closed Quotation v2.04,
   Renewal Quotation, Registration Quotation, Deleted Quotation, Slip, Rate Type, Reports,
   Master Data, dan RBAC) tidak diubah.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang sedang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_queries_closed_headers_v205.js
   (Pastikan muncul pesan: SUCCESS: Updated #txnClosedQueryTable to 9 columns in frontend/js/app.js for v2.05)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
