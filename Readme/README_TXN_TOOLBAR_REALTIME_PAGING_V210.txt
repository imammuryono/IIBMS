IIBMS - Perbaikan Alignment Toolbar, Real-Time DB Filter Closed Quotation & Paging Deleted Quotation (v2.10)
============================================================================================================
Perubahan khusus pada frontend/js/app.js:
1. Quotation List (#quotationTable):
   - Menempatkan #searchInput di dalam wrapper sejajar (w-full sm:w-80 + ikon cari + tombol clear)
     tepat satu baris dengan 4 filter (Year, Marketing, Agent, Type) seperti tabel Rollback Closed Quotations.
2. Submit Renewal Quotation to Insurer:
   - Menghapus kotak search lama yang sejajar nama tabel; mempertahankan hanya satu search
     (#renewalSubmitSearchInput) yang sejajar dengan 4 filter.
3. Policies & Renewal Schedule (Renewal Schedule):
   - Menghapus kotak search lama yang sejajar nama tabel; mempertahankan hanya satu search
     (#renewalSchedSearchInput) yang sejajar dengan 4 filter.
4. Transactions — Closed Quotation (#closedQuotationTable):
   - Menghubungkan filter tabel bagian atas (Search, Year, Marketing, Agent, Type) secara real-time
     ke database via GET /master/quotation-records?status_filter=CLOSED&... (cache: 'no-store')
     serta menyinkronkan paginasi 10 baris terhadap hasil filter real-time.
   - Panel Dual Pie Chart v2.07 di bawah tabel tetap independen.
5. Transactions — Deleted Quotation (#deletedQuotationTable):
   - Menegakkan dan menyinkronkan paginasi 10 data per halaman (#deletedQuotationPagination,
     Showing X-Y of Z records, Page N of M, Previous / Next) dengan hasil pencarian & 4 filter.
6. Menambahkan unit test tests/unit/txn_toolbar_realtime_paging_v210.test.js.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_txn_toolbar_realtime_paging_v210.js
   (Pastikan muncul pesan SUCCESS untuk frontend/js/app.js).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
