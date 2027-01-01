IIBMS - Standardisasi Filter (Year, Marketing, Agent, Type), Paging 10 Baris & Pembersihan Audit Table Rollback (v2.09)
=======================================================================================================================
Perubahan pada v2.09:
1. Transactions -> Rollback:
   - Menghapus tampilan tabel "Transaction Audit & Reversal Log" di bawah tabel Rollback
     (pencatatan audit_logs di backend tetap berjalan normal).
2. Transactions -> Queries -> Risk Register & Document Inquiry:
   - Menambahkan 4 filter (Year, Marketing, Agent, Type: New Business / Renewal) sejajar
     dengan filter Status eksisting dalam tata letak toolbar seragam.
3. Transactions -> Queries -> Closed Quotations (Production Records):
   - Menambahkan 4 filter (Year, Marketing, Agent, Type) dalam tata letak toolbar seragam.
4. Transactions -> Registration Quotation -> Quotation List:
   - Menambahkan 4 filter (Year, Marketing, Agent, Type) + paginasi ketat 10 data per halaman
     (mendukung filter server-side di backend quotation_slip.service.js).
5. Transactions -> Renewal Quotation -> Submit Renewal Quotation to Insurer:
   - Menambahkan search + 4 filter (Year, Marketing, Agent, Type) + paginasi 10 data per halaman.
6. Transactions -> Renewal Quotation -> Policies & Renewal Schedule:
   - Menambahkan search + 4 filter (Year, Marketing, Agent, Type) + paginasi 10 data per halaman.
7. Transactions -> Closed Quotation:
   - Menambahkan search + 4 filter (Year, Marketing, Agent, Type) + paginasi 10 data per halaman
     (independen dari filter Dual Pie Chart v2.07 di bawah tabel).
8. Transactions -> Deleted Quotation:
   - Menambahkan search + 4 filter (Year, Marketing, Agent, Type) + paginasi 10 data per halaman.
9. Tata letak toolbar Search & Filter seluruh tabel diseragamkan mengikuti gaya profesional
   tabel Transactions — Rollback Closed Quotations (v2.08).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_txn_uniform_filters_v209.js
   (Pastikan muncul pesan SUCCESS untuk quotation_slip.service.js dan frontend/js/app.js).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
