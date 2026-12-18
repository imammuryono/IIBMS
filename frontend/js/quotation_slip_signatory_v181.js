// Helper resolusi penandatangan 'Confirmed and Accepted by' untuk Quotation Slip to Insurer & Placing Slip
function resolveConfirmedAndAcceptedByName(options = {}) {
  const slipMode = String(options.slipMode || '').toUpperCase();
  const insuranceCompany = String(options.insuranceCompany || '').trim();
  const securityName = String(options.securityCompanyName || '').trim();

  const isTargetSlip =
    slipMode === 'INSURER' ||
    slipMode === 'QUOTATION_SLIP_TO_INSURER' ||
    slipMode === 'PLACING_SLIP' ||
    slipMode === 'INSURER_PLACING';

  if (isTargetSlip) {
    return insuranceCompany || securityName || 'Approved by Insurer';
  }
  return insuranceCompany || securityName || 'Approved by Insurer';
}

module.exports = { resolveConfirmedAndAcceptedByName };
