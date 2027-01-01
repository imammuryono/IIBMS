IIBMS - Monthly Report & YTD Production Preservation v1.91
==========================================================
Perubahan Terarah (Hanya pada activeView === 'report_production'):
1. Judul "Production & Portfolio Summary Report" dan tabel bulanan berubah menjadi "Monthly Report".
2. Tabel "Monthly Report" menampilkan data tahun terpilih saja (tanpa pembanding tahun lalu dan tanpa % kenaikan/penurunan).
3. Tabel "Closed Policy Portfolio" berubah menjadi "Monthly Closed Policy" dengan kolom INSURED rapi (min-w-[240px] max-w-[320px] whitespace-normal break-words) agar tidak menumpuk.
4. Paging tabel "Monthly Closed Policy" dibatasi tepat 10 nomor per halaman.
5. Menu Report -> Year To date Production (report_ytd_production) dipertahankan 100% seperti tampilan sekarang (termasuk pembanding tahun lalu dan %).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_monthly_report_v191.js
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
