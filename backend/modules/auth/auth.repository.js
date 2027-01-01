const pool = require('../../config/database');

async function findUserByUsername(username) {
  const [rows] = await pool.query(
    'SELECT * FROM users WHERE username = ? LIMIT 1',
    [username]
  );
  return rows[0] || null;
}

async function findUserById(id) {
  const [rows] = await pool.query(
    'SELECT id, company_id, username, email, full_name, is_active, last_login_at FROM users WHERE id = ? LIMIT 1',
    [id]
  );
  return rows[0] || null;
}

async function getUserRolesAndPermissions(userId) {
  const [roles] = await pool.query(
    `SELECT r.id, r.code, r.name
     FROM roles r
     JOIN user_roles ur ON ur.role_id = r.id
     WHERE ur.user_id = ? AND r.is_active = 1`,
    [userId]
  );
  const [perms] = await pool.query(
    `SELECT DISTINCT p.code
     FROM permissions p
     JOIN role_permissions rp ON rp.permission_id = p.id
     JOIN user_roles ur ON ur.role_id = rp.role_id
     WHERE ur.user_id = ?`,
    [userId]
  );
  return {
    roles: roles.map((r) => ({ id: r.id, code: r.code, name: r.name })),
    permissions: perms.map((p) => p.code),
  };
}

async function getUserModuleMenuAccess(userId) {
  const [modules] = await pool.query(
    'SELECT module_code FROM user_module_access WHERE user_id = ? AND is_active = 1',
    [userId]
  );
  const [menus] = await pool.query(
    'SELECT module_code, menu_code FROM user_menu_access WHERE user_id = ? AND is_active = 1',
    [userId]
  );
  return {
    modules: modules.map((row) => row.module_code),
    menus: menus.map((row) => `${row.module_code}:${row.menu_code}`),
  };
}

async function incrementFailedLogin(userId, attempts, lockUntil) {
  await pool.query(
    'UPDATE users SET failed_login_attempts = ?, locked_until = ? WHERE id = ?',
    [attempts, lockUntil, userId]
  );
}

async function resetLoginSuccess(userId) {
  await pool.query(
    'UPDATE users SET failed_login_attempts = 0, locked_until = NULL, last_login_at = NOW() WHERE id = ?',
    [userId]
  );
}

async function createSession({ companyId, userId, refreshTokenHash, ipAddress, userAgent, expiresAt }) {
  await pool.query(
    `INSERT INTO user_sessions (company_id, user_id, refresh_token_hash, ip_address, user_agent, expires_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [companyId, userId, refreshTokenHash, ipAddress, userAgent, expiresAt]
  );
}

async function revokeUserSessions(userId) {
  await pool.query(
    'UPDATE user_sessions SET revoked_at = NOW() WHERE user_id = ? AND revoked_at IS NULL',
    [userId]
  );
}

module.exports = {
  findUserByUsername,
  findUserById,
  getUserRolesAndPermissions,
  incrementFailedLogin,
  resetLoginSuccess,
  createSession,
  revokeUserSessions,
  getUserModuleMenuAccess,
};
