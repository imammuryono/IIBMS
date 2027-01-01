IIBMS - Perbaikan 1 Unit Test Sisa Re Open (v2.22.9 -> 178 pass, 0 fail)
==========================================================================
Akar Masalah:
- `frontend/js/app.js` sudah lolos `node --check` dan memuat `initReOpenQuotationListV2228` (baris 16203).
- 177 dari 178 test sudah lulus; satu-satunya kegagalan ada pada
  `tests/unit/rollback_reopen_fullscreen_v222_3.test.js` yang masih memeriksa marker lama
  `initReOpenQuotationListV2224`.

Perbaikan v2.22.9:
- Menyelaraskan `tests/unit/rollback_reopen_fullscreen_v222_3.test.js` agar memverifikasi
  marker aktif `initReOpenQuotationListV2228`, `applyReOpenRowActions`, `openReOpenFullScreenDirect`,
  dan tooltip `Delete` disabled.
- Tidak mengubah `frontend/js/app.js`, backend, database, maupun fitur lain yang sudah berjalan.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan `npm run migrate` (atau `npm migrate` sesuai skrip di package.json),
   lalu jalankan `npm test`, lalu jalankan `npm run dev`.
4. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
