IIBMS - Menyembunyikan Baris Visual Sec. Code di Bawah Authorized Signatory (v2.18)
===================================================================================
Perubahan pada v2.18:
1. Menyembunyikan baris kecil `Sec. Code: SAU-...` tepat di bawah tulisan `Authorized Signatory`
   pada keempat output dokumen: Quotation Slip, Placing Slip, Debit Note (DN), dan Credit Note (CN)
   melalui `buildAuthorizedSecCodeHtml()` di `frontend/js/app.js`.
2. Kode pengaman HMAC-SHA256 (`Sec. Code: SAU-...`) tetap tertanam aktif di dalam QR barcode
   (`backend/utils/document_security.js` tidak diubah) sehingga tidak tampak di cetakan dan
   tetap dapat diverifikasi saat di-scan.
3. Menambahkan unit test `tests/unit/hide_seccode_print_v218.test.js` dan menyelaraskan
   assertion terkait di `print_signature_security_v216.test.js` serta `slip_preview_seccode_v217.test.js`.
4. Seluruh fitur eksisting (preview Quotation/Placing Slip v2.17, header/footer/rp# v2.16,
   Company Profile v2.15, border tabel DN/CN v2.14.1, Invoice, Queries, Reports, RBAC) tetap utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_hide_seccode_print_v218.js
   (Pastikan muncul pesan SUCCESS dan 3 file test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (target 166 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
