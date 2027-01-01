IIBMS - Perbaikan Modal Read-Only pada Register Re Open (v2.22.1)
==================================================================
Akar Masalah (sesuai screenshot):
- Saat register berstatus `Re Open` diklik / dibuka, alur masih memanggil
  `openQuotationReadOnlyModal(rec)` yang menampilkan modal
  `QUOTATION REGISTRATION FORM HISTORY — READ-ONLY` (tidak full screen & terkunci).

Perbaikan v2.22.1 (`scripts/apply_rollback_reopen_fullscreen_fix_v222_1.js`):
1. Menambahkan intercept di awal `openQuotationReadOnlyModal(rec)` agar status `Re Open`
   langsung dialihkan ke `openReOpenQuotationFullScreen(rec)` (bukan modal read-only).
2. Memuat data ke halaman `Registration Quotation` full-screen, membuka `disabled` &
   `readonly` pada field yang dapat diedit, serta mempertahankan blokir `Delete`.
3. Menjalankan `node --check frontend/js/app.js` dan memverifikasi unit test.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_rollback_reopen_fullscreen_fix_v222_1.js
4. Jalankan: npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
