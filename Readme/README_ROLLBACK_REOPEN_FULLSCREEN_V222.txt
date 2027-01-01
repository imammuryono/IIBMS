IIBMS - Mode Edit Full Screen Register Re Open & Blokir Delete Ketat (v2.22)
===================================================================================
Perubahan pada v2.22:
1. Backend (`backend/modules/underwriting/quotation_slip.service.js`):
   - Menambahkan guard ketat pada `softDeleteQuotationRecord()` agar register dengan
     `status === 'Re Open'` ditolak dengan `ERR_REOPEN_DELETE_FORBIDDEN` (HTTP 422).
2. Frontend (`frontend/js/app.js`):
   - Menambahkan helper `isReOpenQuotationStatus()`, `setQuotationFormReadOnlyMode()`,
     dan `syncReOpenDeleteGuardUi()`.
   - Register berstatus `Re Open` (hasil rollback) terbuka penuh (full screen) dan dapat
     diedit seluruh tab/field sebagaimana quotation baru (tidak terkunci read-only).
   - Tombol Delete di baris tabel maupun `#btnDeleteQuotationAction` diblokir untuk status `Re Open`.
3. Unit Test (`tests/unit/rollback_reopen_fullscreen_v222.test.js`):
   - Memverifikasi guard backend maupun UI/fullscreen edit untuk `Re Open`.
4. Mempertahankan seluruh fitur yang sudah berjalan baik (v2.21.2 auto filename, v2.20.1
   multi-page PDF header/footer spacer table, v2.19.2 PDF sync, v2.18.1 hidden Sec. Code,
   v2.16 QR signature & rp#N biru 6px, Company Profile, Invoice, Queries, Reports, RBAC).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_rollback_reopen_fullscreen_v222.js
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
