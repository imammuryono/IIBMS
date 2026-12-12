const { AppError } = require('./response');

function round2(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function round4(val) {
  const num = Number(val);
  if (!Number.isFinite(num)) return 0;
  return Math.round((num + Number.EPSILON) * 10000) / 10000;
}

function validateCoInsuranceShares(shares) {
  if (!Array.isArray(shares) || shares.length === 0) {
    throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Minimal harus ada 1 perusahaan asuransi pada placement.');
  }
  const seenInsurers = new Set();
  let totalShare = 0;
  let leaderCount = 0;

  for (const item of shares) {
    const insurerId = Number(item.insurer_id);
    const sharePct = round4(item.share_percentage);
    if (!insurerId || sharePct <= 0 || sharePct > 100) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Setiap insurer harus valid dan memiliki share_percentage antara 0.01% hingga 100%.');
    }
    if (seenInsurers.has(insurerId)) {
      throw new AppError(422, 'ERR_VALIDATION_FAILED', 'Perusahaan asuransi tidak boleh duplikat dalam satu placement.');
    }
    seenInsurers.add(insurerId);
    totalShare = round4(totalShare + sharePct);
    if (item.is_leader) leaderCount += 1;
  }

  if (Math.abs(totalShare - 100) > 0.0001) {
    throw new AppError(
      422,
      'ERR_VALIDATION_FAILED',
      `Total share koasuransi wajib tepat 100.00%. Total saat ini: ${totalShare.toFixed(2)}%.`,
      [{ field: 'shares', issue: 'total_share_must_equal_100', actual: totalShare }]
    );
  }

  if (shares.length > 1 && leaderCount !== 1) {
    throw new AppError(
      422,
      'ERR_VALIDATION_FAILED',
      'Placement koasuransi wajib memiliki tepat 1 Leader Insurer.'
    );
  }

  return totalShare;
}

module.exports = { round2, round4, validateCoInsuranceShares };
