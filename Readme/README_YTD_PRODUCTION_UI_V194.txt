IIBMS - Report Year To date Production UI Polish v1.94
======================================================
Perubahan pada menu Report -> Year To date Production (report_ytd_production):
1. Header utama berubah dari "Production & Portfolio Summary Report" menjadi "Year To date Production".
2. Judul tabel ringkasan berubah dari "Monthly Closed Policy Production" menjadi "Monthly Closed Policy Production To date" (layout perbandingan 3-kolom YoY tetap utuh).
3. Judul tabel detail berubah dari "Closed Policy Portfolio" menjadi "Monthly Closed Policy".
4. Tampilan tabel "Monthly Closed Policy" dirapikan (lebar minimum proporsional pada kolom Policy No., INSURED, Marketing, tanggal, dan seluruh kolom nominal dengan zebra striping lembut) agar tidak menumpuk, serta paging dibatasi 10 data/nomor per halaman.
5. Menu Report -> Monthly Production (report_production) dan seluruh fitur lain yang sudah berjalan tidak diubah.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_ytd_production_ui_v194.js
   (Pastikan muncul pesan: SUCCESS: Updated renderReportProduction in frontend/js/app.js for v1.94)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
