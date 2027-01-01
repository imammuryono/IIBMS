IIBMS - Perbaikan Patcher v2.14 + Border Tabel Premium DN & CN Sesuai Referensi (v2.14.1)
=========================================================================================
Akar Penyebab 2 Error pada npm test v2.14 (155 pass, 2 fail):
- Skrip v2.14 berhenti sebelum menulis ke frontend/js/app.js karena pola pencarian
  field Bank Name di form Master -> Company Profile mensyaratkan atribut `for="bankName"`
  / `name="bank_name"`, sedangkan form menggunakan `<label class="form-label">Bank</label>`.

Perbaikan & Penyempurnaan v2.14.1:
1. Deteksi fleksibel pada form Master -> Company Profile:
   - Memasang header "BANK PREMIUM (DEBIT NOTE / DN)" di atas field Bank Name
     serta menghapus field lama Bank Account (777777777) apa pun ID-nya.
   - Menambahkan kolom "No." serta kolom "Bank Premium (DN)" & "Bank Opex (CN)"
     pada tabel Company Entities List.
2. Desain Border Tabel Premium DN & CN persis seperti image_a2b49f.png / DN_2.pdf:
   - Border luar penuh (`1px solid #111827`) dengan garis vertikal pemisah kolom 70% / 30%.
   - Header rata tengah dengan garis bawah pada teks `DESCRIPTION` / `URAIAN` dan
     `AMOUNT (IDR)` / `JUMLAH`.
   - Tanpa garis horizontal antar baris item premi, dilengkapi ruang kosong proporsional
     sebelum baris total `DUE TO US` (border atas-bawah penuh, total bold rata kanan).
   - 100% transparan di atas `letterhead.png`.
3. Tetap menyertakan seluruh perbaikan v2.14: judul rapat rata tengah, Remark DN lengkap
   (Installment + Due Date + Amount), kotak border rata tengah instruksi pembayaran tanpa
   teks "(Bank Premium)"/"(Bank Opex)", dan koneksi rekening Bank Premium (DN) vs Bank Opex (CN).

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_company_bank_dn_border_v214_1.js
   (Pastikan muncul pesan SUCCESS dan 5 file test terkait langsung lulus 0 fail).
4. Jalankan: npm test (harus 157 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser, lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   cek Master -> Company Profile (pastikan rekening Bank Premium sudah benar lalu klik Save),
   dan uji cetak DN & CN di Transactions -> Invoice.
