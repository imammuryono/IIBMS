IIBMS - Rate Type (Flat & Prorate, 365 Hari Inklusif) v1.98
=============================================================
Perubahan pada menu Transactions -> Registration Quotation (Tab 1. Risk & Slip):
1. Dropdown Rate Type (#rateType) diubah dari "Flat / Progressive" menjadi "Flat / Prorate"
   (data lama dengan nilai "Progressive" otomatis aman dipetakan ke "Flat" saat dibuka).
2. Jika Rate Type = Flat:
   Premium = Sum Insured x (Rate / 100).
3. Jika Rate Type = Prorate:
   Prorate Days = (Expiry Date - Inception Date) + 1 (tanggal awal & akhir dihitung inklusif).
   Premium = Sum Insured x (Rate / 100) x (Prorate Days / 365).
4. Perubahan pada Rate Type, Inception Date, atau Expiry Date langsung menghitung ulang
   Active Item Premium, Total Premium, Gross Premium di Tab 2. Insurance, Installment,
   serta rincian premi per Coverage pada Quotation Slip / Placing Slip.
5. Seluruh fitur lain dan unit test eksisting tetap utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_rate_type_prorate_v198.js
   (Pastikan muncul pesan: SUCCESS: Updated Rate Type (Flat & Prorate, 365 days inclusive) in frontend/js/app.js for v1.98)
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
