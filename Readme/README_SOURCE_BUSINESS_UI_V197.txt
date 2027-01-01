IIBMS - Report Source Business Production Enhancement v1.97
============================================================
Perubahan khusus pada menu Report -> Source Business Production (report_source_business):
1. Pada bagian "Chart of Source of Business":
   - Menambahkan pilihan metrik "Premium" dan "Net Brokerage" (#reportSourceChartMetric).
   - Menampilkan perbandingan Year to Date (N : N-1) beserta persentase (%) pada ringkasan
     atas maupun setiap baris legenda di Marketing Production Chart dan Agent Production Chart.
2. Pada tabel "Monthly Closed Policy Production by Source":
   - Menambahkan filter bulan produksi ("Production Month", #reportSourceMonth) dari All Months
     hingga Jan-Des yang langsung menyaring baris Marketing-Agent dan Grand Total (N : N-1 & %).
   - Saat bulan tertentu dipilih, Chart of Source of Business otomatis menampilkan akumulasi
     YTD Jan s/d bulan terpilih (N : N-1).
3. Seluruh fitur lain (Monthly Report, Year To date Production, Quotation, Closing, DN/CN,
   serta seluruh unit test eksisting) tetap dipertahankan utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_source_business_ui_v197.js
   (Pastikan muncul pesan: SUCCESS: Updated renderReportProduction in frontend/js/app.js for v1.97)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
