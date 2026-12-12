const express = require('express');
const pool = require('../../config/database');
const { authenticate } = require('../../middleware/auth');
const { requirePermission } = require('../../middleware/rbac');
const { sendSuccess } = require('../../utils/response');

const router = express.Router();
router.use(authenticate);

router.get('/', requirePermission('audit.view'), async (req, res, next) => {
  try {
    const page = Math.max(Number(req.query.page) || 1, 1);
    const limit = Math.min(Math.max(Number(req.query.limit) || 25, 1), 100);
    const offset = (page - 1) * limit;
    const companyId = req.user.company_id;

    const [[{ total }]] = await pool.query('SELECT COUNT(*) AS total FROM audit_logs WHERE company_id = ?', [companyId]);
    const [rows] = await pool.query(
      `SELECT al.*, u.full_name AS user_name, u.username
       FROM audit_logs al
       LEFT JOIN users u ON u.id = al.user_id
       WHERE al.company_id = ?
       ORDER BY al.id DESC LIMIT ? OFFSET ?`,
      [companyId, limit, offset]
    );
    return sendSuccess(res, { message: 'Immutable audit trail', data: rows, meta: { page, limit, total } });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
