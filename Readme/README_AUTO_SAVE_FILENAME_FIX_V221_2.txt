IIBMS - Perbaikan Syntax buildDocumentSaveFilename() pasca-v2.21.1 (v2.21.2 -> 171 pass, 0 fail)
================================================================================================
Akar Masalah (`SyntaxError: Unexpected token '='` pada v2.21.1):
- Pada skrip v2.21.1, fungsi `findFunctionEnd()` mencari kurung kurawal `{` pertama setelah
  `function buildDocumentSaveFilename(prefix, { cob = '', ... } = {}) {`, sehingga justru
  berhenti di kurung tutup parameter destructuring `{ ... }` dan menyisakan potongan
  `= {}) { ... }` di belakang fungsi baru pada `frontend/js/app.js`.

Perbaikan v2.21.2 (`scripts/apply_auto_save_filename_fix_v221_2.js`):
1. Membersihkan dan mengganti seluruh blok dari `function buildDocumentSaveFilename(` hingga
   `function buildAuthorizedSignatureQrHtml(` dengan implementasi bersih v2.21.1 (tanpa `partner_id`
   dan format `QQ <Nama>` rapi).
2. Memverifikasi syntax keseluruhan `frontend/js/app.js` secara otomatis dengan `node --check`
   dan langsung menjalankan seluruh unit test terkait.
3. Tidak mengubah backend, database, maupun fitur lainnya yang sudah berjalan baik.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_auto_save_filename_fix_v221_2.js
   (Pastikan muncul pesan SUCCESS, lolos `node --check`, dan seluruh 7 test terkait lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 171 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   lalu uji simpan Placing Slip & Quotation Slip sebagai PDF.
