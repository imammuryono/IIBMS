IIBMS - Perbaikan Edit Full-Screen Re Open & Disabled Delete (v2.22.11)
==========================================================================
Perubahan v2.22.11:
1. Memastikan `isClosedQuotationLocked(rec)` mengembalikan `false` untuk `Re Open`
   meskipun `closing_status` masih `'Closed'`.
2. Memastikan `loadQuotationRecordIntoForm` melewati lock read-only untuk `Re Open`
   sehingga klik Edit membuka form full-screen editable seperti `Not Closed`.
3. Mempertahankan tombol Delete disabled + tooltip pada baris `Re Open` di tabel
   `#quotationTable` dan guard backend `ERR_REOPEN_DELETE_FORBIDDEN`.
4. Menambahkan `tests/unit/rollback_reopen_fullscreen_v222_11.test.js`.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_rollback_reopen_edit_fullscreen_v222_11.js
3. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
