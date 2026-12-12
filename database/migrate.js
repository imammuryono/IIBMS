const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const pool = require('../backend/config/database');

async function runMigrations() {
  const conn = await pool.getConnection();
  try {
    await conn.query(`
      CREATE TABLE IF NOT EXISTS schema_migrations (
        id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
        filename VARCHAR(150) NOT NULL UNIQUE,
        checksum VARCHAR(64) NOT NULL,
        executed_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
    `);

    const migDir = path.join(__dirname, 'migrations');
    const files = fs.readdirSync(migDir).filter(f => f.endsWith('.sql')).sort();

    for (const file of files) {
      const sql = fs.readFileSync(path.join(migDir, file), 'utf8');
      const checksum = crypto.createHash('sha256').update(sql).digest('hex');
      const [rows] = await conn.query('SELECT checksum FROM schema_migrations WHERE filename = ?', [file]);
      if (rows.length > 0) {
        if (rows[0].checksum !== checksum) {
          throw new Error(`Migration checksum mismatch for ${file}. Do not modify applied migrations.`);
        }
        console.log(`[SKIP] ${file}`);
        continue;
      }
      console.log(`[APPLY] ${file}`);
      await conn.query(sql);
      await conn.query('INSERT INTO schema_migrations (filename, checksum) VALUES (?, ?)', [file, checksum]);
    }
    console.log('All migrations completed successfully.');
  } finally {
    conn.release();
    await pool.end();
  }
}

runMigrations().catch(err => {
  console.error('Migration failed:', err.message);
  process.exit(1);
});
