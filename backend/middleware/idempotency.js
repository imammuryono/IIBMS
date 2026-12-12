const crypto = require('crypto');
const pool = require('../config/database');
const { AppError } = require('../utils/response');

function requireIdempotency() {
  return async (req, res, next) => {
    const key = req.headers['idempotency-key'];
    if (!key) {
      return next(new AppError(400, 'ERR_VALIDATION_FAILED', 'Header Idempotency-Key wajib disertakan pada transaksi ini.'));
    }
    const companyId = req.user?.company_id || 1;
    const reqHash = crypto.createHash('sha256').update(JSON.stringify(req.body || {})).digest('hex');

    try {
      const [rows] = await pool.query(
        'SELECT request_hash, response_status, response_body FROM idempotency_keys WHERE company_id = ? AND idempotency_key = ? AND endpoint = ?',
        [companyId, key, req.originalUrl]
      );
      if (rows.length > 0) {
        if (rows[0].request_hash !== reqHash) {
          return next(new AppError(409, 'ERR_IDEMPOTENCY_CONFLICT', 'Idempotency-Key sudah digunakan dengan payload berbeda.'));
        }
        return res.status(rows[0].response_status).json(rows[0].response_body);
      }
      res.locals.idempotency = { companyId, key, endpoint: req.originalUrl, reqHash };
      return next();
    } catch (err) {
      return next(err);
    }
  };
}

module.exports = { requireIdempotency };
