IIBMS - Perbaikan Final Sinkronisasi closed_quotation_v184.test.js (v2.03.3)
=============================================================================
Akar Penyebab 1 Error Tersisa (pass 4, fail 1):
- Pada v2.03.2, 4 dari 5 test sudah PASS.
- 1 test tersisa (tests/unit/closed_quotation_v184.test.js baris 59) gagal karena
  pola regex `/header|th/i` terlalu lebar sehingga ikut mencocokkan kata seperti
  "the" / "with" pada assertion baris 59 (bukan assertion header <th>).

Perbaikan v2.03.3:
- Memperketat pola pencocokan menjadi `/<th\b|\bheader\b/i` agar hanya menyentuh
  assertion header tabel yang memang berubah di v2.03 dan membiarkan assertion
  fungsional baris 59 pada closed_quotation_v184.test.js tetap utuh dari backup .bak.v2031.
- Tidak mengubah frontend/js/app.js maupun fitur lain yang sudah berjalan.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/sync_txn_header_tests_v203.js
   (Pastikan kelima file test menunjukkan pass 5, fail 0).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
