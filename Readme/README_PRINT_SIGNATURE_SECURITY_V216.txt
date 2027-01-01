IIBMS - Penyempurnaan Header/Footer DN, Remark Tanpa Installment & Authorized Signature QR Anti-Pemalsuan (v2.16)
=================================================================================================================
Perubahan pada v2.16:
1. Header Kiri = Dimensi Header Kanan (buildPrintHeaderHtml di frontend/js/app.js):
   - Menghapus batas lebar sempit pada header_kiri.png dan menyamakan dimensi tinggi (66px)
     mengacu ukuran header_kanan.png agar kedua sisi kop surat sejajar dan proporsional.
2. Remark DN Saat Tidak Ada Installment:
   - Jika tab Installment kosong atau hanya 1 baris (pembayaran penuh 100% / bukan cicilan),
     kolom Remark / Catatan pada DN menampilkan `-`.
   - Rincian installment (label, jatuh tempo, nominal) hanya tampil jika cicilan >= 2 baris.
3. Footer Menempel Bottom Margin (0) & Kode Reprint `rp#N` Biru 6px:
   - Teks cetak ulang diubah dari `REMARK: REPRINT #4 (...)` menjadi `rp#4 (...)`
     dengan warna font biru (#1d4ed8) ukuran 6px.
   - Baris `rp#N (...)` ditempatkan menempel rapat tepi bottom margin (0) dan
     gambar `footer_kanan.png` mengikuti rapi tepat di atasnya.
4. Barcode Authorized Signature + Kode Pengaman Khusus Tersembunyi di Dalam QR (4 Output Dokumen):
   - Aset lampiran `Barcode ttd Muryono.jpeg` disimpan sebagai `frontend/assets/authorized_signature_qr.png`
     dan identitas aslinya (`Muryono / Level 7/66222-2412-7-0001734-2024 / CIIB/12020-0846`)
     digabungkan secara kriptografis di server (`backend/utils/document_security.js`) dengan
     HMAC-SHA256 `Sec. Code: SAU-<QS|PS|DN|CN>-<YYYY>-XXXX-XXXX-XXXX` yang terikat pada
     nomor dokumen, nomor polis, tertanggung/asuransi, dan nominal.
   - Kode pengaman tersembunyi DI DALAM QR code (tidak nampak di cetakan; hanya bertuliskan
     `Authorized Signatory` di bawah barcode, dan `Sec. Code: SAU-...` baru terlihat saat di-scan).
   - Berlaku seragam pada: Quotation Slip, Placing Slip, Debit Note (DN), dan Credit Note (CN).
   - Dilengkapi endpoint verifikasi `GET /api/v1/master/verify-document-signature`.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan: node scripts/apply_print_signature_security_v216.js
   (Pastikan muncul pesan SUCCESS dan 5 file test terkait langsung lulus 0 fail).
4. Jalankan: npm run migrate (atau npm migrate sesuai skrip di package.json),
   lalu npm test (target 162 pass, 0 fail), lalu npm run dev.
5. Buka aplikasi di browser, lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5),
   lalu uji cetak Quotation Slip, Placing Slip, DN, dan CN serta scan barcode-nya dengan HP.
