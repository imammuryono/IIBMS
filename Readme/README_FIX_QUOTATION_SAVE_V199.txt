IIBMS - Fix Save Quotation ER_WRONG_VALUE_COUNT_ON_ROW (v1.99)
===============================================================
Akar Penyebab Error:
- Error MySQL [ER_WRONG_VALUE_COUNT_ON_ROW] terjadi saat jumlah kolom pada perintah
  INSERT INTO quotation_records (...) tidak sama dengan jumlah placeholder (?) / nilai
  di dalam VALUES (...) pada backend/modules/underwriting/quotation_slip.service.js.
  (Bukan berasal dari perubahan frontend Rate Type v1.98).

Perbaikan v1.99:
- Menambahkan scripts/fix_quotation_insert_v199.js yang memindai seluruh perintah
  INSERT INTO di backend/, otomatis menyelaraskan jumlah placeholder VALUES (...)
  agar persis sama dengan jumlah kolom dan parameter array (dengan menjaga posisi
  literal seperti version_no=1, is_active=1), serta membuat backup .bak.v199.
- Menambahkan unit test tests/unit/quotation_insert_sql_v199.test.js untuk mencegah
  error ER_WRONG_VALUE_COUNT_ON_ROW terulang kembali.
- Tidak mengubah fitur Rate Type v1.98 maupun fitur lain yang sudah berjalan baik.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/fix_quotation_insert_v199.js
   (Jika muncul pesan SUCCESS, lanjutkan ke langkah 4; jika muncul MISMATCH MANUAL REVIEW,
    tempelkan output terminalnya di chat untuk perbaikan presisi).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   lalu coba klik Save Quotation kembali.
