IIBMS - Sinkronisasi Label Construction Classes v1.87
======================================================
Tujuan:
- Memperbaiki kegagalan tunggal pada npm test di tests/unit/construction_classes_ui.test.js
  (AssertionError: Menu label must use Construction Classes) akibat perubahan TOP_MENUS v1.86
  menjadi 'Class Constructions' tanpa mengubah fitur yang sudah berjalan.

Cara Ekstrak & Menjalankan di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan di terminal VS Code menggunakan Ctrl + C, ekstrak file ZIP ini,
   lalu salin isi folder IIBMS/ menimpa ke C:\PROJECTS\IIBMS\.
2. Terapkan patch bila perlu: git apply patches/construction_classes_label_sync_v187.patch
   (atau pastikan tests/unit/construction_classes_ui.test.js menerima 'Class Constructions').
3. Jalankan npm run migrate (atau npm migrate sesuai skrip di package.json), lalu npm test,
   lalu npm run dev.
4. Buka aplikasi di browser dan lakukan hard refresh (Ctrl + Shift + R atau Ctrl + F5).
