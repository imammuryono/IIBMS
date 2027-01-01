IIBMS - Sinkronisasi 1 Unit Test Legacy Renewal Due (v2.06.1)
=============================================================
Akar Penyebab 1 Error pada npm test setelah v2.06 (129 pass, 1 fail):
- Seluruh 129 unit test (termasuk seluruh test v2.06) sudah LULUS (PASS).
- 1 test tersisa (tests/unit/renewal_schedule_v183.test.js baris 70:
  "Ageing must show remaining calendar days") gagal karena masih mencari teks
  literal lama "days left" / "days overdue" secara langsung di app.js, sedangkan
  pada v2.06 tampilan sisa hari inklusif sudah dipusatkan di fungsi helper
  calculateRenewalDueDays() dan formatRenewalDueText() ("day/days left" & "day/days overdue").

Perbaikan v2.06.1:
- Menambahkan scripts/sync_renewal_schedule_test_v2061.js untuk menyelaraskan
  assertion tersebut pada tests/unit/renewal_schedule_v183.test.js agar memverifikasi
  helper v2.06 (membuat cadangan .bak.v2061 otomatis) dan langsung memverifikasinya.
- Tidak mengubah frontend/js/app.js, backend, skema database, maupun unit test lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak
   file ZIP ini, lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/sync_renewal_schedule_test_v2061.js
   (Pastikan muncul pesan SUCCESS dan test langsung PASS).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 130 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
