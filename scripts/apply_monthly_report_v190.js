/**
 * Skrip wiring aman & idempoten untuk menyambungkan frontend/js/monthly_report_v190.js
 * ke frontend/index.html tanpa menimpa frontend/js/app.js utama.
 * Menjalankan: node scripts/apply_monthly_report_v190.js
 */
const fs = require('node:fs');
const path = require('node:path');

const indexPath = path.join(process.cwd(), 'frontend', 'index.html');
if (!fs.existsSync(indexPath)) {
  console.log('frontend/index.html tidak ditemukan; lewati injeksi tag script otomatis.');
  process.exit(0);
}

const original = fs.readFileSync(indexPath, 'utf8');
const scriptTag = '<script src="js/monthly_report_v190.js"></script>';

if (original.includes('monthly_report_v190.js')) {
  console.log('monthly_report_v190.js sudah terpasang di frontend/index.html.');
  process.exit(0);
}

const target = '<script src="js/app.js"></script>';
if (!original.includes(target)) {
  console.log('Tag <script src="js/app.js"></script> tidak ditemukan persis; tambahkan manual sebelum app.js.');
  process.exit(0);
}

fs.writeFileSync(`${indexPath}.bak`, original, 'utf8');
const updated = original.replace(target, `${scriptTag}\n  ${target}`);
fs.writeFileSync(indexPath, updated, 'utf8');
console.log('Berhasil memasang monthly_report_v190.js di frontend/index.html (backup: index.html.bak).');
