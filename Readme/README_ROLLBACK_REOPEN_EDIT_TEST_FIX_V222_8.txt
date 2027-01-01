IIBMS - Perbaikan Edit Full-Screen Re Open & Sinkronisasi Unit Test (v2.22.8)
================================================================================
Perubahan v2.22.8:
1. Memperbaiki listener klik Edit pada baris Re Open di `frontend/js/app.js` agar memakai
   `{ capture: true }` + `ev.stopImmediatePropagation()`, membuka form full-screen langsung
   tanpa menjeda klik dengan `await`, serta melakukan hydration latar belakang bila cache kosong.
2. Mempertahankan tombol Delete disabled dengan tooltip dan guard backend `ERR_REOPEN_DELETE_FORBIDDEN`.
3. Menyelaraskan unit test `rollback_reopen_fullscreen_v222_4.test.js`,
   `rollback_reopen_fullscreen_v222_6.test.js`, `rollback_reopen_fullscreen_v222_7.test.js`,
   dan menambah `rollback_reopen_fullscreen_v222_8.test.js` agar `npm test` lulus 0 fail.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_rollback_reopen_edit_test_fix_v222_8.js
3. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
