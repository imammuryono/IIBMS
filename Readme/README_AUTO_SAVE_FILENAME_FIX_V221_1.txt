IIBMS - Menghapus partner_id pada Nama File Otomatis Placing Slip & Quotation Slip (v2.21.1)
============================================================================================
Perubahan pada v2.21.1 (`scripts/apply_auto_save_filename_fix_v221_1.js` -> `frontend/js/app.js`):
1. Menghapus `partner_id` / kode partner dari nama file otomatis Placing Slip (PS) & Quotation Slip (QS):
   - `openPrintWindowForSlip()` kini mengambil nama klien murni langsung dari data master
     `allCustomers` / `lookups.customers` (`liveClientLookup.name`) — bukan lagi dari teks dropdown
     `<select id="client">` yang memuat `partner_id`.
   - `buildDocumentSaveFilename()` juga dilengkapi penyaring `stripLeadingCode()` yang secara
     otomatis menghapus prefiks kode/partner_id di depan (`PTN.0001 - `, `CUST-0042 - `, `GI-002 - `)
     maupun kode dalam tanda kurung di belakang (`(PRT-009)`).
2. Format QQ Otomatis Rapi:
   - Jika `QQ name` terisi (mis. `Ngadiman Sastro`), otomatis diformat menjadi `QQ Ngadiman Sastro`
     tanpa menduplikasi kata `QQ`.
   - Contoh hasil:
     * `PS Motor Vehicle Insurance PT. BCA Finance Indonesia QQ Ngadiman Sastro.pdf`
     * `QS Motor Vehicle Insurance PT. BCA Finance Indonesia QQ Ngadiman Sastro.pdf`
3. Memperbarui unit test `tests/unit/auto_save_filename_v221.test.js` dan mempertahankan seluruh
   fitur eksisting (DN/CN, multi-halaman PDF v2.20, Nitro PDF sync v2.19, hidden Sec. Code v2.18,
   slip preview v2.17, QR signature & rp#N biru 6px v2.16, Company Profile, Reports, RBAC) tetap utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_auto_save_filename_fix_v221_1.js
   (Pastikan muncul pesan SUCCESS dan seluruh test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 171 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser, lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   lalu uji cetak / Save as PDF pada Placing Slip dan Quotation Slip untuk memastikan
   `partner_id` sudah tidak tampil pada nama file.
