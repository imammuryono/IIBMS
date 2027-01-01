IIBMS - Report Monthly Production Revision v1.90
================================================
Perubahan:
1. Mengubah judul "Production & Portfolio Summary Report" menjadi "Monthly Report".
2. Menghilangkan pembanding tahun lalu (YoY) dan % kenaikan/penurunan pada tabel Monthly Report
   tanpa menyentuh kolom PPH 2%, PPN 2.2%, maupun rumus perhitungan eksisting.
3. Mengubah judul tabel "Closed Policy Portfolio" menjadi "Monthly Closed Policy"
   dan merapikan kolom INSURED (min-width 220px, word-break & wrap) agar tidak menumpuk.
4. Membatasi paging tabel Monthly Closed Policy menjadi 10 nomor per halaman
   dengan penomoran berlanjut dan reset ke halaman 1 saat filter berubah.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_monthly_report_v190.js
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
