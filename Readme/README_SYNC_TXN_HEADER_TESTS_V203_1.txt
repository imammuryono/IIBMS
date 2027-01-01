IIBMS - Sinkronisasi 5 Unit Test Legacy terhadap Header Standar v2.03 (v2.03.1)
===============================================================================
Akar Penyebab 5 Error pada npm test setelah v2.03:
- Seluruh 5 test baru v2.03 (txn_table_headers_v203.test.js) dan 120 test lainnya
  sudah LULUS (PASS).
- 5 test lama gagal semata-mata karena masih mengecek header kolom lama ("No." pada
  tabel 2, 4, 5, 6 dan "Ageing" pada tabel 3) yang memang sengaja diganti oleh
  standardisasi header v2.03:
  1. tests/unit/closed_quotation_v184.test.js
  2. tests/unit/deleted_quotation_table.test.js
  3. tests/unit/queries_closed_search_history_v174.test.js
  4. tests/unit/quotation_list_pagination.test.js
  5. tests/unit/renewal_schedule_v183.test.js

Perbaikan v2.03.1:
- Menambahkan scripts/sync_txn_header_tests_v203.js yang menyelaraskan assertion
  header lama pada ke-5 file test tersebut agar sesuai dengan standar v2.03
  (membuat cadangan .bak.v2031 otomatis) tanpa mengubah tampilan UI v2.03 maupun
  assertion fungsional (paging 10 baris, search, restore, filter closed, sorting).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/sync_txn_header_tests_v203.js
   (Skrip otomatis menyelaraskan 5 file test dan langsung memverifikasinya).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
