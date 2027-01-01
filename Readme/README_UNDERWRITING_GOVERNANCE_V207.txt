IIBMS - Underwriting Governance, Renewal Workflow, Closed Pie Charts & Delete/Rollback Audit (v2.07)
====================================================================================================
Perubahan pada v2.07:
1. Kunci Read-Only Penuh untuk Quotation Berstatus Closed (Frontend + Backend):
   - Klik Reg No pada Quotation berstatus Closed (termasuk di Transactions -> Queries -> Risk Register
     & Document Inquiry dan semua tabel lainnya) hanya membuka Form History Read-Only.
   - Backend menolak update/soft-delete langsung pada Quotation Closed (wajib lewat Rollback).
2. Guard Tombol Renewal (< 90 Hari) pada Policies & Renewal Schedule:
   - Tombol Renewal aktif hanya jika Renewal Due < 90 hari; jika >= 90 hari otomatis disabled.
3. Perpindahan Permanen dari Submit Renewal Quotation to Insurer -> Quotation List:
   - Klik Reg No atau tombol Renewal pada tabel Submit Renewal Quotation to Insurer membuat
     draft Renewal Quotation tersimpan di database (renewal_source_id) sehingga Reg No asal
     hilang dari tabel Submit Renewal Quotation to Insurer dan langsung terbuka di
     Transactions -> Registration Quotation (tampil di Quotation List).
4. Dual Pie Chart + Filter + Toggle Metric pada Transactions -> Closed Quotation:
   - Filter Year, Marketing, Agent + Toggle Policy Count / Gross Premium.
   - Pie Chart 4.a: Perbandingan COB (Class of Business).
   - Pie Chart 4.b: Perbandingan Tipe Client (Corporate, Individual, Government, Others).
5. Transactions -> Deleted Quotation (12 Kolom + Wajib Reason + Audit Read-Only):
   - Header: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Reason | Actions
   - Delete quotation wajib mengisi Reason; klik Reg No membuka Form History Read-Only lengkap
     dengan info audit (User Entry, User Update, Deleted By, Deleted At, Delete Reason).
6. Transactions -> Rollback (11 Kolom dengan No sebelum Reg No):
   - Header: No | Reg No | Policy No. | Client | QQ Name | COB | Inception date | Expiry date | Quotation Late | Status | Actions

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_underwriting_governance_v207.js
   (Pastikan muncul pesan SUCCESS untuk quotation_slip.service.js, master.routes.js, dan frontend/js/app.js).
4. Jalankan: npm run migrate (menerapkan migrasi 030 secara idempoten),
   lalu npm test, lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
