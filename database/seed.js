const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const pool = require('../backend/config/database');

async function runSeed() {
  const target = process.argv[2] || 'phase4';
  const seedMap = {
    master: 'master_seed.sql',
    phase4: 'phase4_underwriting_seed.sql',
  };
  const fileName = seedMap[target];
  if (!fileName) {
    console.error(`Unknown seed target: ${target}. Use 'master' or 'phase4'.`);
    process.exit(1);
  }
  const filePath = path.join(__dirname, 'seeds', fileName);
  const sql = fs.readFileSync(filePath, 'utf8');
  const conn = await pool.getConnection();
  try {
    console.log(`[SEED] Running ${fileName}...`);
    await conn.query(sql);

    if (target === 'phase4') {
      const freshHash = await bcrypt.hash('Admin@IIBMS2026!', 10);
      await conn.query(
        `UPDATE users
         SET password_hash = ?, failed_login_attempts = 0, locked_until = NULL, is_active = 1
         WHERE company_id = 1 AND username IN ('ceo', 'admin', 'uw_staff', 'uw_head')`,
        [freshHash]
      );
      console.log('[SEED] Default user credentials synchronized & unlocked.');
    }

    console.log(`[SEED] ${fileName} completed successfully.`);
  } finally {
    conn.release();
    await pool.end();
  }
}

runSeed().catch((err) => {
  console.error('Seed failed:', err.message);
  process.exit(1);
});
