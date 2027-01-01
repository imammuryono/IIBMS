/**
 * Skrip wiring aman & idempoten untuk menyambungkan frontend/js/acquisition_cost_v189.js
 * ke frontend/index.html tanpa menimpa frontend/js/app.js utama.
 * Menjalankan: node scripts/apply_acquisition_cost_v189.js
 */
const fs = require('node:fs');
const path = require('node:path');

const indexPath = path.join(process.cwd(), 'frontend', 'index.html');
if (!fs.existsSync(indexPath)) {
  console.log('frontend/index.html tidak ditemukan; lewati injeksi tag script otomatis.');
  process.exit(0);
}

const original = fs.readFileSync(indexPath, 'utf8');
const scriptTag = '<script src="js/acquisition_cost_v189.js"></script>';

if (original.includes('acquisition_cost_v189.js')) {
  console.log('acquisition_cost_v189.js sudah terpasang di frontend/index.html.');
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
console.log('Berhasil memasang acquisition_cost_v189.js di frontend/index.html (backup: index.html.bak).');
