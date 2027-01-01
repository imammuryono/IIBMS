IIBMS - Slip Address Below Insured Name, Remove Pool Location & Conditional Exclude Perils (v2.02)
===================================================================================================
Perubahan pada tampilan Quotation Slip & Placing Slip (baik live form maupun data tersimpan):
1. Menambahkan baris "Address" tepat di bawah baris "Insured Name" (sebelum "Period of Insurance")
   dan menghapus baris "Pool Location" sepenuhnya.
2. Menyembunyikan seluruh baris "Exclude Perils" (termasuk judul/label "Exclude Perils")
   apabila Exclude Perils pada Tab 4 (Word Quot.) kosong, dan tetap menampilkannya secara
   normal apabila terisi.
3. Mempertahankan seluruh fitur yang sudah berjalan baik (transparansi letterhead v2.01,
   aturan Tab Word / Default Quotation v2.01, persistensi multi-tab & anti-stale cache v2.00,
   perbaikan SQL INSERT v1.99, Rate Type Flat/Prorate v1.98, laporan Monthly/YTD/Source Business,
   Closing/Rollback/DN-CN, Master Data, RBAC, serta seluruh unit test eksisting).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_slip_address_exclude_perils_v202.js
   (Pastikan muncul pesan: SUCCESS: Applied Slip Address Row, Pool Location Removal & Conditional Exclude Perils (v2.02))
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
