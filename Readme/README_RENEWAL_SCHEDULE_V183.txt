IIBMS - Update Renewal Schedule v1.83 (Policies & Renewal Schedule)
=================================================================
Tujuan:
- Pada menu Transactions -> Renewal Quotation & Placement, tabel Policies & Renewal Schedule (Renewal Schedule):
  1. Hanya menampilkan polis berstatus Closed (status === 'Closed' atau closing_status === 'Closed', is_active !== 0).
  2. Mengurutkan baris dari periode jatuh tempo terdekat / overdue di paling atas (ascending expiry_date).
  3. Baris tanpa tanggal jatuh tempo diletakkan di paling bawah.

Penting:
- File frontend/js/app.js utama Anda (~11.380 baris, 68/68 tests pass) TIDAK ditimpa agar seluruh fitur berjalan tetap aman.
- Sertakan/muat frontend/js/renewal_schedule_v183.js sebelum memproses data Renewal Schedule di frontend/js/app.js, atau panggil fungsi filterAndSortRenewalSchedule(rows) pada loader tabel Policies & Renewal Schedule.

Langkah di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan server (Ctrl + C).
2. Ekstrak isi folder IIBMS/ dari ZIP ini ke C:\PROJECTS\IIBMS\.
3. Jalankan: npm test
4. Jalankan: npm run dev
5. Lakukan hard refresh di browser (Ctrl + Shift + R).
