IIBMS - Perbaikan Tombol Edit Full-Screen pada Register Re Open (v2.22.6)
================================================================================
Perubahan v2.22.6:
1. Menghapus blok konflik v2.22.4 dan memasang `initReOpenQuotationListV2226` di `frontend/js/app.js`.
2. Klik tombol Edit pada baris `Re Open` di `#quotationTable` langsung memuat record
   (dengan fallback ambil data dari API bila cache kosong), mengarah ke `txn-registration-quotation`
   full-screen, membuka field `disabled` & `readonly`, dan menjaga tombol `Delete` tetap disabled
   dengan tooltip `"Re Open quotations cannot be deleted. Complete re-closing instead."`.
3. Menjalankan `node --check frontend/js/app.js` dan memperbarui unit test terkait.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_rollback_reopen_edit_fix_v222_6.js
3. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
