# IIBMS — Integrated Insurance Brokerage Management System (Phase 3 Foundation)

## Quick Start (Windows / Laragon / XAMPP / VS Code)
1. Pastikan **Node.js >= 18** dan **MySQL Server 8.x** berjalan.
2. Buat database kosong di MySQL:
   ```sql
   CREATE DATABASE iibms_db CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
3. Salin `.env.example` menjadi `.env` dan sesuaikan kredensial MySQL serta `JWT_*_SECRET`.
4. Install dependencies:
   ```bash
   npm install
   ```
5. Jalankan migrasi 63 tabel + Master Data seed:
   ```bash
   npm run migrate
   npm run seed:master
   ```
6. Jalankan automated tests:
   ```bash
   npm test
   ```
7. Jalankan server:
   ```bash
   npm run dev
   ```
8. Cek healthcheck: `GET http://localhost:3000/api/v1/health`
# IIBMS
