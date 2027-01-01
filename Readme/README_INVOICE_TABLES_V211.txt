IIBMS - Penataan Tabel Debit Notes, Credit Notes & Recorded Official Policies (v2.11)
=====================================================================================
Perubahan khusus pada menu Transactions -> Invoice (renderTxnInvoiceView di frontend/js/app.js):
1. Debit Notes (Client Premium Billing) (#invoiceDebitNotesTable):
   - Header 8 kolom persis: No. | DN No. | Policy No. | Client | QQ Name | Total Due | Status | Action
   - Layout kartu penuh bertumpuk vertikal (tidak menumpuk antar kolom) + paginasi 10 data per halaman.
2. Credit Notes (Insurer Brokerage Billing) (#invoiceCreditNotesTable):
   - Header 9 kolom persis: No. | CN No. | Policy No. | Client | QQ Name | Insurer | Brokerage | Status | Action
   - Layout kartu penuh bertumpuk vertikal (tidak menumpuk antar kolom) + paginasi 10 data per halaman.
3. Recorded Official Policies (#invoiceRecordedPoliciesTable):
   - Header 9 kolom persis: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Status
   - Dilengkapi toolbar Search + 4 Filter seragam (Year, Marketing, Agent, Type: New Business / Renewal)
     mengikuti gaya tabel Transactions — Rollback Closed Quotations + paginasi 10 data per halaman.
4. Seluruh fitur eksisting (print/reprint DN & CN, remark REPRINT 8px, letterhead, resolveLobName,
   serta seluruh menu & unit test eksisting) tetap dipertahankan utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_invoice_tables_v211.js
   (Pastikan muncul pesan SUCCESS untuk frontend/js/app.js).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
