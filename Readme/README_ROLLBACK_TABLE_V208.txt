IIBMS - Penyempurnaan Tabel Transactions — Rollback Closed Quotations (v2.08)
=============================================================================
Perubahan khusus pada menu Transactions -> Rollback (renderTxnRollbackView di frontend/js/app.js):
1. Menghapus tulisan "Closed Quotations Eligible for Rollback" pada kartu tabel.
2. Menyelaraskan header #rollbackQuotationTable menjadi 12 kolom persis:
   No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Reason | Actions
   - Kolom Client menampilkan nama client murni (tanpa duplikasi QQ Name).
   - Kolom Reason menyediakan input alasan rollback langsung di baris (dengan fallback validasi saat klik Rollback).
3. Menambahkan tool Search (#rollbackSearchInput) dan 4 Filter:
   - Year (#rollbackYearFilter)
   - Marketing (#rollbackMarketingFilter)
   - Agent (#rollbackAgentFilter)
   - Type (#rollbackTypeFilter: All Types / New Business / Renewal)
4. Menambahkan paginasi 10 data per halaman (#rollbackQuotationPagination) dengan penomoran kontinu.
5. Mempertahankan penuh fungsi klik Reg No (Read-Only Form History), proses Rollback API (Re Open + DN/CN ROLLED_BACK + audit_logs),
   tabel Transaction Audit & Reversal Log di bawahnya, serta seluruh menu dan modul lainnya tanpa perubahan.
6. Menambahkan tests/unit/rollback_table_v208.test.js dan menyelaraskan underwriting_governance_v207.test.js.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_rollback_table_v208.js
   (Pastikan muncul pesan SUCCESS untuk frontend/js/app.js).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
