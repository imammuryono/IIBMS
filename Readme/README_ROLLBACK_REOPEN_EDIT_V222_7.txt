IIBMS - Perbaikan Tombol Edit Full-Screen pada Register Re Open (v2.22.7)
================================================================================
Perubahan v2.22.7:
1. Menghapus blok konflik v2.22.3 / v2.22.4 / v2.22.6 dan memasang `initReOpenQuotationListV2227`
   di `frontend/js/app.js`.
2. Klik tombol Edit pada baris `Re Open` di `#quotationTable` langsung menjalankan
   `openReOpenFullScreenDirect()` (menutup modal read-only bila terbuka, menavigasi ke
   `txn-registration-quotation`, memuat data ke form, membuka field `disabled` & `readonly`,
   serta melakukan hydration API fallback bila cache belum lengkap).
3. Menjaga tombol `Delete` tetap disabled dengan tooltip
   `"Re Open quotations cannot be deleted. Complete re-closing instead."`.
4. Menyelaraskan unit test `rollback_reopen_fullscreen_v222_4.test.js`,
   `rollback_reopen_fullscreen_v222_6.test.js`, dan `rollback_reopen_fullscreen_v222_7.test.js`
   agar seluruh `npm test` lulus tanpa gagal.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_rollback_reopen_edit_v222_7.js
3. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
