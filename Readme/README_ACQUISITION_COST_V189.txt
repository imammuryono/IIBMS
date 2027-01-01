IIBMS - Acquisition Cost (Default Master Commissions + Per-Case Override) v1.89
================================================================================
Isi Paket:
- frontend/js/acquisition_cost_v189.js
  * Menyediakan resolveAcquisitionCost() dengan aturan:
    - Kosong -> otomatis merujuk skema Master -> Commissions.
    - Diisi (% atau nominal, termasuk 0 eksplisit) -> menggunakan Manual Override per case.
  * Menyediakan DOM auto-mount untuk menampilkan field Acquisition Cost (%) & Amount
    tepat di bawah Brokerage pada Tab 2. Insurance (PREMIUM CALCULATION DETAILS).
  * Tidak muncul di Quotation Slip / Placing Slip dan tidak mengubah Total Premi,
    Total Premium Payable by Client, maupun Net Premium to Insurer.
  * Menyediakan buildMonthlyProductionAcquisitionSummary() untuk menghitung
    Net Brokerage = Brokerage Amount - Acquisition Cost pada Report -> Monthly Production.
- database/migrations/031_add_acquisition_cost_to_quotation_records.sql
  * Migrasi aditif untuk kolom commission_scheme_id, acquisition_cost_pct,
    acquisition_cost_amount, dan acquisition_cost_is_override.
- scripts/apply_acquisition_cost_v189.js
  * Skrip idempoten untuk menambahkan <script src="js/acquisition_cost_v189.js"></script>
    ke frontend/index.html secara aman (dengan backup index.html.bak).
- tests/unit/acquisition_cost_v189.test.js
  * Unit test untuk 4 skenario utama (default scheme, override %, override 0, Monthly Production).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_acquisition_cost_v189.js
4. Jalankan: npm run migrate (atau npm migrate), lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
