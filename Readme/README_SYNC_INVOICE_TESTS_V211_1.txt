IIBMS - Sinkronisasi 2 Unit Test Legacy Invoice pasca-v2.11 (v2.11.1)
=====================================================================
Akar Penyebab 2 Error pada npm test setelah v2.11 (146 pass, 2 fail):
- Seluruh 146 pengujian (termasuk seluruh test v2.11) sudah LULUS (PASS).
- 2 test lama gagal semata-mata karena:
  1. tests/unit/invoice_dn_cn_search_v170.test.js baris 17:
     Masih mencari nama helper filter DN/CN lama (dan/atau slice panjang fungsi lama),
     padahal di v2.11 fungsi pencarian real-time + paginasi 10 baris DN & CN sudah
     dipusatkan pada setupNoteTablePagination / applyFilterAndPage.
  2. tests/unit/invoice_recorded_policies_v166.test.js baris 17:
     Masih mencari pola if (!policyMap.has(key)) lama, padahal di v2.11 deduplikasi
     berdasarkan nomor polis tetap berjalan rapi melalui policyMap.get(key) || {}
     dan policyMap.set(key, ...).

Perbaikan v2.11.1:
- Menambahkan scripts/sync_invoice_tests_v2111.js untuk menyelaraskan 2 assertion
  tersebut (otomatis membuat cadangan .bak.v2111) dan langsung memverifikasinya.
- Tidak mengubah frontend/js/app.js, backend, skema database, maupun unit test lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/sync_invoice_tests_v2111.js
   (Pastikan muncul pesan SUCCESS dan kedua test langsung menunjukkan pass 2, fail 0).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 148 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
