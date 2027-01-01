IIBMS - Perbaikan Sinkronisasi 5 Unit Test Legacy v2.03 (v2.03.2)
==================================================================
Perbaikan pada v2.03.2:
1. Otomatis memulihkan ke-5 file test dari backup .bak.v2031 terlebih dahulu agar
   bersih dari perubahan v2.03.1 sebelumnya.
2. Mengekstrak nama variabel yang benar-benar ada di scope masing-masing file test
   (menghilangkan ReferenceError: app is not defined).
3. Menyelaraskan assertion header "Inception Date" -> "Inception date", "Reg No." -> "Reg No",
   "No." -> "Reg No & QQ Name", dan "Ageing" -> "Quotation Late & Actions" sesuai
   standardisasi 10 kolom v2.03.
4. Tidak mengubah frontend/js/app.js maupun fitur lain yang sudah berjalan.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/sync_txn_header_tests_v203.js
   (Pastikan kelima file test langsung menunjukkan pass 5, fail 0).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
