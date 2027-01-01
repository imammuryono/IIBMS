IIBMS - Recovery & Perbaikan Presisi Patcher v2.12 (v2.12.2)
============================================================
Akar Masalah 11 Error pada npm test setelah v2.12.1:
1. Pada v2.12.1, penggantian fungsi printBillingNoteDocument() menggunakan batas akhir
   `function openHistoricalSlipWindow(`, sehingga secara tidak sengaja menghapus fungsi
   di antara keduanya (`openClosingPrintModal`, `resolveSlipWording`, `buildFullSlipDocumentHtml`).
2. Printout DN/CN baru perlu tetap menyertakan lapisan `print-page-header-fixed` /
   `print-page-footer-fixed` (v1.76) dan struktur sel `>Insured Name</td>` (v1.67).

Perbaikan v2.12.2 (`scripts/apply_dn_cn_bilingual_v212_2.js`):
1. Otomatis memulihkan `frontend/js/app.js` dari cadangan `frontend/js/app.js.bak.v2121`
   sehingga seluruh fungsi Slip, Closing Modal, dan Wording kembali 100% utuh.
2. Menerapkan `#bankAccountIdr` & `#bankAccountUsd` pada form Master -> Company Profile.
3. Menggunakan parser brace-matching JS untuk mengganti HANYA fungsi
   `printBillingNoteDocument(...)` tanpa menyentuh fungsi lain di sebelahnya.
4. Mempertahankan lapisan `print-page-header-fixed`, `print-page-footer-fixed`,
   `repeat-y letterhead.png`, `>Insured Name</td>` (dengan `Tertanggung` tepat di bawahnya),
   format bilingual DN/CN, serta tabel transparan (`background: transparent !important`).
5. Langsung menjalankan verifikasi pengujian otomatis di akhir skrip.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_dn_cn_bilingual_v212_2.js
4. Jalankan: npm test (harus 151 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
