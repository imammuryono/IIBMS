IIBMS - Monthly Report & YTD Preservation (CRLF-Safe Fix) v1.92
================================================================
Perbaikan pada v1.92:
- Memperbaiki skrip patcher (scripts/apply_monthly_report_v192.js) agar kompatibel penuh
  dengan format baris Windows (CRLF) maupun Unix (LF) dan langsung memverifikasi hasil
  perubahan pada frontend/js/app.js.
- Mempertahankan 100% tampilan Report -> Year To date Production (report_ytd_production)
  serta seluruh fitur lain yang sudah berjalan.
- Khusus Report -> Monthly Production (report_production):
  1. Judul "Production & Portfolio Summary Report" -> "Monthly Report".
  2. Tanpa pembanding tahun lalu & tanpa % kenaikan/penurunan.
  3. Tabel "Closed Policy Portfolio" -> "Monthly Closed Policy" dengan kolom INSURED rapi.
  4. Paging dibatasi 10 nomor per halaman.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. WAJIB jalankan: node scripts/apply_monthly_report_v192.js
   (Pastikan muncul pesan: SUCCESS: Updated renderReportProduction in frontend/js/app.js)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
