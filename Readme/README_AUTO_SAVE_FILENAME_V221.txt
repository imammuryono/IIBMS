IIBMS - Penamaan File Otomatis Output Dokumen PDF (QS, PS, DN, CN) (v2.21)
==========================================================================
Perubahan pada v2.21 (`scripts/apply_auto_save_filename_v221.js` -> `frontend/js/app.js`):
1. Helper Terpusat `buildDocumentSaveFilename()`:
   - Membentuk nama file otomatis dipisahkan dengan spasi (` `) untuk dialog Save as PDF:
     * Quotation Slip : `QS <COB> <Client> <QQ name>`
     * Placing Slip   : `PS <COB> <Client> <QQ name>`
     * Debit Note     : `DN <COB> <Client> <QQ name>`
     * Credit Note    : `CN <COB> <Client> <QQ name>`
   - Membersihkan karakter ilegal Windows (`\ / : * ? " < > |`), merapikan spasi berlebih,
     serta otomatis melewati bagian QQ bila kosong atau `-`.
2. Diterapkan pada Seluruh 4 Output Cetak Aplikasi:
   - Live Quotation Slip & Placing Slip (`openPrintWindowForSlip`).
   - Historical Quotation Slip & Placing Slip (`openHistoricalSlipWindow`).
   - Debit Note & Credit Note (`printBillingNoteDocument`).
3. Menambahkan unit test `tests/unit/auto_save_filename_v221.test.js` dan mempertahankan
   seluruh fitur eksisting (v2.20 multi-page PDF header/footer spacer table, v2.19 PDF print
   sync, v2.18 hidden Sec. Code, v2.17 slip preview, v2.16 QR signature & rp#N biru 6px,
   v2.15 Company Profile, v2.14.1 DN/CN border, Invoice, Queries, Reports, RBAC).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_auto_save_filename_v221.js
   (Pastikan muncul pesan SUCCESS dan seluruh test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (target 171 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser, lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   lalu uji cetak / Save as PDF pada Quotation Slip, Placing Slip, Debit Note, dan Credit Note
   untuk memastikan nama file sudah terisi otomatis dengan pemisah spasi.
