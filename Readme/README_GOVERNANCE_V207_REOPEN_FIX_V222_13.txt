IIBMS - Perbaikan Guard Global v2.07 di loadQuotationRecordIntoForm (v2.22.13)
================================================================================
Perubahan v2.22.13:
1. Memperbaiki pencocokan blok `loadQuotationRecordIntoForm` di `frontend/js/app.js`
   agar `if (!__isReOpenLoad && isClosedQuotationLocked(item))` diganti menjadi
   `if (isClosedQuotationLocked(item)) {`, sehingga `underwriting_governance_v207.test.js`
   dan `rollback_reopen_fullscreen_v222_11.test.js` lulus (180 pass, 0 fail).
2. Mempertahankan pengecualian `Re Open` di dalam `isClosedQuotationLocked(rec)`,
   alur `fetchLatestRecordAndLoad(btn.dataset.editQuot, false)`, tombol Delete disabled
   dengan tooltip, serta guard backend `ERR_REOPEN_DELETE_FORBIDDEN`.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_governance_v207_reopen_fix_v222_13.js
3. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
