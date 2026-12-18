IIBMS - Closed Quotation Consolidation v1.84
==============================================
Tujuan:
- Memastikan menu Transactions -> Closed Quotation menampilkan semua polis berstatus Closed
  dari quotation_records (status_filter=CLOSED) dan legacy policies secara deduplicated.
- Tidak menimpa file frontend/js/app.js utama (~11.380 baris) agar fitur lain tetap aman.

Langkah Pemasangan di VS Code (C:\PROJECTS\IIBMS\):
1. Ekstrak isi folder IIBMS/ dari ZIP ini ke C:\PROJECTS\IIBMS\.
2. Muat frontend/js/closed_quotation_v184.js sebelum app.js (jika diperlukan di browser).
3. Pada loader/renderer Transactions -> Closed Quotation di frontend/js/app.js, ambil
   /master/quotation-records?page=1&limit=100&status_filter=CLOSED dan gabungkan dengan
   buildClosedQuotationRows(closedQuotRecords, legacyPolicies).
4. Jalankan: npm test
5. Restart server (npm run dev) lalu hard refresh browser (Ctrl + Shift + R).
