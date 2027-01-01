const { v4: uuidv4 } = require('uuid');

class AppError extends Error {
  constructor(statusCode, code, message, details = []) {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function sendSuccess(res, { statusCode = 200, message = 'OK', data = null, meta = {} }) {
  return res.status(statusCode).json({
    success: true,
    message,
    data,
    meta: { ...meta, request_id: res.locals.requestId || uuidv4() },
  });
}

function sendError(res, err) {
  console.error('[IIBMS_SEND_ERROR]', err);
  const statusCode = err.statusCode || 500;
  const code = err.code || 'ERR_INTERNAL_SERVER';
  const message = err.message || 'Terjadi kesalahan internal pada server.';
  return res.status(statusCode).json({
    success: false,
    error: {
      code,
      message,
      details: err.details || [],
    },
    meta: { request_id: res.locals.requestId || uuidv4() },
  });
}

module.exports = { AppError, sendSuccess, sendError };