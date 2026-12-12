const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { AppError } = require('../utils/response');

function authenticate(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return next(new AppError(401, 'ERR_UNAUTHORIZED', 'Token autentikasi tidak ditemukan.'));
  }
  try {
    const payload = jwt.verify(token, env.jwt.accessSecret);
    req.user = payload;
    return next();
  } catch (_err) {
    return next(new AppError(401, 'ERR_UNAUTHORIZED', 'Token tidak valid atau telah kedaluwarsa.'));
  }
}

module.exports = { authenticate };
