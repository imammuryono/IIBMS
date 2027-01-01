IIBMS - Standardisasi Header 6 Tabel Transaksi Underwriting (v2.03)
====================================================================
Perubahan pada frontend/js/app.js:
1. Menu Transactions -> Queries (Risk Register & Document Inquiry):
   No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
2. Menu Transactions -> Queries (Closed Quotations / Production Records):
   Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
3. Menu Transactions -> Renewal Quotation (Placement Candidates & Renewal Schedule):
   Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
4. Menu Transactions -> Registration Quotation (Quotation List):
   Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
5. Menu Transactions -> Closed Quotation (Transactions — Closed Quotation):
   Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions
6. Menu Transactions -> Deleted Quotation (Transactions — Deleted Quotation):
   Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions

Seluruh fitur lain (form 8-tab, Rate Type Flat/Prorate, SQL INSERT fix, persistensi tab &
anti-stale cache, Slip letterhead & wording, laporan Monthly/YTD/Source Business, Rollback,
Invoice/DN/CN, Master Data, RBAC, serta unit test eksisting) tetap dipertahankan utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang sedang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_txn_table_headers_v203.js
   (Pastikan muncul pesan: SUCCESS: Standardized headers for all 6 Underwriting Transactions tables in frontend/js/app.js for v2.03)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
