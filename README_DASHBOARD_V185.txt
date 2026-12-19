IIBMS - Dashboard Metrics Update v1.85
========================================
Perubahan:
1. Total Policies: jumlah quotation aktif berstatus Closed.
2. Active Clients: jumlah semua quotation aktif.
3. Pending Quotations: jumlah quotation aktif berstatus Not Closed.
4. Renewals Due: jumlah renewal jatuh tempo < 45 hari termasuk yang berstatus Lapse.
5. Label Renewals Due: 'within 45 days' (menggantikan 'Within 30 days').

Catatan:
- Tidak menimpa file frontend/js/app.js utama (~11.380 baris) agar fitur lain tetap aman.
- Ekstrak isi folder IIBMS/ ke C:\PROJECTS\IIBMS\, hubungkan dashboard_metrics_v185.js, lalu jalankan npm test & npm run dev.
