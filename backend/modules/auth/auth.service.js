const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const env = require('../../config/env');
const { AppError } = require('../../utils/response');
const authRepo = require('./auth.repository');
const { recordAudit } = require('../audit/audit.service');

async function login({ username, password, ipAddress, userAgent }) {
  if (!username || !password) {
    throw new AppError(400, 'ERR_VALIDATION_FAILED', 'Username dan password wajib diisi.');
  }
  const user = await authRepo.findUserByUsername(username.trim());
  if (!user || !user.is_active) {
    throw new AppError(401, 'ERR_UNAUTHORIZED', 'Username atau password tidak valid.');
  }

  if (user.locked_until && new Date(user.locked_until) > new Date()) {
    throw new AppError(423, 'ERR_ACCOUNT_LOCKED', 'Akun terkunci sementara karena percobaan login gagal berulang. Silakan coba 15 menit lagi.');
  }

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) {
    const nextAttempts = Number(user.failed_login_attempts || 0) + 1;
    const lockUntil = nextAttempts >= 5 ? new Date(Date.now() + 15 * 60 * 1000) : null;
    await authRepo.incrementFailedLogin(user.id, nextAttempts, lockUntil);
    throw new AppError(401, 'ERR_UNAUTHORIZED', 'Username atau password tidak valid.');
  }

  await authRepo.resetLoginSuccess(user.id);
  const { roles, permissions } = await authRepo.getUserRolesAndPermissions(user.id);
  const access = await authRepo.getUserModuleMenuAccess(user.id);

  const tokenPayload = {
    id: user.id,
    company_id: user.company_id,
    username: user.username,
    full_name: user.full_name,
    roles: roles.map((r) => r.code),
    permissions,
    module_access: access.modules,
    menu_access: access.menus,
  };

  const accessToken = jwt.sign(tokenPayload, env.jwt.accessSecret, { expiresIn: env.jwt.accessExpiresIn });
  const refreshToken = jwt.sign({ id: user.id, company_id: user.company_id }, env.jwt.refreshSecret, { expiresIn: env.jwt.refreshExpiresIn });
  const refreshHash = crypto.createHash('sha256').update(refreshToken).digest('hex');

  await authRepo.createSession({
    companyId: user.company_id,
    userId: user.id,
    refreshTokenHash: refreshHash,
    ipAddress,
    userAgent,
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  await recordAudit(null, {
    companyId: user.company_id,
    userId: user.id,
    module: 'auth',
    action: 'LOGIN',
    entityType: 'users',
    entityId: user.id,
    ipAddress,
    userAgent,
  });

  return {
    access_token: accessToken,
    refresh_token: refreshToken,
    user: {
      id: user.id,
      company_id: user.company_id,
      username: user.username,
      email: user.email,
      full_name: user.full_name,
      roles,
      permissions,
      module_access: access.modules,
      menu_access: access.menus,
    },
  };
}

async function getProfile(userId) {
  const user = await authRepo.findUserById(userId);
  if (!user) throw new AppError(404, 'ERR_NOT_FOUND', 'User tidak ditemukan.');
  const { roles, permissions } = await authRepo.getUserRolesAndPermissions(userId);
  const access = await authRepo.getUserModuleMenuAccess(userId);
  return { ...user, roles, permissions, module_access: access.modules, menu_access: access.menus };
}

async function logout(user) {
  await authRepo.revokeUserSessions(user.id);
  await recordAudit(null, {
    companyId: user.company_id,
    userId: user.id,
    module: 'auth',
    action: 'LOGOUT',
    entityType: 'users',
    entityId: user.id,
  });
}

module.exports = { login, getProfile, logout };
