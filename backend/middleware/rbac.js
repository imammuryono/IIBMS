const { AppError } = require('../utils/response');

function requirePermission(permissionCode) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError(401, 'ERR_UNAUTHORIZED', 'Autentikasi diperlukan.'));
    }
    const perms = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    if (!perms.includes(permissionCode) && !perms.includes('*')) {
      return next(new AppError(403, 'ERR_FORBIDDEN', `Akses ditolak: membutuhkan izin '${permissionCode}'.`));
    }
    return next();
  };
}

function enforceMakerChecker(makerId, approverId) {
  if (Number(makerId) === Number(approverId)) {
    throw new AppError(
      403,
      'ERR_SELF_APPROVAL_FORBIDDEN',
      'Pembuat transaksi (Maker) tidak diperbolehkan menyetujui transaksinya sendiri.',
      [{ field: 'approver_id', issue: 'must_differ_from_created_by' }]
    );
  }
}

module.exports = { requirePermission, enforceMakerChecker };
