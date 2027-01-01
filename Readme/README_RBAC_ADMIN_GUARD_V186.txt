IIBMS RBAC & Admin Guard Patch v1.86
======================================
Isi paket:
- patches/rbac-admin-guard-v186.patch
- tests/unit/rbac_admin_guard_v186.test.js

Langkah di VS Code (C:\PROJECTS\IIBMS\):
1. Hentikan proses yang berjalan (Ctrl + C).
2. Ekstrak isi folder IIBMS/ dari ZIP ini ke C:\PROJECTS\IIBMS\.
3. Buka terminal VS Code (Ctrl + ~).
4. Cek patch: git apply --check patches/rbac-admin-guard-v186.patch
5. Jalankan migrasi bila diperlukan: npm run migrate (atau npm migrate).
6. Jalankan pengujian: npm test
7. Jalankan aplikasi: npm run dev
8. Lakukan hard refresh di browser (Ctrl + Shift + R atau Ctrl + F5).
