/**
 * Helper Acquisition Cost (Biaya Akuisisi) untuk IIBMS v1.88
 * Aturan:
 * 1. Terkoneksi dengan skema komisi (Master -> Commissions).
 * 2. Tidak muncul di Quotation Slip (Insurer/Client) maupun Placing Slip.
 * 3. Tidak mempengaruhi Total Premi, Total Premium Payable by Client, maupun Net Premium to Insurer.
 * 4. Muncul di Report -> Monthly Production sebagai pengurang Net Brokerage:
 *    Net Brokerage = Brokerage Amount - Acquisition Cost
 */
function calculateAcquisitionCost(options = {}) {
  const grossPremium = Number(options.grossPremium ?? options.gross_premium ?? 0) || 0;
  const brokerageAmount = Number(options.brokerageAmount ?? options.brokerage_amount ?? 0) || 0;
  const scheme = options.commissionScheme || options.scheme || null;

  const explicitAmount = options.acquisitionCostAmount ?? options.acquisition_cost_amount;
  const explicitPct = options.acquisitionCostPct ?? options.acquisition_cost_pct;

  let pct = 0;
  if (explicitPct !== undefined && explicitPct !== null && String(explicitPct).trim() !== '') {
    pct = Number(explicitPct) || 0;
  } else if (scheme && scheme.acquisition_cost_pct !== undefined) {
    pct = Number(scheme.acquisition_cost_pct) || 0;
  }

  let amount = 0;
  if (explicitAmount !== undefined && explicitAmount !== null && String(explicitAmount).trim() !== '') {
    amount = Number(explicitAmount) || 0;
  } else if (scheme && scheme.acquisition_cost_amount !== undefined && Number(scheme.acquisition_cost_amount) > 0) {
    amount = Number(scheme.acquisition_cost_amount) || 0;
  } else {
    const base = options.basis === 'brokerage' ? brokerageAmount : grossPremium;
    amount = Number(((base * pct) / 100).toFixed(2));
  }

  const netBrokerage = Number((brokerageAmount - amount).toFixed(2));

  return {
    commission_scheme_id: scheme?.id ?? options.commission_scheme_id ?? null,
    commission_code: scheme?.code ?? options.commission_code ?? null,
    acquisition_cost_pct: pct,
    acquisition_cost_amount: amount,
    brokerage_amount: brokerageAmount,
    net_brokerage: netBrokerage,
    exclude_from_slip: true,
    affects_client_payable: false,
    affects_insurer_payable: false,
  };
}

function buildMonthlyProductionWithAcquisition(rows = []) {
  const list = Array.isArray(rows) ? rows : [];
  return list.map((row) => {
    const grossPremium = Number(row.gross_premium ?? row.premium_amount ?? 0) || 0;
    const brokerageAmount = Number(row.brokerage_amount ?? 0) || 0;
    const acquisitionCost = Number(row.acquisition_cost_amount ?? row.acquisition_cost ?? 0) || 0;
    const netBrokerage = Number((brokerageAmount - acquisitionCost).toFixed(2));
    return {
      ...row,
      gross_premium: grossPremium,
      brokerage_amount: brokerageAmount,
      acquisition_cost_amount: acquisitionCost,
      net_brokerage: netBrokerage,
    };
  });
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    calculateAcquisitionCost,
    buildMonthlyProductionWithAcquisition,
  };
}
