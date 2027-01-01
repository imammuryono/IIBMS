IIBMS - Perbaikan Langsung 1 Unit Test pasca-v2.18 (v2.18.1 -> 166 pass, 0 fail)
================================================================================
Akar Masalah (6 pass, 1 fail):
- Seluruh perubahan v2.18 pada `frontend/js/app.js` sudah BERHASIL dan kedua test
  `hide_seccode_print_v218.test.js` serta `slip_preview_seccode_v217.test.js` sudah PASS.
- 1 kegagalan pada `tests/unit/print_signature_security_v216.test.js` baris 74 terjadi
  karena potongan `sigFnBlock` mencakup komentar `// v2.18: Sec. Code remains embedded...`
  di dalam `buildAuthorizedSecCodeHtml()`, sehingga pengecekan mentah `!sigFnBlock.includes('Sec. Code')`
  terpicu oleh teks komentar tersebut.

Perbaikan v2.18.1:
- Menyediakan langsung file bersih `tests/unit/print_signature_security_v216.test.js`
  yang memeriksa tidak adanya elemen visual `.authorized-sig-seccode` maupun interpolasi
  `Sec. Code: ${` (bukan terpicu oleh komentar).
- Tidak perlu menjalankan skrip `node scripts/...` lagi; cukup ekstrak menimpa ke
  `C:\PROJECTS\IIBMS\` lalu jalankan `npm test`.
- Tidak mengubah `frontend/js/app.js`, backend, database, maupun unit test lainnya.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Buka folder C:\PROJECTS\IIBMS di VS Code dan buka terminal (Ctrl + ~).
3. Jalankan `npm run migrate` (atau `npm migrate` sesuai skrip yang tersedia di package.json),
   lalu jalankan `npm test` (harus 166 pass, 0 fail), lalu jalankan `npm run dev`.
4. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
