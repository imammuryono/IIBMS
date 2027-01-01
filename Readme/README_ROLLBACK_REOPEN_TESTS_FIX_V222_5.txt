IIBMS - Perbaikan 3 Unit Test Re Open pasca-v2.22.4 (v2.22.5 -> 175 pass, 0 fail)
======================================================================================
Akar Masalah:
- 3 file unit test lama (`rollback_reopen_fullscreen_v222_2.test.js`,
  `rollback_reopen_fullscreen_v222_3.test.js`, `rollback_reopen_fullscreen_v222_4.test.js`)
  memeriksa penanda/string dari versi sebelumnya yang sudah digantikan oleh patch v2.22.4.

Perbaikan v2.22.5:
- Menyelaraskan ketiga file unit test tersebut agar memverifikasi perilaku aktual v2.22.4
  (termasuk tooltip `"Re Open quotations cannot be deleted. Complete re-closing instead."`,
  `applyReOpenRowActions`, dan `openReOpenLikeNotClosed`).
- Memastikan patch v2.22.4 ada di `frontend/js/app.js` dan menjalankan `node --check`.
- Tidak mengubah fitur, skema database, maupun modul lain yang sudah berjalan.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan `npm run migrate` (atau `npm migrate` sesuai skrip di package.json`),
   lalu jalankan `npm test`, lalu jalankan `npm run dev`.
4. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
