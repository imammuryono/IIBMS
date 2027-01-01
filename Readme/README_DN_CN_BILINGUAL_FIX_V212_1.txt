IIBMS - Perbaikan Patcher Frontend v2.12 (v2.12.1)
==================================================
Akar Penyebab 2 Error pada npm test v2.12 (149 pass, 2 fail):
- Bagian backend (master.service.js & quotation_slip.service.js) dan migrasi 031
  sudah berhasil terpasang dan LULUS.
- Pada v2.12, skrip berhenti sebelum menulis ke frontend/js/app.js karena pola
  pencarian input bank_account pada form Master -> Company Profile terlalu ketat
  (mengharuskan atribut `for="bankAccount"`), sehingga #bankAccountIdr/#bankAccountUsd
  dan printBillingNoteDocument() belum sempat tertulis ke frontend/js/app.js.

Perbaikan v2.12.1:
- Skrip scripts/apply_dn_cn_bilingual_v212_1.js mendeteksi otomatis input bank_account
  pada form Master -> Company Profile, menyisipkan #bankAccountIdr & #bankAccountUsd,
  menerapkan printout DN & CN bilingual transparan di atas letterhead.png,
  dan langsung memverifikasi tests/unit/dn_cn_bilingual_v212.test.js (3/3 pass).
- Tidak mengubah file backend, database, maupun fitur lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_dn_cn_bilingual_v212_1.js
   (Pastikan muncul pesan SUCCESS dan verifikasi dn_cn_bilingual_v212.test.js menunjukkan pass 3, fail 0).
4. Jalankan: npm test (harus 151 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
