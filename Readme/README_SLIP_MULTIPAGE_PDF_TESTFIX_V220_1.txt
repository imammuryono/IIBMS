IIBMS - Perbaikan Batas Slice Unit Test v2.20 (v2.20.1 -> 169 pass, 0 fail)
===========================================================================
Akar Masalah (11 pass, 1 fail pada v2.20):
- Perubahan v2.20 pada `frontend/js/app.js` sudah BERHASIL 100% diterapkan
  (termasuk pembungkus `<table class="print-page-frame">` dengan `<thead>` & `<tfoot>`
  pada `openHistoricalSlipWindow` dan `openPrintWindowForSlip`).
- 1 kegagalan pada `tests/unit/slip_multipage_pdf_header_v220.test.js` baris 29 terjadi
  karena batas potongan `appJs.slice(liveStart, liveStart + 2600)` terlalu pendek
  (fungsi `openPrintWindowForSlip` setelah v2.20 berukuran ~2.700 karakter sehingga tag
  `<tfoot>` di akhir fungsi ikut terpotong oleh `slice`).

Perbaikan v2.20.1:
- Menyediakan langsung file bersih `tests/unit/slip_multipage_pdf_header_v220.test.js`
  dengan batas potongan `4500` karakter agar mencakup keseluruhan fungsi `openPrintWindowForSlip`
  dan `openHistoricalSlipWindow`.
- Tidak perlu menjalankan skrip `node scripts/...` lagi; cukup ekstrak menimpa ke
  `C:\PROJECTS\IIBMS\` lalu langsung jalankan `npm test`.
- Tidak mengubah `frontend/js/app.js`, backend, database, maupun unit test lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan `npm run migrate` (atau `npm migrate` sesuai skrip di package.json),
   lalu langsung jalankan `npm test` (harus 169 pass, 0 fail), lalu jalankan `npm run dev`.
4. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
