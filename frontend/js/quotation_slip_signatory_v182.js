// Modul resolusi penandatangan 'Confirmed and Accepted by' untuk Quotation Slip to Insurer & Placing Slip (v1.82)
function extractInsuranceCompanyName(input = {}) {
  const candidates = [
    input.insuranceCompany,
    input.insurance_company,
    input.insuranceCompanyName,
    input.insurance_company_name,
    input.insurerName,
    input.insurer_name,
    input.selectedInsurerName,
    input.companyName
  ];

  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      return val.trim();
    }
  }

  if (Array.isArray(input.insurers) && input.insurers.length > 0) {
    const first = input.insurers[0];
    if (first && typeof first === 'object') {
      const nested = first.insuranceCompany || first.insurance_company || first.insurer_name || first.name;
      if (typeof nested === 'string' && nested.trim()) {
        return nested.trim();
      }
    }
  }

  return '';
}

function getConfirmedAndAcceptedBySignatory(slipContext = {}) {
  const slipType = String(slipContext.slipType || slipContext.slipMode || '').toUpperCase();
  const companyFromTab = extractInsuranceCompanyName(slipContext);

  const isInsurerOrPlacing =
    slipType.includes('INSURER') ||
    slipType.includes('PLACING') ||
    slipType === 'QUOTATION_SLIP_TO_INSURER' ||
    slipType === 'PLACING_SLIP';

  if (isInsurerOrPlacing && companyFromTab) {
    return companyFromTab;
  }

  return companyFromTab || 'Approved by Insurer';
}

module.exports = {
  extractInsuranceCompanyName,
  getConfirmedAndAcceptedBySignatory
};
