IIBMS - Penambahan Kolom No, Client Tanpa QQ & Logika Renewal Due Eksklusif (v2.06)
====================================================================================
Perubahan pada frontend/js/app.js:
1. Menu Transactions -> Queries (Closed Quotations / Production Records):
   Menambahkan kolom "No" sebelum "Reg No" (10 kolom, colspan="10").
2. Menu Transactions -> Registration Quotation (Quotation List):
   Menambahkan kolom "No" sebelum "Reg No" (11 kolom, nomor mengikuti paging 10 baris, colspan="11").
3. Menu Transactions -> Renewal Quotation (Tabel Atas):
   - Mengubah judul tabel dari "Ajukan Insurance Placement (Single / Co-Insurance)" menjadi
     "Submit Renewal Quotation to Insurer".
   - Menambahkan kolom "No" sebelum "Reg No" dan mengubah "Quotation Late" menjadi "Renewal Due"
     tanpa teks "(Closed)" (11 kolom).
4. Menu Transactions -> Renewal Quotation (Policies & Renewal Schedule):
   - Menambahkan kolom "No" sebelum "Reg No" dan mengubah "Quotation Late" menjadi "Renewal Due"
     tanpa teks "(Closed)" (11 kolom, colspan="11").
5. Logika Renewal Due (< 45 Hari Eksklusif):
   - Menghitung mundur secara inklusif dari current date saat aplikasi dibuka hingga expiry date
     (kedua tanggal masuk perhitungan: hari yang sama = 1 day left; lewat = X days overdue).
   - Polis dengan Renewal Due < 45 hari otomatis pindah eksklusif ke tabel
     "Submit Renewal Quotation to Insurer" dan tidak lagi tampil di "Policies & Renewal Schedule".
6. Menu Transactions -> Closed Quotation (Transactions — Closed Quotation):
   - Menambahkan kolom "No" sebelum "Reg No" (10 kolom, colspan="10").
   - Kolom "Client" hanya menampilkan nama client murni (menghapus teks "QQ ..." bila ada)
     karena QQ Name sudah tampil pada kolom tersendiri.
7. Seluruh unit test terkait diselaraskan + unit test baru txn_no_renewal_due_v206.test.js.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang sedang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_txn_no_renewal_due_v206.js
   (Pastikan muncul pesan SUCCESS untuk frontend/js/app.js).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
