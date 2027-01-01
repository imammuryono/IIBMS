IIBMS - Sinkronisasi Guard v2.07 & Re Open Edit (v2.22.12)
============================================================
Perubahan v2.22.12:
1. Mengembalikan guard global `if (isClosedQuotationLocked(item)) {` di awal
   `loadQuotationRecordIntoForm` agar kontrak `tests/unit/underwriting_governance_v207.test.js`
   terpenuhi (180 pass, 0 fail).
2. Mempertahankan pengecualian `Re Open` di dalam `isClosedQuotationLocked(rec)`
   sehingga status `Re Open` tetap mengembalikan `false` walaupun `closing_status`
   masih `'Closed'`.
3. Mempertahankan alur asli `fetchLatestRecordAndLoad(btn.dataset.editQuot, false)`,
   tombol Delete disabled + tooltip, serta guard backend `ERR_REOPEN_DELETE_FORBIDDEN`.
4. Menyelaraskan `tests/unit/rollback_reopen_fullscreen_v222_11.test.js`.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_governance_v207_reopen_fix_v222_12.js
3. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
