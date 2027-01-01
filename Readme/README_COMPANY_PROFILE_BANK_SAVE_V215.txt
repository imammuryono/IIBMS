IIBMS - Perbaikan Simpan Rekening Bank (Premium & Opex) & Tabel Company Entities List (v2.15)
=============================================================================================
Perubahan pada v2.15:
1. Perbaikan Simpan & Muat Rekening Bank Premium (DN) & Bank Opex (CN) di Master -> Company Profile:
   - Backend (backend/modules/master/master.service.js):
     * Menambahkan helper dinamis `syncCompanyBankColumns(conn, companyId, clean)` berbasis
       `INFORMATION_SCHEMA.COLUMNS` agar `createCompany` dan `updateCompany` selalu menyimpan
       keenam kolom rekening (`bank_name`, `bank_account`, `bank_account_idr`, `bank_account_usd`,
       `bank_opex_name`, `bank_opex_account_idr`, `bank_opex_account_usd`) tanpa error kolom.
     * Menambahkan `enrichCompaniesWithBankColumns(rows)` pada `listCompanies()` agar seluruh
       data rekening bank selalu ikut dikembalikan ke frontend.
   - Frontend (frontend/js/app.js):
     * Menambahkan `readCompanyBankPayloadV215()` yang menggabungkan langsung seluruh 6 field
       rekening ke payload POST/PUT `/master/companies` saat Save.
     * Menambahkan `fillCompanyBankFieldsV215(rec)` agar form selalu terisi penuh saat dibuka/Edit.
     * Mengamankan seluruh referensi sisa elemen lama `#bankAccount` agar tidak menimbulkan TypeError.
     * Menggunakan `cache: 'no-store'` pada `GET /master/companies` agar data terbaru langsung tampil.
2. Penataan Tabel Company Entities List:
   - Menargetkan tabel tepat di bawah judul "Company Entities List".
   - Urutan kolom persis: `No.` (sebelum `Code`) | `Code` | `Company Name` | `Status` |
     `Bank Premium (DN)` | `Bank Opex (CN)` | `Actions` (semua rekening bank tampil rapi sebelum Actions).
3. Seluruh fitur lain (cetakan DN & CN v2.14.1, Invoice, Queries, Quotations, Reports, RBAC) tetap utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_company_profile_bank_save_v215.js
   (Pastikan muncul pesan SUCCESS untuk master.service.js dan frontend/js/app.js serta 4 file test lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 159 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser, lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   lalu uji simpan Rekening Bank Premium (DN) & Bank Opex (CN) pada Master -> Company Profile.
