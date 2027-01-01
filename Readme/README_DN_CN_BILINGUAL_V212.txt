IIBMS - Desain Ulang Printout DN & CN Bilingual + Rekening IDR/USD di Master Company Profile (v2.12)
====================================================================================================
Perubahan pada v2.12:
1. Migrasi Database Idempoten (database/migrations/031_add_company_bank_idr_usd.sql):
   - Menambahkan kolom bank_account_idr dan bank_account_usd pada tabel companies
     dengan nilai default: IDR 7032278285, USD 7034944827, Bank Syariah Mandiri Cabang BSD.
2. Master -> Company Profile (master.service.js & frontend/js/app.js):
   - Menambahkan field editable "Bank Account (IDR) — DN/CN" (#bankAccountIdr) dan
     "Bank Account (USD) — DN/CN" (#bankAccountUsd) agar penggantian nomor rekening
     dapat dilakukan langsung lewat form Company Profile dan otomatis tampil di DN/CN.
3. Printout Debit Note (DN) & Credit Note (CN) Bilingual (quotation_slip.service.js & app.js):
   - Mereplikasi tata letak bilingual sesuai DN.pdf:
     To/Kepada, DEBIT NOTE/NOTA DEBET & CREDIT NOTE/NOTA KREDIT, CLOSING YEAR,
     Policy Num/Polis, Period/Periode, Insured Name/Tertanggung (+ QQ), Insurance Type/Jenis,
     DESCRIPTION/URAIAN & AMOUNT/JUMLAH, DUE TO US, Quotation Num/No. Quotation,
     Remark/Catatan, Due Date/Jatuh Tempo, catatan pembayaran rekening IDR & USD dinamis,
     serta blok tanda tangan PT. SINERGI ADI UTAMA.
   - Tetap memakai kop surat header_kiri.png, header_kanan.png, footer_kanan.png,
     letterhead.png per halaman A4, dan REMARK: REPRINT #N (8px).
   - Seluruh tabel & sel pada DN/CN menggunakan background: transparent !important
     sehingga letterhead.png tidak pernah tertutup oleh tabel.
4. Menambahkan unit test tests/unit/dn_cn_bilingual_v212.test.js.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_dn_cn_bilingual_v212.js
   (Pastikan muncul pesan SUCCESS untuk master.service.js, quotation_slip.service.js, dan frontend/js/app.js).
4. Jalankan: npm run migrate (menerapkan migrasi 031 secara idempoten),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
