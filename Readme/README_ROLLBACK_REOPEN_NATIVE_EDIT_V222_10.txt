IIBMS - Perbaikan Native Edit pada Register Re Open (v2.22.10)
=================================================================
Akar Masalah (terbukti dari sed & tail frontend/js/app.js):
- Handler asli di baris 13541 (`fetchLatestRecordAndLoad(btn.dataset.editQuot, false)`)
  sudah bekerja untuk Not Closed.
- Listener capture-phase di blok v2.22.8 memanggil `ev.stopImmediatePropagation()` dan
  membelokkan klik Edit ke `openReOpenFullScreenDirect`, membuat Edit pada Re Open macet.

Perbaikan v2.22.10:
- Menghapus override capture-phase `click` pada blok v2.22.8 sehingga `Re Open` kembali
  menggunakan alur `fetchLatestRecordAndLoad` yang sama persis dengan `Not Closed`.
- Mempertahankan tombol Delete disabled dengan tooltip dan guard backend `ERR_REOPEN_DELETE_FORBIDDEN`.
- Menjalankan `node --check frontend/js/app.js` dan menyelaraskan unit test.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_rollback_reopen_native_edit_v222_10.js
3. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
