IIBMS - Slip Transparent Letterhead & Tab Word/Default Quotation Wording (v2.01)
=================================================================================
Perubahan:
1. Transparansi Letterhead pada Quotation Slip & Placing Slip:
   - Mengubah latar tabel dan header pada Insured Interest, Coverage, dan
     Premium Calculation dari warna putih/abu pekat (rgba(255,255,255,0.92) & #f1f5f9)
     menjadi background:transparent; baik di pratinjau form maupun Slip tersimpan/cetak,
     sehingga letterhead.png tetap terlihat utuh dan tidak terputus di balik tabel.
2. Sumber Wording dari Tab Word dengan Fallback Default Quotation:
   - Menambahkan helper getDefaultQuotationWording() dan resolveSlipWording() yang
     dipakai bersama oleh Quotation Slip, Placing Slip, dan proses Edit Quotation.
   - Jika ada minimal 1 isian pada Tab 4 (Word Quot.) untuk risiko di Tab Risk,
     Slip menggunakan 100% isian dari Tab Word tersebut (tidak menimpa field kosong
     dengan teks default).
   - Jika seluruh 5 field pada Tab 4 (Word Quot.) kosong sama sekali, Slip otomatis
     mengambil seluruh Wording, Extended Coverage, Deductible, Exclude Perils, dan
     Additional Clauses dari Default Quotation.
3. Seluruh fitur lain (v1.98-v2.00, DN/CN, Reports, Master Data, RBAC, dan seluruh
   unit test eksisting) tetap utuh dan kompatibel penuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_slip_letterhead_wording_v201.js
   (Pastikan muncul pesan: SUCCESS: Applied Slip Transparent Letterhead & Tab Word/Default Wording Fix (v2.01))
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
