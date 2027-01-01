IIBMS - Perbaikan Tombol Edit & Hilangnya Tombol Restore pada Quotation List Re Open (v2.22.3)
=====================================================================================================
Akar Masalah (sesuai screenshot Quotation List):
- Baris `Re Open` di tabel `Quotation List` masih memunculkan `Restore` (bukan `Delete` disabled)
  karena template baris tabel tidak cocok dengan regex v2.22.2.
- Klik `Edit` pada baris `Re Open` gagal membuka full-screen bila cache `quotMgmtRowsCache` /
  `window.__latestQuotationRecords` belum terisi atau terbentur handler lain.

Perbaikan v2.22.3 (`scripts/apply_rollback_reopen_edit_restore_fix_v222_3.js`):
1. Sinkronisasi otomatis baris `Re Open` di `#quotationTable` via `MutationObserver`:
   mengganti tombol `Restore` yang tidak semestinya menjadi `Delete` dalam kondisi `disabled`
   dengan tooltip `"Re Open quotations cannot be deleted. Complete re-closing instead."`.
2. Handler `Edit` di fase capture tetap aktif untuk record `Re Open`, mengambil record dari cache
   atau fallback API `/master/quotation-records?limit=100`, lalu membuka
   `openReOpenQuotationFullScreen(rec)`.
3. Menjalankan `node --check frontend/js/app.js` dan memverifikasi unit test.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_rollback_reopen_edit_restore_fix_v222_3.js
3. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
