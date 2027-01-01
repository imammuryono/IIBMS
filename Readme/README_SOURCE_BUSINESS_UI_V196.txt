IIBMS - Report Source Business Production UI v1.96
===================================================
Perubahan khusus pada menu Report -> Source Business Production (report_source_business):
1. Header utama berubah dari "Production & Portfolio Summary Report" menjadi
   "Production Summary by Source Business".
2. Judul tabel ringkasan berubah dari "Monthly Closed Policy Production" menjadi
   "Monthly Closed Policy Production by Source".
3. Kolom pertama berubah dari "Month" menjadi "Marketing" diikuti kolom "Agent",
   sehingga urutan kolom menjadi: Marketing | Agent | Premium | Brokerage | Discount |
   PPh 2% | PPN 2.2% | Agent Commission | Net Brokerage — tetap mempertahankan
   perbandingan tahun berjalan vs tahun lalu (N : N-1) dan persentase (%) perubahan.
4. Bagian bawah yang semula "Closed Policy Portfolio" berubah menjadi
   "Chart of Source of Business" yang menampilkan Pie Chart produksi Marketing dan
   Pie Chart produksi Agent lengkap dengan legenda persentase, jumlah polis, dan nominal premi.
5. Menu Report -> Monthly Production (report_production), Report -> Year To date Production
   (report_ytd_production), serta seluruh fitur dan unit test eksisting tetap utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_source_business_ui_v196.js
   (Pastikan muncul pesan: SUCCESS: Updated renderReportProduction in frontend/js/app.js for v1.96)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
