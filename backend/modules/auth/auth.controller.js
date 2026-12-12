const { sendSuccess } = require('../../utils/response');
const authService = require('./auth.service');

async function login(req, res, next) {
  try {
    const result = await authService.login({
      username: req.body.username,
      password: req.body.password,
      ipAddress: req.ip,
      userAgent: req.headers['user-agent'] || null,
    });
    return sendSuccess(res, { message: 'Login berhasil', data: result });
  } catch (err) {
    return next(err);
  }
}

async function me(req, res, next) {
  try {
    const profile = await authService.getProfile(req.user.id);
    return sendSuccess(res, { message: 'Profil pengguna aktif', data: profile });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res, next) {
  try {
    await authService.logout(req.user);
    return sendSuccess(res, { message: 'Logout berhasil' });
  } catch (err) {
    return next(err);
  }
}

module.exports = { login, me, logout };
