IIBMS - Perbaikan Langsung 1 Unit Test Legacy (v2.12.4 -> 151 pass, 0 fail)
===========================================================================
Akar Masalah:
- Pada v2.12.3, perbaikan `print-page-frame` pada frontend/js/app.js sudah BERHASIL
  dan seluruh test v1.76 & v2.12 (3/3) sudah LULUS.
- Satu-satunya kegagalan tersisa berasal dari regex penggantian di v2.12.3 yang
  terlalu panjang sehingga menggabungkan test pertama dan test kedua pada
  `tests/unit/invoice_insured_qq_lob_v167.test.js`.

Perbaikan v2.12.4:
- Menyediakan file `tests/unit/invoice_insured_qq_lob_v167.test.js` yang bersih dan
  utuh (2 test terpisah) langsung di dalam ZIP, tanpa perlu menjalankan skrip patch lagi.
- Tidak mengubah frontend/js/app.js, backend, database, maupun fitur lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Ekstrak file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka terminal VS Code di C:\PROJECTS\IIBMS dan langsung jalankan:
   npm test
   (Hasil akhir: 151 pass, 0 fail).
3. Jalankan: npm run dev, lalu hard refresh browser (Ctrl + Shift + R atau Ctrl + F5).
