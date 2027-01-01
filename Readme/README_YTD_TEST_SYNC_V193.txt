IIBMS - YTD Production Unit Test Sync v1.93
============================================
Tujuan:
- Menyelaraskan 2 baris assertion pada tests/unit/acquisition_cost_v189.test.js
  (baris 134-135) agar menerima layout 3-kolom perbandingan tahun berjalan vs
  tahun lalu (formatComparisonCells) yang aktif pada Report -> Year To date Production
  tanpa mengubah tampilan UI maupun test lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C,
   ekstrak file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_ytd_test_sync_v193.js
   (Pastikan muncul pesan: SUCCESS: Aligned YTD assertions in tests/unit/acquisition_cost_v189.test.js)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
