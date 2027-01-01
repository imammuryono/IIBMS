/**
 * IIBMS Acquisition Cost Module v1.89 (Default Master Commissions + Per-Case Manual Override)
 *
 * Aturan Bisnis:
 * 1. Jika form Acquisition Cost di Tab 2. Insurance KOSONG ("" / null / undefined):
 *    -> Otomatis merujuk pada skema komisi di Master -> Commissions (master_commissions).
 * 2. Jika form Acquisition Cost DIISI (% atau nominal, termasuk 0 eksplisit):
 *    -> Menggunakan angka yang diisi user sebagai Manual Override khusus case tersebut.
 * 3. Isolasi ketat:
 *    -> Tidak tampil di Quotation Slip (Insurer/Client) maupun Placing Slip.
 *    -> Tidak mempengaruhi Total Premi, Total Premium Payable by Client, maupun Net Premium to Insurer.
 * 4. Report -> Monthly Production:
 *    -> Mengisi komponen biaya akuisisi / Agent Commission dan mengurangi Net Brokerage:
 *       Net Brokerage = Brokerage Amount - Acquisition Cost Amount.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.IIBMSAcquisitionCost = api;
    root.resolveAcquisitionCost = api.resolveAcquisitionCost;
    root.resolveCommissionSchemeRate = api.resolveCommissionSchemeRate;
    root.buildMonthlyProductionAcquisitionSummary = api.buildMonthlyProductionAcquisitionSummary;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  function round2(n) {
    const num = Number(n);
    if (!Number.isFinite(num)) return 0;
    return Math.round((num + Number.EPSILON) * 100) / 100;
  }

  function hasExplicitValue(val) {
    if (val === null || val === undefined) return false;
    if (typeof val === 'string') return val.trim() !== '';
    return Number.isFinite(Number(val));
  }

  function parseNumericInput(val) {
    if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
    const cleaned = String(val ?? '').replace(/,/g, '').trim();
    if (!cleaned) return 0;
    const parsed = Number(cleaned);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function resolveCommissionSchemeRate(commissionsList = [], context = {}) {
    const list = (Array.isArray(commissionsList) ? commissionsList : []).filter(
      (c) => c && c.is_active !== 0 && c.is_active !== '0' && c.is_active !== false
    );
    if (!list.length) return { scheme: null, pct: 0 };

    const marketingName = String(context.marketingName || context.marketing_name || '').trim().toLowerCase();
    const grossPremium = parseNumericInput(context.grossPremium ?? context.gross_premium ?? 0);
    const policyYear = Number(context.policyYear ?? context.policy_year ?? 1) || 1;

    const pickYearPct = (row) => {
      if (policyYear === 2) return parseNumericInput(row.year_2 ?? row.year_ii ?? row.year_1 ?? 0);
      if (policyYear >= 3) return parseNumericInput(row.year_3 ?? row.year_iii ?? row.year_1 ?? 0);
      return parseNumericInput(row.year_1 ?? row.year_i ?? 0);
    };

    const matchesRange = (row) => {
      const low = parseNumericInput(row.lower_range ?? 0);
      const high = parseNumericInput(row.upper_range ?? 0);
      if (high > 0) return grossPremium >= low && grossPremium <= high;
      return grossPremium >= low;
    };

    const byMarketing = marketingName
      ? list.filter((c) => String(c.marketing_name || '').trim().toLowerCase() === marketingName)
      : [];

    const pool = byMarketing.length ? byMarketing : list;
    const matched = pool.find(matchesRange) || pool[0] || null;
    if (!matched) return { scheme: null, pct: 0 };

    return {
      scheme: matched,
      pct: round2(pickYearPct(matched)),
    };
  }

  function resolveAcquisitionCost(options = {}) {
    const grossPremium = parseNumericInput(options.grossPremium ?? options.gross_premium ?? 0);
    const brokerageAmount = parseNumericInput(options.brokerageAmount ?? options.brokerage_amount ?? 0);
    const basis = options.basis === 'brokerage' ? 'brokerage' : 'gross_premium';
    const calcBase = basis === 'brokerage' ? brokerageAmount : grossPremium;

    const rawManualAmt = options.manualAmount ?? options.manual_acquisition_cost_amount;
    const rawManualPct = options.manualPct ?? options.manual_acquisition_cost_pct;

    const hasManualAmt = hasExplicitValue(rawManualAmt);
    const hasManualPct = hasExplicitValue(rawManualPct);

    let source = 'NONE';
    let isOverride = false;
    let pct = 0;
    let amount = 0;
    let scheme = options.commissionScheme || options.scheme || null;

    if (hasManualAmt) {
      source = 'MANUAL_OVERRIDE_AMOUNT';
      isOverride = true;
      amount = round2(Math.max(0, parseNumericInput(rawManualAmt)));
      pct = calcBase > 0 ? round2((amount / calcBase) * 100) : 0;
    } else if (hasManualPct) {
      source = 'MANUAL_OVERRIDE_PCT';
      isOverride = true;
      pct = round2(Math.max(0, parseNumericInput(rawManualPct)));
      amount = round2((calcBase * pct) / 100);
    } else {
      const resolved = scheme
        ? { scheme, pct: round2(parseNumericInput(scheme.acquisition_cost_pct ?? scheme.year_1 ?? 0)) }
        : resolveCommissionSchemeRate(options.commissionsList || options.commissions || [], {
            marketingName: options.marketingName || options.marketing_name,
            grossPremium,
            policyYear: options.policyYear || options.policy_year || 1,
          });

      scheme = resolved.scheme;
      pct = resolved.pct;
      if (scheme) {
        source = 'COMMISSION_SCHEME';
        amount = round2((calcBase * pct) / 100);
      }
    }

    const netBrokerage = round2(brokerageAmount - amount);

    return {
      source,
      is_override: isOverride,
      commission_scheme_id: scheme?.id ?? options.commission_scheme_id ?? null,
      commission_code: scheme?.comm_code ?? scheme?.code ?? options.commission_code ?? null,
      acquisition_cost_pct: pct,
      acquisition_cost_amount: amount,
      brokerage_amount: round2(brokerageAmount),
      net_brokerage: netBrokerage,
      exclude_from_slip: true,
      affects_client_payable: false,
      affects_insurer_payable: false,
    };
  }

  function buildMonthlyProductionAcquisitionSummary(closedRows = [], commissionsList = []) {
    const rows = Array.isArray(closedRows) ? closedRows : [];
    const enriched = rows.map((row) => {
      const pd = row.premium_details && typeof row.premium_details === 'object' ? row.premium_details : {};
      const grossPremium = parseNumericInput(pd.gross_premium ?? row.gross_premium ?? row.premium_amount ?? 0);
      const brokerageAmount = parseNumericInput(pd.brokerage_amount ?? row.brokerage_amount ?? 0);

      const isOverride = Boolean(
        pd.acquisition_cost_is_override ??
        row.acquisition_cost_is_override ??
        (hasExplicitValue(row.acquisition_cost_amount) && Number(row.acquisition_cost_amount) > 0)
      );

      const manualAmt = isOverride
        ? (pd.acquisition_cost_amount ?? row.acquisition_cost_amount)
        : (hasExplicitValue(pd.manual_acquisition_cost_amount) ? pd.manual_acquisition_cost_amount : null);

      const manualPct = isOverride && !hasExplicitValue(manualAmt)
        ? (pd.acquisition_cost_pct ?? row.acquisition_cost_pct)
        : (hasExplicitValue(pd.manual_acquisition_cost_pct) ? pd.manual_acquisition_cost_pct : null);

      const acq = resolveAcquisitionCost({
        grossPremium,
        brokerageAmount,
        manualAmount: manualAmt,
        manualPct,
        commissionsList,
        marketingName: row.marketing_name || pd.marketing_name,
        policyYear: row.policy_year || 1,
      });

      return {
        ...row,
        gross_premium: round2(grossPremium),
        brokerage_amount: acq.brokerage_amount,
        acquisition_cost_pct: acq.acquisition_cost_pct,
        acquisition_cost_amount: acq.acquisition_cost_amount,
        agent_commission: acq.acquisition_cost_amount,
        acquisition_cost_source: acq.source,
        acquisition_cost_is_override: acq.is_override,
        net_brokerage: acq.net_brokerage,
      };
    });

    const grandTotal = enriched.reduce(
      (acc, item) => {
        acc.gross_premium = round2(acc.gross_premium + item.gross_premium);
        acc.brokerage_amount = round2(acc.brokerage_amount + item.brokerage_amount);
        acc.acquisition_cost_amount = round2(acc.acquisition_cost_amount + item.acquisition_cost_amount);
        acc.net_brokerage = round2(acc.net_brokerage + item.net_brokerage);
        return acc;
      },
      { gross_premium: 0, brokerage_amount: 0, acquisition_cost_amount: 0, net_brokerage: 0 }
    );

    return { rows: enriched, grandTotal };
  }

  function mountAcquisitionCostInsuranceUI() {
    if (typeof document === 'undefined') return false;
    const brokeragePctEl = document.getElementById('insBrokeragePct');
    if (!brokeragePctEl) return false;
    if (document.getElementById('insAcqCostPct')) return true;

    const brokerageRow = brokeragePctEl.closest('.grid') || brokeragePctEl.parentElement?.parentElement;
    if (!brokerageRow || !brokerageRow.parentElement) return false;

    const wrapper = document.createElement('div');
    wrapper.id = 'insAcqCostRow';
    wrapper.className = 'grid grid-cols-1 md:grid-cols-2 gap-3 mt-3';
    wrapper.innerHTML = `
      <div>
        <label class="form-label" for="insAcqCostPct">Acquisition Cost (%) <span class="text-[11px] font-normal text-slate-400">(Optional Override)</span></label>
        <input type="text" id="insAcqCostPct" name="acquisition_cost_pct" inputmode="decimal" autocomplete="off"
               placeholder="Auto from Master Commissions"
               class="form-input text-right font-mono">
      </div>
      <div>
        <label class="form-label" for="insAcqCostAmt">Acquisition Cost Amount</label>
        <input type="text" id="insAcqCostAmt" name="acquisition_cost_amount" inputmode="decimal" autocomplete="off"
               placeholder="Auto / Manual Override"
               class="form-input text-right font-mono">
        <p id="insAcqCostSourceHint" class="text-[11px] text-slate-500 mt-1">
          Source: Master Commissions (leave blank for default scheme; does not appear on Slips or change Client/Insurer totals).
        </p>
      </div>
    `;

    brokerageRow.insertAdjacentElement('afterend', wrapper);
    return true;
  }

  if (typeof window !== 'undefined' && typeof MutationObserver !== 'undefined') {
    const startObserver = () => {
      mountAcquisitionCostInsuranceUI();
      const obs = new MutationObserver(() => mountAcquisitionCostInsuranceUI());
      if (document.body) {
        obs.observe(document.body, { childList: true, subtree: true });
      }
    };
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', startObserver);
    } else {
      startObserver();
    }
  }

  return {
    round2,
    hasExplicitValue,
    parseNumericInput,
    resolveCommissionSchemeRate,
    resolveAcquisitionCost,
    buildMonthlyProductionAcquisitionSummary,
    mountAcquisitionCostInsuranceUI,
  };
});
