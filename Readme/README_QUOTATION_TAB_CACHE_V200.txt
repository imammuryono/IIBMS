IIBMS - Stabilisasi Form Multi-Tab & Anti-Stale Cache Quotation/Placing Slip (v2.00)
====================================================================================
Perubahan:
1. Persistensi Data Antar-Tab & Save Pertama Kali:
   - Mempertahankan seluruh isian pada Tab 1. Risk, Tab 2. Insurance, Tab 3. Installment,
     Tab 4. Word Quot., Tab 5. Attachment, dan Tab 6. Quot. Client saat berpindah tab
     selama user belum klik Save Quotation atau Reset Form.
   - Mencegah submit diam-diam saat menekan Enter pada input teks di dalam form.
   - Setelah Save Quotation pertama kali (Create), form di-reset/ditutup bersih dan
     otomatis menampilkan Quotation Slip (To Insurer) siap cetak dengan data terbaru.
2. Eliminasi Total Stale Cache pada Quotation Slip & Placing Slip:
   - Menambahkan resetAllQuotationDraftState() untuk membersihkan quotObjectRows,
     quotInstallmentRows, quotCoinsRows, quotAttachments, dan field Wording secara penuh
     saat membuka form baru, Reset, Save, dan sebelum memuat record Edit.
   - Memaksa sinkronisasi live state (commitActiveVehicleFormToState +
     recalcFromObjectsAndCoverages + recalcInsurance) sesaat sebelum render/print Slip.
   - Memperbaiki resolusi Single Insurer agar tidak pernah jatuh ke quotCoinsRows lama.
3. Seluruh fitur lain (Rate Type v1.98, SQL insert fix v1.99, Monthly/YTD/Source Business
   Report, Closing/Rollback/DN-CN, Master Data, RBAC, dan seluruh unit test) tetap utuh.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_quotation_tab_cache_fix_v200.js
   (Pastikan muncul pesan: SUCCESS: Applied Quotation Multi-Tab Persistence & Anti-Stale-Cache Slip Fix (v2.00))
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
