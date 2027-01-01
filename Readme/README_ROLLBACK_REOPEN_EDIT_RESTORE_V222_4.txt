IIBMS - Perbaikan Edit Full-Screen & Disabled Delete pada Quotation List Re Open (v2.22.4)
================================================================================================
Perubahan v2.22.4:
1. Menghapus listener capture v2.22.3 yang berpotensi memblokir klik Edit pada baris Re Open.
2. Mengarahkan klik Edit pada baris Re Open ke `openReOpenLikeNotClosed()` agar terbuka
   full-screen editable seperti Not Closed (dengan fallback fetch API bila cache kosong).
3. Mengganti tombol Restore yang muncul pada baris Re Open menjadi Delete dalam kondisi
   disabled dengan tooltip: "Re Open quotations cannot be deleted. Complete re-closing instead."
4. Menjaga guard backend `ERR_REOPEN_DELETE_FORBIDDEN` serta seluruh fitur lain tetap utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses dengan Ctrl + C, ekstrak ZIP ini, lalu salin isi IIBMS/ menimpa C:\PROJECTS\IIBMS\.
2. Buka terminal (Ctrl + ~), jalankan: node scripts/apply_rollback_reopen_edit_restore_v222_4.js
3. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
4. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
