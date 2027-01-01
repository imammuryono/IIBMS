IIBMS - Penataan Bank Premium & Company Entities List + Layout Box & Remark Installment DN/CN (v2.14)
=====================================================================================================
Perubahan pada v2.14:
1. Master -> Company Profile (Form):
   - Mengubah header seksi Bank menjadi "BANK PREMIUM (DEBIT NOTE / DN)" sejajar gaya
     dengan "BANK OPEX (CREDIT NOTE / CN)".
   - Menghapus field lama "Bank Account" (yang sebelumnya berisi 777777777) sehingga tersisa
     3 field bersih: Bank Premium (Bank Name), Bank Premium — Account (IDR), dan Account (USD).
   - Menyinkronkan bank_account = bank_account_idr di backend (master.service.js) agar
     perubahan rekening Premi langsung tersimpan dan terhubung ke cetakan DN.
2. Master -> Company Profile -> Company Entities List:
   - Menambahkan kolom "No." di paling kiri.
   - Menampilkan kolom Bank Premium (DN) (Nama Bank, IDR, USD) dan Bank Opex (CN)
     (Nama Bank, IDR, USD) secara rapi.
3. Printout DN & CN (printBillingNoteDocument):
   - Merapatkan spasi vertikal pada blok judul rata tengah (DEBIT NOTE / NOTA DEBET /
     DN No. / CLOSING YEAR dan CREDIT NOTE / NOTA KREDIT / CN No. / CLOSING YEAR).
   - Remark pada DN menampilkan rincian lengkap per baris dari Tab Installment:
     nama Installment, jatuh tempo (Due Date), dan jumlah premi per installment.
   - Menghapus teks "(Bank Premium)" / "(Bank Opex)" pada kalimat "Payment or by transfer:"
     serta membingkai seluruh instruksi pembayaran & rekening dalam kotak (border) rata tengah
     dengan latar transparan di atas letterhead.png.
   - Rekening pada DN terkoneksi langsung ke Bank Premium (IDR & USD), sedangkan CN tetap
     terkoneksi langsung ke Bank Opex (IDR & USD).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_company_bank_dn_box_v214.js
   (Pastikan muncul pesan SUCCESS dan 5 file test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (harus 157 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
   Lalu buka Master -> Company Profile, isi/cek Rekening Bank Premium (IDR & USD) dan klik Save
   agar data rekening Premi langsung tersimpan menggantikan angka lama.
