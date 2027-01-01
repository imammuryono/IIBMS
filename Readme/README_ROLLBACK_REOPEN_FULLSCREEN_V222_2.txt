IIBMS - Rollback Re Open Full-Screen Edit & Disabled Delete with Tooltip (v2.22.2)
========================================================================================
Perubahan v2.22.2:
1. Tombol Edit pada record `Re Open` diarahkan ke `openReOpenQuotationFullScreen(rec)`
   (mode full-screen editable seperti Not Closed, bukan modal read-only).
2. Tombol Delete tetap ditampilkan dalam kondisi disabled dengan tooltip:
   "Re Open quotations cannot be deleted. Complete re-closing instead."
3. Guard backend `ERR_REOPEN_DELETE_FORBIDDEN` pada `softDeleteQuotationRecord()` tetap aktif.
4. Tidak mengubah modul/fitur lain yang sudah berjalan baik.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_rollback_reopen_fullscreen_v222_2.js
3. Jalankan: npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
