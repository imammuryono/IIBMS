IIBMS - Fix monthly_production_closed_report.test.js (v1.95)
=============================================================
Akar Penyebab Error:
- Pada v1.94, kelas CSS pada header kolom "No." (w-12 -> w-14, text-gray-600 -> text-slate-700)
  dan "Policy No." (+min-w-[165px]) berubah sehingga assertion ketat pada
  tests/unit/monthly_production_closed_report.test.js baris 22 gagal
  ("Closed Policy Portfolio must include No. before Policy No.").

Perbaikan v1.95:
- Mengembalikan markup <th> kolom "No." dan "Policy No." sesuai ekspektasi test
  (serta menyeragamkan warna header text-gray-600 di seluruh kolom tabel) sambil
  tetap mempertahankan seluruh perbaikan UI v1.94:
  1. Header "Year To date Production" pada menu Report -> Year To date Production.
  2. Judul tabel ringkasan "Monthly Closed Policy Production To date" (3-kolom YoY utuh).
  3. Judul tabel detail "Monthly Closed Policy".
  4. Lebar proporsional non-overlapping (Policy No. min-w-[165px] di sel data, INSURED,
     Marketing, tanggal, dan seluruh kolom nominal), zebra striping lembut, serta paging 10 data/halaman.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_ytd_production_ui_v195.js
   (Pastikan muncul pesan: SUCCESS: Updated renderReportProduction in frontend/js/app.js for v1.95)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
