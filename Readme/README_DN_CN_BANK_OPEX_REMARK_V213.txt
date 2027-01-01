IIBMS - Klik Reg No Read-Only Invoice, Title Center DN/CN, Remark Installment & Bank Premium vs Bank Opex (v2.13)
=================================================================================================================
Perubahan pada v2.13:
1. Transactions -> Invoice -> Recorded Official Policies (#invoiceRecordedPoliciesTable):
   - Kolom Reg No dapat diklik untuk membuka Form Quotation Registration (Read-Only)
     seperti pada tabel Transactions — Closed Quotation.
2. Printout DN & CN — Perataan Judul Center:
   - Blok judul (DEBIT NOTE / NOTA DEBET / DN No. / CLOSING YEAR dan CREDIT NOTE /
     NOTA KREDIT / CN No. / CLOSING YEAR) diratakan tengah (text-align: center).
3. Printout DN — Remark dari Tab Installment:
   - Remark / Catatan pada DN otomatis mengambil keterangan dari Tab Installment
     (installments_json: mis. Installment 100% premium, Installment #1, Installment #2, dst.).
4. Master -> Company Profile — Pemisahan Bank Premium & Bank Opex (IDR & USD):
   - Migrasi idempoten 032 (database/migrations/032_add_company_bank_opex_columns.sql)
     menambahkan kolom bank_opex_name, bank_opex_account_idr, bank_opex_account_usd.
   - Label Bank lama diubah menjadi Bank Premium (Nama Bank Premium + IDR + USD).
   - Menambahkan grup baru Bank Opex (Nama Bank Opex + IDR + USD).
5. Pemisahan Rekening pada Cetakan DN vs CN:
   - Debit Note (DN) HANYA menampilkan Rekening Bank Premium (IDR & USD).
   - Credit Note (CN) HANYA menampilkan Rekening Bank Opex (IDR & USD).
6. Seluruh fitur eksisting (header_kiri/kanan, footer_kanan, letterhead.png transparan,
   REMARK: REPRINT 8px, tabel Invoice v2.11, dan seluruh 151 unit test) tetap terjaga utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_dn_cn_bank_opex_remark_v213.js
   (Pastikan muncul pesan SUCCESS untuk master.service.js, quotation_slip.service.js, dan frontend/js/app.js
   serta verifikasi test terkait langsung PASS).
4. Jalankan: npm run migrate (menerapkan migrasi 032 secara idempoten),
   lalu npm test (harus 155 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
