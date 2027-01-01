IIBMS - Perbaikan Preview Quotation/Placing Slip & Baris Sec. Code di Bawah Authorized Signatory (v2.17)
========================================================================================================
Perubahan pada v2.17:
1. Perbaikan Total Preview Quotation Slip & Placing Slip di Semua Menu (frontend/js/app.js):
   - Memperbaiki ReferenceError (`sigQrDataUrl is not defined`) pada `buildQuotationSlipHtml`
     dan `buildFullSlipDocumentHtml` dengan deklarasi parameter opsional yang aman
     (kompatibel dengan 0, 1, 2, maupun 3 argumen di seluruh menu).
   - Memperbaiki urutan `window.open('', '_blank', ...)` agar dijalankan SECARA SINKRON
     sebelum `await fetchDocumentSignatureBundle(...)` pada `openPrintWindowForSlip` dan
     `openHistoricalSlipWindow` sehingga browser (Chrome/Edge) tidak memblokir jendela preview.
   - Memperbarui `renderSlipPreviewFresh()` agar Tab "6. Quot. Client" langsung menampilkan
     preview seketika lalu menyegarkan QR & `Sec. Code: SAU-...` dari server.
2. Menampilkan Baris Kecil `Sec. Code: SAU-...` Tepat di Bawah `Authorized Signatory`:
   - Menambahkan helper `buildAuthorizedSecCodeHtml()` (`font-size: 8px; monospace`) tepat di bawah
     tulisan `Authorized Signatory` pada seluruh 4 output dokumen: Quotation Slip, Placing Slip,
     Debit Note (DN), dan Credit Note (CN).
   - Kode `Sec. Code: SAU-...` tetap identik dengan kode HMAC-SHA256 yang tertanam di dalam QR.
3. Menyelaraskan `tests/unit/print_signature_security_v216.test.js` dan menambahkan unit test
   baru `tests/unit/slip_preview_seccode_v217.test.js`.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_slip_preview_seccode_v217.js
   (Pastikan muncul pesan SUCCESS dan 5 file test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (target 164 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   lalu uji preview Quotation Slip & Placing Slip di semua menu serta cek baris `Sec. Code: SAU-...`
   di bawah `Authorized Signatory` pada QS, PS, DN, dan CN.
