IIBMS - Perbaikan Langsung 2 File Unit Test Legacy Slip v2.01 & v2.02 (v2.17.2 -> 164 pass, 0 fail)
====================================================================================================
Akar Masalah:
- Kedua file test lama (`tests/unit/slip_letterhead_wording_v201.test.js` dan
  `tests/unit/slip_address_exclude_perils_v202.test.js`) menggunakan string pencarian
  `"function buildFullSlipDocumentHtml(rec, stageMode = 'CLIENT_QUOTATION') {"` (memuat
  tanda kutip tunggal di dalam parameter) serta `'const buildQuotationSlipHtml = (overrideStage = null) => {'`,
  sehingga regex pada v2.17.1 tidak cocok dan melewati kedua file tersebut.

Perbaikan v2.17.2:
- Menyediakan langsung versi bersih & selaras untuk kedua file test tersebut di dalam ZIP:
  1. `tests/unit/slip_letterhead_wording_v201.test.js`
  2. `tests/unit/slip_address_exclude_perils_v202.test.js`
- Tidak perlu menjalankan skrip patch `node scripts/...` lagi; cukup ekstrak menimpa ke
  `C:\PROJECTS\IIBMS\` lalu jalankan `npm test`.
- Tidak mengubah `frontend/js/app.js`, backend, database, maupun unit test lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Langsung jalankan `npm run migrate` (atau `npm migrate` sesuai skrip di package.json),
   lalu jalankan `npm test` (harus 164 pass, 0 fail), lalu jalankan `npm run dev`.
4. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
