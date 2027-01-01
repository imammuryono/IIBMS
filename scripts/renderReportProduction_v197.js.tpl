async function renderReportProduction(container) {
  const [dashboardRes, closedRes, lookupsRes] = await Promise.all([
    apiRequest('/underwriting/dashboard').catch(() => ({ data: {} })),
    apiRequest('/master/quotation-records?page=1&limit=100&status_filter=CLOSED&_ts=' + Date.now(), { cache: 'no-store' }).catch(() => ({ data: [] })),
    (Array.isArray(lookups?.customers) ? Promise.resolve({ data: lookups }) : apiRequest('/master/lookups').catch(() => ({ data: {} }))),
  ]);
  const data = dashboardRes.data || {};
  const closedRecords = (closedRes.data || []).filter((rec) =>
    String(rec.status || '').toLowerCase() === 'closed'
    && String(rec.closing_status || '').toLowerCase() === 'closed'
  );
  if (lookupsRes?.data?.customers) {
    lookups = { ...lookups, ...lookupsRes.data };
  }

  const isMonthlyReport = activeView === 'report_production';

  const formatDatePart = (value) => value ? String(value).slice(0, 10) : '-';
  const resolveGrossPremium = (rec) => Number(
    rec.premium_details?.gross_premium ?? rec.premium_amount ?? 0
  );
  const resolveTsi = (rec) => Number(rec.tsi_amount ?? rec.premium_details?.sum_insured ?? 0);
  const resolveBrokerage = (rec) => {
    const gross = resolveGrossPremium(rec);
    const pct = Number(rec.premium_details?.brokerage_pct ?? 0);
    return gross * pct / 100;
  };
  const resolvePph = (rec) => {
    const gross = resolveGrossPremium(rec);
    const pct = Number(rec.premium_details?.pph_pct ?? 2);
    return gross * pct / 100;
  };
  const resolveDiscount = (rec) => {
    const gross = resolveGrossPremium(rec);
    const pd = rec.premium_details || {};
    if (pd.discount_amount !== undefined && pd.discount_amount !== null) return Number(pd.discount_amount || 0);
    return gross * Number(pd.discount_pct ?? 0) / 100;
  };
  const resolvePpn = (rec) => {
    const gross = resolveGrossPremium(rec);
    const pct = Number(rec.premium_details?.ppn_pct ?? 2.2);
    return gross * pct / 100;
  };
  const resolveAgentCommission = (rec) => {
    const pd = rec.premium_details || {};
    return Number(pd.agent_commission ?? pd.agent_commission_amount ?? rec.agent_commission ?? 0);
  };
  const resolveNetBrokerage = (rec) =>
    resolveBrokerage(rec) - resolvePph(rec) - resolveAgentCommission(rec);
  const resolveClientName = (rec) => {
    const base = String(rec.client_name || '-').trim() || '-';
    const qq = String(rec.client_qq || '').trim();
    return qq && qq !== '-' ? `${base} QQ ${qq}` : base;
  };
  const resolveMarketingName = (rec) => {
    const found = (lookups.customers || []).find((c) =>
      String(c.id) === String(rec.marketing_id)
    );
    return found?.name || '-';
  };
  const resolveAgentName = (rec) => {
    const found = (lookups.customers || []).find((c) =>
      String(c.id) === String(rec.agent_id)
      && String(c.category || '').toLowerCase() === 'agent'
    );
    return found?.name || '-';
  };

  const years = Array.from(new Set(closedRecords.map((rec) =>
    String(rec.effective_date || rec.closed_at || rec.inception_date || '').slice(0, 4)
  ).filter((year) => /^\d{4}$/.test(year)))).sort((a, b) => b.localeCompare(a));
  const currentYear = new Date().getFullYear().toString();
  if (!years.includes(currentYear)) years.unshift(currentYear);
  const reportYear = document.getElementById('reportProductionYear')?.value || currentYear;
  const marketingOptions = Array.from(new Set(closedRecords.map(resolveMarketingName).filter((name) => name && name !== '-'))).sort();
  const agentOptions = Array.from(new Set(closedRecords.map(resolveAgentName).filter((name) => name && name !== '-'))).sort();
  const reportMarketing = document.getElementById('reportProductionMarketing')?.value || '';
  const reportAgent = document.getElementById('reportProductionAgent')?.value || '';
  const reportRenewal = document.getElementById('reportProductionRenewal')?.value || '';
  const reportSourceMonth = document.getElementById('reportSourceMonth')?.value || '';
  const reportSourceChartMetric = document.getElementById('reportSourceChartMetric')?.value || 'premium';
  let yearRecords = closedRecords.filter((rec) =>
    String(rec.effective_date || rec.closed_at || rec.inception_date || '').startsWith(reportYear)
  );
  const applyReportFilters = (records) => {
    let filtered = records;
    if (reportMarketing) {
      filtered = filtered.filter((rec) => resolveMarketingName(rec) === reportMarketing);
    }
    if (reportAgent) {
      filtered = filtered.filter((rec) => resolveAgentName(rec) === reportAgent);
    }
    if (reportRenewal === 'Renewal') {
      filtered = filtered.filter((rec) => /^\d{2}$/.test(String(rec.endors || '').trim()) && Number(String(rec.endors).trim()) >= 1);
    } else if (reportRenewal === 'New Business') {
      filtered = filtered.filter((rec) => String(rec.endors || '').trim() === '' || String(rec.endors || '').trim() === '00');
    }
    return filtered;
  };
  yearRecords = applyReportFilters(yearRecords);
  const previousYear = Number(reportYear) - 1;
  let previousYearRecords = closedRecords.filter((rec) =>
    String(rec.effective_date || rec.closed_at || rec.inception_date || '').startsWith(String(previousYear))
  );
  previousYearRecords = applyReportFilters(previousYearRecords);
  const formatAchievementPercent = (current, previous) =>
    previous > 0 ? `${((current / previous) * 100).toFixed(2)}%` : 'N/A';
  const formatComparisonCells = (current, previous, currencyCode = 'IDR') => `
    <td class="py-2.5 px-2 text-right font-mono whitespace-nowrap border-l border-gray-200">${formatCurrency(current, currencyCode)}</td>
    <td class="py-2.5 px-2 text-right font-mono whitespace-nowrap">${formatCurrency(previous, currencyCode)}</td>
    <td class="py-2.5 px-2 text-right font-mono whitespace-nowrap border-r border-gray-200">${formatAchievementPercent(current, previous)}</td>
  `;
  const formatComparison = (current, previous, currencyCode = 'IDR') =>
    `<span>${formatCurrency(current, currencyCode)}</span><span class="text-slate-400 mx-1">:</span><span>${formatCurrency(previous, currencyCode)}</span>`;

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monthlyRows = months.map((month, monthIndex) => {
    const rows = yearRecords.filter((rec) => {
      const dateText = String(rec.effective_date || rec.closed_at || rec.inception_date || '');
      return dateText && Number(dateText.slice(5, 7)) === monthIndex + 1;
    });
    const previousRows = previousYearRecords.filter((rec) => {
      const dateText = String(rec.effective_date || rec.closed_at || rec.inception_date || '');
      return dateText && Number(dateText.slice(5, 7)) === monthIndex + 1;
    });
    return {
      month,
      count: rows.length,
      premium: rows.reduce((sum, rec) => sum + resolveGrossPremium(rec), 0),
      brokerage: rows.reduce((sum, rec) => sum + resolveBrokerage(rec), 0),
      discount: rows.reduce((sum, rec) => sum + resolveDiscount(rec), 0),
      pph: rows.reduce((sum, rec) => sum + resolvePph(rec), 0),
      ppn: rows.reduce((sum, rec) => sum + resolvePpn(rec), 0),
      agentCommission: rows.reduce((sum, rec) => sum + resolveAgentCommission(rec), 0),
      netBrokerage: rows.reduce((sum, rec) => sum + resolveNetBrokerage(rec), 0),
      previous: {
        count: previousRows.length,
        premium: previousRows.reduce((sum, rec) => sum + resolveGrossPremium(rec), 0),
        brokerage: previousRows.reduce((sum, rec) => sum + resolveBrokerage(rec), 0),
        discount: previousRows.reduce((sum, rec) => sum + resolveDiscount(rec), 0),
        pph: previousRows.reduce((sum, rec) => sum + resolvePph(rec), 0),
        ppn: previousRows.reduce((sum, rec) => sum + resolvePpn(rec), 0),
        agentCommission: previousRows.reduce((sum, rec) => sum + resolveAgentCommission(rec), 0),
        netBrokerage: previousRows.reduce((sum, rec) => sum + resolveNetBrokerage(rec), 0),
      },
    };
  });
  const grandTotal = monthlyRows.reduce((acc, row) => ({
    count: acc.count + row.count,
    premium: acc.premium + row.premium,
    brokerage: acc.brokerage + row.brokerage,
    discount: acc.discount + row.discount,
    pph: acc.pph + row.pph,
    ppn: acc.ppn + row.ppn,
    agentCommission: acc.agentCommission + row.agentCommission,
    netBrokerage: acc.netBrokerage + row.netBrokerage,
  }), { count: 0, premium: 0, brokerage: 0, discount: 0, pph: 0, ppn: 0, agentCommission: 0, netBrokerage: 0 });
  const previousGrandTotal = {
    count: previousYearRecords.length,
    premium: previousYearRecords.reduce((sum, rec) => sum + resolveGrossPremium(rec), 0),
    brokerage: previousYearRecords.reduce((sum, rec) => sum + resolveBrokerage(rec), 0),
    discount: previousYearRecords.reduce((sum, rec) => sum + resolveDiscount(rec), 0),
    pph: previousYearRecords.reduce((sum, rec) => sum + resolvePph(rec), 0),
    ppn: previousYearRecords.reduce((sum, rec) => sum + resolvePpn(rec), 0),
    agentCommission: previousYearRecords.reduce((sum, rec) => sum + resolveAgentCommission(rec), 0),
    netBrokerage: previousYearRecords.reduce((sum, rec) => sum + resolveNetBrokerage(rec), 0),
  };
  const closedPolicyPortfolioPageSize = 10;
  const closedPolicyPortfolioTotalPages = Math.max(1, Math.ceil(yearRecords.length / closedPolicyPortfolioPageSize));
  closedPolicyPortfolioPage = Math.min(closedPolicyPortfolioPage, closedPolicyPortfolioTotalPages);
  const closedPolicyPortfolioPageRows = yearRecords.slice(
    (closedPolicyPortfolioPage - 1) * closedPolicyPortfolioPageSize,
    closedPolicyPortfolioPage * closedPolicyPortfolioPageSize
  );

  const isYtdProduction = activeView === 'report_ytd_production';
  const isSourceBusiness = activeView === 'report_source_business';
  const usePolishedClosedTable = isMonthlyReport || isYtdProduction;
  const reportHeaderTitle = isMonthlyReport
    ? 'Monthly Report'
    : (isYtdProduction
      ? 'Year To date Production'
      : (isSourceBusiness ? 'Production Summary by Source Business' : 'Production &amp; Portfolio Summary Report'));
  const monthlyTableTitle = isMonthlyReport
    ? 'Monthly Report'
    : (isYtdProduction
      ? 'Monthly Closed Policy Production To date'
      : (isSourceBusiness ? 'Monthly Closed Policy Production by Source' : 'Monthly Closed Policy Production'));
  const closedTableTitle = usePolishedClosedTable ? 'Monthly Closed Policy' : 'Closed Policy Portfolio';
  const bottomSectionTitle = isSourceBusiness ? 'Chart of Source of Business' : closedTableTitle;

  const getRecordMonthNumber = (rec) => {
    const dateText = String(rec.effective_date || rec.closed_at || rec.inception_date || '');
    const m = Number(dateText.slice(5, 7));
    return Number.isFinite(m) && m >= 1 && m <= 12 ? m : 0;
  };
  const selectedSourceMonthNum = reportSourceMonth ? Number(reportSourceMonth) : 0;
  const selectedSourceMonthLabel = selectedSourceMonthNum >= 1 && selectedSourceMonthNum <= 12
    ? months[selectedSourceMonthNum - 1]
    : 'All Months';

  const sourceYearRecords = selectedSourceMonthNum
    ? yearRecords.filter((rec) => getRecordMonthNumber(rec) === selectedSourceMonthNum)
    : yearRecords;
  const sourcePreviousYearRecords = selectedSourceMonthNum
    ? previousYearRecords.filter((rec) => getRecordMonthNumber(rec) === selectedSourceMonthNum)
    : previousYearRecords;

  const sourceYtdYearRecords = selectedSourceMonthNum
    ? yearRecords.filter((rec) => {
        const m = getRecordMonthNumber(rec);
        return m >= 1 && m <= selectedSourceMonthNum;
      })
    : yearRecords;
  const sourceYtdPreviousYearRecords = selectedSourceMonthNum
    ? previousYearRecords.filter((rec) => {
        const m = getRecordMonthNumber(rec);
        return m >= 1 && m <= selectedSourceMonthNum;
      })
    : previousYearRecords;

  const sourceGroupMap = new Map();
  const ensureSourceBucket = (marketing, agent) => {
    const key = `${marketing}|||${agent}`;
    if (!sourceGroupMap.has(key)) {
      sourceGroupMap.set(key, {
        marketing,
        agent,
        count: 0,
        premium: 0,
        brokerage: 0,
        discount: 0,
        pph: 0,
        ppn: 0,
        agentCommission: 0,
        netBrokerage: 0,
        previous: {
          count: 0,
          premium: 0,
          brokerage: 0,
          discount: 0,
          pph: 0,
          ppn: 0,
          agentCommission: 0,
          netBrokerage: 0,
        },
      });
    }
    return sourceGroupMap.get(key);
  };
  sourceYearRecords.forEach((rec) => {
    const bucket = ensureSourceBucket(resolveMarketingName(rec), resolveAgentName(rec));
    bucket.count += 1;
    bucket.premium += resolveGrossPremium(rec);
    bucket.brokerage += resolveBrokerage(rec);
    bucket.discount += resolveDiscount(rec);
    bucket.pph += resolvePph(rec);
    bucket.ppn += resolvePpn(rec);
    bucket.agentCommission += resolveAgentCommission(rec);
    bucket.netBrokerage += resolveNetBrokerage(rec);
  });
  sourcePreviousYearRecords.forEach((rec) => {
    const bucket = ensureSourceBucket(resolveMarketingName(rec), resolveAgentName(rec));
    bucket.previous.count += 1;
    bucket.previous.premium += resolveGrossPremium(rec);
    bucket.previous.brokerage += resolveBrokerage(rec);
    bucket.previous.discount += resolveDiscount(rec);
    bucket.previous.pph += resolvePph(rec);
    bucket.previous.ppn += resolvePpn(rec);
    bucket.previous.agentCommission += resolveAgentCommission(rec);
    bucket.previous.netBrokerage += resolveNetBrokerage(rec);
  });
  const sourceBusinessRows = Array.from(sourceGroupMap.values()).sort((a, b) =>
    a.marketing.localeCompare(b.marketing) || a.agent.localeCompare(b.agent)
  );
  const sourceGrandTotal = sourceBusinessRows.reduce((acc, row) => ({
    count: acc.count + row.count,
    premium: acc.premium + row.premium,
    brokerage: acc.brokerage + row.brokerage,
    discount: acc.discount + row.discount,
    pph: acc.pph + row.pph,
    ppn: acc.ppn + row.ppn,
    agentCommission: acc.agentCommission + row.agentCommission,
    netBrokerage: acc.netBrokerage + row.netBrokerage,
  }), { count: 0, premium: 0, brokerage: 0, discount: 0, pph: 0, ppn: 0, agentCommission: 0, netBrokerage: 0 });
  const sourcePreviousGrandTotal = sourceBusinessRows.reduce((acc, row) => ({
    count: acc.count + row.previous.count,
    premium: acc.premium + row.previous.premium,
    brokerage: acc.brokerage + row.previous.brokerage,
    discount: acc.discount + row.previous.discount,
    pph: acc.pph + row.previous.pph,
    ppn: acc.ppn + row.previous.ppn,
    agentCommission: acc.agentCommission + row.previous.agentCommission,
    netBrokerage: acc.netBrokerage + row.previous.netBrokerage,
  }), { count: 0, premium: 0, brokerage: 0, discount: 0, pph: 0, ppn: 0, agentCommission: 0, netBrokerage: 0 });

  const isSourceNetBrokerageMetric = reportSourceChartMetric === 'net_brokerage';
  const sourceChartMetricLabel = isSourceNetBrokerageMetric ? 'Net Brokerage' : 'Premium';
  const resolveSourceChartMetricValue = (rec) =>
    isSourceNetBrokerageMetric ? resolveNetBrokerage(rec) : resolveGrossPremium(rec);
  const sourceYtdPeriodLabel = selectedSourceMonthNum
    ? `YTD Jan–${selectedSourceMonthLabel}`
    : 'Year to Date';

  const sourcePieColors = ['#2563eb', '#059669', '#7c3aed', '#d97706', '#dc2626', '#0891b2', '#4f46e5', '#65a30d', '#db2777', '#0f766e'];
  const buildSourcePieChart = (currentRecords, prevRecords, resolver, emptyLabel) => {
    const map = new Map();
    const ensureEntry = (label) => {
      if (!map.has(label)) {
        map.set(label, { name: label, count: 0, previousCount: 0, value: 0, previousValue: 0 });
      }
      return map.get(label);
    };
    currentRecords.forEach((rec) => {
      const rawName = resolver(rec);
      const label = rawName && rawName !== '-' ? rawName : emptyLabel;
      const cur = ensureEntry(label);
      cur.count += 1;
      cur.value += resolveSourceChartMetricValue(rec);
    });
    prevRecords.forEach((rec) => {
      const rawName = resolver(rec);
      const label = rawName && rawName !== '-' ? rawName : emptyLabel;
      const cur = ensureEntry(label);
      cur.previousCount += 1;
      cur.previousValue += resolveSourceChartMetricValue(rec);
    });
    const items = Array.from(map.values()).sort((a, b) =>
      b.value - a.value || b.previousValue - a.previousValue || b.count - a.count || a.name.localeCompare(b.name)
    );
    const totalValue = items.reduce((sum, item) => sum + item.value, 0);
    const totalPreviousValue = items.reduce((sum, item) => sum + item.previousValue, 0);
    const totalPositiveWeight = items.reduce((sum, item) => sum + Math.max(0, item.value), 0);
    const totalCount = items.reduce((sum, item) => sum + item.count, 0);
    const useCountFallback = totalPositiveWeight <= 0 && totalCount > 0;
    const totalBase = useCountFallback ? totalCount : totalPositiveWeight;
    let offset = 0;
    const stops = items.map((item, idx) => {
      const weight = useCountFallback ? item.count : Math.max(0, item.value);
      const start = offset;
      offset += totalBase > 0 ? (weight / totalBase) * 100 : 0;
      return `${sourcePieColors[idx % sourcePieColors.length]} ${start}% ${offset}%`;
    });
    return {
      totalValue,
      totalPreviousValue,
      totalCount,
      gradient: totalBase > 0 ? `conic-gradient(${stops.join(', ')})` : 'conic-gradient(#e2e8f0 0% 100%)',
      items: items.map((item, idx) => {
        const weight = useCountFallback ? item.count : Math.max(0, item.value);
        return {
          ...item,
          pct: totalBase > 0 ? ((weight / totalBase) * 100).toFixed(1) : '0.0',
          color: sourcePieColors[idx % sourcePieColors.length],
        };
      }),
    };
  };
  const marketingSourcePie = buildSourcePieChart(sourceYtdYearRecords, sourceYtdPreviousYearRecords, resolveMarketingName, 'Unassigned Marketing');
  const agentSourcePie = buildSourcePieChart(sourceYtdYearRecords, sourceYtdPreviousYearRecords, resolveAgentName, 'Direct (No Agent)');

  const sourceBusinessSummaryTableHtml = `
        <div class="table-responsive overflow-x-auto border border-slate-200 rounded-lg">
          <table class="min-w-[2760px] w-full divide-y divide-gray-200 text-[11px]">
            <thead class="bg-gray-50">
              <tr>
                <th rowspan="2" class="py-2 px-3 text-left font-bold text-slate-700 uppercase border-r border-gray-300 min-w-[170px]">Marketing</th>
                <th rowspan="2" class="py-2 px-3 text-left font-bold text-slate-700 uppercase border-r border-gray-300 min-w-[170px]">Agent</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">Premium</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">Brokerage</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">Discount</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">PPh 2%</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">PPN 2.2%</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">Agent Commission</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-l border-gray-300">Net Brokerage</th>
              </tr>
              <tr>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 bg-white">
              ${sourceBusinessRows.length === 0 ? `
                <tr><td colspan="23" class="py-6 text-center text-gray-400">No closed policies found for ${reportYear} or ${previousYear}.</td></tr>
              ` : sourceBusinessRows.map((row) => `
                <tr class="odd:bg-white even:bg-slate-50/60 hover:bg-blue-50/40 transition-colors">
                  <td class="py-2.5 px-3 font-semibold text-slate-800 border-r border-gray-200 align-top whitespace-normal break-words">${escapeHtml(row.marketing)}</td>
                  <td class="py-2.5 px-3 font-medium text-slate-700 border-r border-gray-200 align-top whitespace-normal break-words">${escapeHtml(row.agent)}</td>
                  ${formatComparisonCells(row.premium, row.previous.premium)}
                  ${formatComparisonCells(row.brokerage, row.previous.brokerage)}
                  ${formatComparisonCells(row.discount, row.previous.discount)}
                  ${formatComparisonCells(row.pph, row.previous.pph)}
                  ${formatComparisonCells(row.ppn, row.previous.ppn)}
                  ${formatComparisonCells(row.agentCommission, row.previous.agentCommission)}
                  ${formatComparisonCells(row.netBrokerage, row.previous.netBrokerage)}
                </tr>
              `).join('')}
              <tr class="bg-slate-100 font-bold">
                <td colspan="2" class="py-3 px-3 border-r border-gray-300">Grand Total${selectedSourceMonthNum ? ` (${selectedSourceMonthLabel})` : ''}</td>
                ${formatComparisonCells(sourceGrandTotal.premium, sourcePreviousGrandTotal.premium)}
                ${formatComparisonCells(sourceGrandTotal.brokerage, sourcePreviousGrandTotal.brokerage)}
                ${formatComparisonCells(sourceGrandTotal.discount, sourcePreviousGrandTotal.discount)}
                ${formatComparisonCells(sourceGrandTotal.pph, sourcePreviousGrandTotal.pph)}
                ${formatComparisonCells(sourceGrandTotal.ppn, sourcePreviousGrandTotal.ppn)}
                ${formatComparisonCells(sourceGrandTotal.agentCommission, sourcePreviousGrandTotal.agentCommission)}
                ${formatComparisonCells(sourceGrandTotal.netBrokerage, sourcePreviousGrandTotal.netBrokerage)}
              </tr>
            </tbody>
          </table>
        </div>
  `;

  const sourceBusinessChartsHtml = `
        <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div class="bg-slate-50 rounded-xl border border-slate-200 p-5">
            <div class="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h4 class="text-sm font-bold text-slate-800"><i class="fas fa-user-tie text-blue-600 mr-1.5"></i>Marketing Production Chart (${sourceChartMetricLabel})</h4>
                <p class="text-[11px] text-slate-500">${sourceYtdPeriodLabel} ${sourceChartMetricLabel} distribution by Marketing (${reportYear} : ${previousYear})</p>
              </div>
              <div class="text-right">
                <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">YTD (${reportYear} : ${previousYear})</div>
                <div class="px-2.5 py-1 rounded-md bg-blue-50 border border-blue-100 text-[11px] font-mono font-semibold text-blue-900">
                  ${formatComparison(marketingSourcePie.totalValue, marketingSourcePie.totalPreviousValue)}
                  <span class="ml-1.5 text-blue-700">(${formatAchievementPercent(marketingSourcePie.totalValue, marketingSourcePie.totalPreviousValue)})</span>
                </div>
              </div>
            </div>
            ${marketingSourcePie.items.length === 0 ? `
              <div class="h-44 flex items-center justify-center text-xs text-slate-400">No closed marketing production data for ${reportYear} or ${previousYear}.</div>
            ` : `
              <div class="flex flex-col sm:flex-row items-center gap-6">
                <div class="w-40 h-40 rounded-full shadow-sm shrink-0 border border-white" role="img" aria-label="Marketing Production Pie Chart" style="background: ${marketingSourcePie.gradient}"></div>
                <div class="w-full space-y-2">
                  ${marketingSourcePie.items.map((item) => `
                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs bg-white px-3 py-2 rounded-lg border border-slate-100">
                      <span class="flex items-center gap-2 min-w-0">
                        <span class="w-3 h-3 rounded-sm shrink-0" style="background:${item.color}"></span>
                        <span class="truncate font-medium text-slate-700" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
                        <span class="text-[11px] font-semibold text-slate-500">${item.pct}% (${item.count})</span>
                      </span>
                      <span class="text-right font-mono text-[11px] tabular-nums whitespace-nowrap text-blue-900">
                        ${formatComparison(item.value, item.previousValue)}
                        <span class="text-slate-500 ml-1">(${formatAchievementPercent(item.value, item.previousValue)})</span>
                      </span>
                    </div>
                  `).join('')}
                </div>
              </div>
            `}
          </div>

          <div class="bg-slate-50 rounded-xl border border-slate-200 p-5">
            <div class="flex flex-wrap items-start justify-between gap-2 mb-3">
              <div>
                <h4 class="text-sm font-bold text-slate-800"><i class="fas fa-handshake text-emerald-600 mr-1.5"></i>Agent Production Chart (${sourceChartMetricLabel})</h4>
                <p class="text-[11px] text-slate-500">${sourceYtdPeriodLabel} ${sourceChartMetricLabel} distribution by Agent (${reportYear} : ${previousYear})</p>
              </div>
              <div class="text-right">
                <div class="text-[10px] font-semibold uppercase tracking-wide text-slate-500">YTD (${reportYear} : ${previousYear})</div>
                <div class="px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-100 text-[11px] font-mono font-semibold text-emerald-900">
                  ${formatComparison(agentSourcePie.totalValue, agentSourcePie.totalPreviousValue)}
                  <span class="ml-1.5 text-emerald-700">(${formatAchievementPercent(agentSourcePie.totalValue, agentSourcePie.totalPreviousValue)})</span>
                </div>
              </div>
            </div>
            ${agentSourcePie.items.length === 0 ? `
              <div class="h-44 flex items-center justify-center text-xs text-slate-400">No closed agent production data for ${reportYear} or ${previousYear}.</div>
            ` : `
              <div class="flex flex-col sm:flex-row items-center gap-6">
                <div class="w-40 h-40 rounded-full shadow-sm shrink-0 border border-white" role="img" aria-label="Agent Production Pie Chart" style="background: ${agentSourcePie.gradient}"></div>
                <div class="w-full space-y-2">
                  ${agentSourcePie.items.map((item) => `
                    <div class="flex flex-wrap items-center justify-between gap-2 text-xs bg-white px-3 py-2 rounded-lg border border-slate-100">
                      <span class="flex items-center gap-2 min-w-0">
                        <span class="w-3 h-3 rounded-sm shrink-0" style="background:${item.color}"></span>
                        <span class="truncate font-medium text-slate-700" title="${escapeHtml(item.name)}">${escapeHtml(item.name)}</span>
                        <span class="text-[11px] font-semibold text-slate-500">${item.pct}% (${item.count})</span>
                      </span>
                      <span class="text-right font-mono text-[11px] tabular-nums whitespace-nowrap text-emerald-900">
                        ${formatComparison(item.value, item.previousValue)}
                        <span class="text-slate-500 ml-1">(${formatAchievementPercent(item.value, item.previousValue)})</span>
                      </span>
                    </div>
                  `).join('')}
                </div>
              </div>
            `}
          </div>
        </div>
  `;

  const monthlySummaryTableHtml = isMonthlyReport ? `
        <div class="table-responsive border rounded-lg">
          <table class="min-w-full divide-y divide-gray-200 text-xs">
            <thead class="bg-gray-50">
              <tr>
                <th class="py-2.5 px-3 text-left font-bold text-slate-700 uppercase">Month</th>
                <th class="py-2.5 px-3 text-right font-bold text-slate-700 uppercase whitespace-nowrap">Premium</th>
                <th class="py-2.5 px-3 text-right font-bold text-slate-700 uppercase whitespace-nowrap">Brokerage</th>
                <th class="py-2.5 px-3 text-right font-bold text-slate-700 uppercase whitespace-nowrap">Discount</th>
                <th class="py-2.5 px-3 text-right font-bold text-slate-700 uppercase whitespace-nowrap">PPh 2%</th>
                <th class="py-2.5 px-3 text-right font-bold text-slate-700 uppercase whitespace-nowrap">PPN 2.2%</th>
                <th class="py-2.5 px-3 text-right font-bold text-slate-700 uppercase whitespace-nowrap">Agent Commission</th>
                <th class="py-2.5 px-3 text-right font-bold text-slate-700 uppercase whitespace-nowrap">Net Brokerage</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 bg-white">
              ${monthlyRows.map((row) => `
                <tr class="hover:bg-slate-50">
                  <td class="py-2.5 px-3 font-semibold">${row.month}</td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(row.premium)}</td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(row.brokerage)}</td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(row.discount)}</td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(row.pph)}</td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(row.ppn)}</td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(row.agentCommission)}</td>
                  <td class="py-2.5 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(row.netBrokerage)}</td>
                </tr>
              `).join('')}
              <tr class="bg-slate-100 font-bold">
                <td class="py-3 px-3">Grand Total</td>
                <td class="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(grandTotal.premium)}</td>
                <td class="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(grandTotal.brokerage)}</td>
                <td class="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(grandTotal.discount)}</td>
                <td class="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(grandTotal.pph)}</td>
                <td class="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(grandTotal.ppn)}</td>
                <td class="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(grandTotal.agentCommission)}</td>
                <td class="py-3 px-3 text-right font-mono tabular-nums whitespace-nowrap">${formatCurrency(grandTotal.netBrokerage)}</td>
              </tr>
            </tbody>
          </table>
        </div>
  ` : `
        <div class="table-responsive border rounded-lg">
          <table class="min-w-[2600px] divide-y divide-gray-200 text-[11px]">
            <thead class="bg-gray-50">
              <tr>
                <th rowspan="2" class="py-2 px-3 text-left font-bold text-slate-700 uppercase border-r border-gray-300">Month</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">Premium</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">Brokerage</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">Discount</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">PPh 2%</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">PPN 2.2%</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-x border-gray-300">Agent Commission</th>
                <th colspan="3" class="py-2 px-2 text-center font-bold text-slate-700 uppercase border-l border-gray-300">Net Brokerage</th>
              </tr>
              <tr>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
                <th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-l border-gray-300">${reportYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600">${previousYear}</th><th class="py-1.5 px-2 text-right font-semibold text-slate-600 border-r border-gray-300">%</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-gray-100 bg-white">
              ${monthlyRows.map((row) => `
                <tr class="hover:bg-slate-50">
                  <td class="py-2.5 px-3 font-semibold border-r border-gray-200">${row.month}</td>
                  ${formatComparisonCells(row.premium, row.previous.premium)}
                  ${formatComparisonCells(row.brokerage, row.previous.brokerage)}
                  ${formatComparisonCells(row.discount, row.previous.discount)}
                  ${formatComparisonCells(row.pph, row.previous.pph)}
                  ${formatComparisonCells(row.ppn, row.previous.ppn)}
                  ${formatComparisonCells(row.agentCommission, row.previous.agentCommission)}
                  ${formatComparisonCells(row.netBrokerage, row.previous.netBrokerage)}
                </tr>
              `).join('')}
              <tr class="bg-slate-100 font-bold">
                <td class="py-3 px-3 border-r border-gray-300">Grand Total</td>
                ${formatComparisonCells(grandTotal.premium, previousGrandTotal.premium)}
                ${formatComparisonCells(grandTotal.brokerage, previousGrandTotal.brokerage)}
                ${formatComparisonCells(grandTotal.discount, previousGrandTotal.discount)}
                ${formatComparisonCells(grandTotal.pph, previousGrandTotal.pph)}
                ${formatComparisonCells(grandTotal.ppn, previousGrandTotal.ppn)}
                ${formatComparisonCells(grandTotal.agentCommission, previousGrandTotal.agentCommission)}
                ${formatComparisonCells(grandTotal.netBrokerage, previousGrandTotal.netBrokerage)}
              </tr>
            </tbody>
          </table>
        </div>
  `;

  const closedPolicyFooterHtml = isMonthlyReport ? `
              <tr>
                <td colspan="7" class="py-3 px-4 text-left whitespace-nowrap">Grand Total (${reportYear})</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.premium)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.brokerage)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.discount)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.pph)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.ppn)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.agentCommission)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatCurrency(grandTotal.netBrokerage)}</td>
              </tr>
  ` : `
              <tr>
                <td colspan="7" class="py-3 px-4 text-left whitespace-nowrap">Comparison (${reportYear} : ${previousYear})</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatComparison(grandTotal.premium, previousGrandTotal.premium)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatComparison(grandTotal.brokerage, previousGrandTotal.brokerage)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatComparison(grandTotal.discount, previousGrandTotal.discount)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatComparison(grandTotal.pph, previousGrandTotal.pph)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatComparison(grandTotal.ppn, previousGrandTotal.ppn)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatComparison(grandTotal.agentCommission, previousGrandTotal.agentCommission)}</td>
                <td class="py-3 px-4 text-right font-mono whitespace-nowrap">${formatComparison(grandTotal.netBrokerage, previousGrandTotal.netBrokerage)}</td>
              </tr>
  `;

  const closedTableMinWidthClass = isYtdProduction ? 'min-w-[2400px]' : (isMonthlyReport ? 'min-w-[2150px]' : 'min-w-[2100px]');
  const insuredHeaderClass = usePolishedClosedTable
    ? 'py-3 px-4 text-left font-bold text-gray-600 uppercase min-w-[260px] max-w-[340px]'
    : 'py-3 px-4 text-left font-bold text-gray-600 uppercase';
  const insuredCellClass = usePolishedClosedTable
    ? 'py-3 px-4 min-w-[260px] max-w-[340px] whitespace-normal break-words leading-snug align-top text-slate-800'
    : 'py-2.5 px-4';
  const marketingHeaderClass = usePolishedClosedTable
    ? 'py-3 px-4 text-left font-bold text-gray-600 uppercase min-w-[160px] max-w-[220px]'
    : 'py-3 px-4 text-left font-bold text-gray-600 uppercase whitespace-nowrap';
  const marketingCellClass = usePolishedClosedTable
    ? 'py-3 px-4 min-w-[160px] max-w-[220px] whitespace-normal break-words leading-snug align-top text-slate-700'
    : 'py-2.5 px-4 whitespace-nowrap';
  const moneyHeaderClass = usePolishedClosedTable
    ? 'py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap min-w-[155px]'
    : 'py-3 px-4 text-right font-bold text-gray-600 uppercase whitespace-nowrap';
  const moneyCellClass = usePolishedClosedTable
    ? 'py-3 px-4 text-right font-mono tabular-nums whitespace-nowrap align-top min-w-[155px]'
    : 'py-2.5 px-4 text-right font-mono whitespace-nowrap';
  const rowCellAlignClass = usePolishedClosedTable ? ' align-top' : '';
  const rowStripeClass = usePolishedClosedTable ? 'odd:bg-white even:bg-slate-50/60 hover:bg-blue-50/40 transition-colors' : 'hover:bg-slate-50';

  container.innerHTML = `
    <div class="bg-white rounded-xl shadow p-6">
      <div class="flex flex-wrap justify-between items-center gap-3 mb-5">
        <div>
          <h2 class="text-lg font-bold text-gray-800 mb-1"><i class="fas fa-chart-line text-blue-600 mr-2"></i>${reportHeaderTitle}</h2>
          <p class="text-xs text-gray-500">Closed policy production report.</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          <div class="flex items-center gap-1.5">
            <label class="text-xs font-semibold text-slate-600" for="reportProductionYear">Year</label>
            <select id="reportProductionYear" class="form-input py-1.5 text-xs w-28">
              ${years.map((year) => `<option value="${year}" ${year === reportYear ? 'selected' : ''}>${year}</option>`).join('')}
            </select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="text-xs font-semibold text-slate-600" for="reportProductionMarketing">Marketing</label>
            <select id="reportProductionMarketing" class="form-input py-1.5 text-xs w-40">
              <option value="">All Marketing</option>
              ${marketingOptions.map((name) => `<option value="${escapeHtml(name)}" ${name === reportMarketing ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
            </select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="text-xs font-semibold text-slate-600" for="reportProductionAgent">Agent</label>
            <select id="reportProductionAgent" class="form-input py-1.5 text-xs w-40">
              <option value="">All Agents</option>
              ${agentOptions.map((name) => `<option value="${escapeHtml(name)}" ${name === reportAgent ? 'selected' : ''}>${escapeHtml(name)}</option>`).join('')}
            </select>
          </div>
          <div class="flex items-center gap-1.5">
            <label class="text-xs font-semibold text-slate-600" for="reportProductionRenewal">Type</label>
            <select id="reportProductionRenewal" class="form-input py-1.5 text-xs w-36">
              ${['', 'Renewal', 'New Business'].map((option) =>
                `<option value="${option}" ${option === reportRenewal ? 'selected' : ''}>${option || 'All Types'}</option>`
              ).join('')}
            </select>
          </div>
        </div>
      </div>

      <div class="mb-6">
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h3 class="text-sm font-bold text-slate-700">${monthlyTableTitle}</h3>
          ${isSourceBusiness ? `
            <div class="flex items-center gap-1.5">
              <label class="text-xs font-semibold text-slate-600" for="reportSourceMonth">Production Month</label>
              <select id="reportSourceMonth" class="form-input py-1.5 text-xs w-40">
                <option value="">All Months</option>
                ${months.map((m, idx) => {
                  const val = String(idx + 1).padStart(2, '0');
                  return `<option value="${val}" ${val === reportSourceMonth ? 'selected' : ''}>${m}</option>`;
                }).join('')}
              </select>
            </div>
          ` : ''}
        </div>
        ${isSourceBusiness ? sourceBusinessSummaryTableHtml : monthlySummaryTableHtml}
      </div>

      <div>
        <div class="flex flex-wrap items-center justify-between gap-2 mb-2">
          <h3 class="text-sm font-bold text-slate-700">${bottomSectionTitle}</h3>
          ${isSourceBusiness ? `
            <div class="flex flex-wrap items-center gap-3">
              <span class="text-[11px] font-mono text-slate-500">${sourceYtdPeriodLabel} (${reportYear} : ${previousYear})</span>
              <div class="flex items-center gap-1.5">
                <label class="text-xs font-semibold text-slate-600" for="reportSourceChartMetric">Metric</label>
                <select id="reportSourceChartMetric" class="form-input py-1.5 text-xs w-40">
                  <option value="premium" ${reportSourceChartMetric !== 'net_brokerage' ? 'selected' : ''}>Premium</option>
                  <option value="net_brokerage" ${reportSourceChartMetric === 'net_brokerage' ? 'selected' : ''}>Net Brokerage</option>
                </select>
              </div>
            </div>
          ` : ''}
        </div>
        ${isSourceBusiness ? sourceBusinessChartsHtml : `
        <div class="table-responsive overflow-x-auto border border-slate-200 rounded-lg">
          <table class="${closedTableMinWidthClass} w-full divide-y divide-slate-200 text-xs">
            <thead class="bg-gray-50 border-b border-slate-200">
              <tr>
                <th class="py-3 px-4 text-center font-bold text-gray-600 uppercase whitespace-nowrap w-12">No.</th>
                <th class="py-3 px-4 text-left font-bold text-gray-600 uppercase whitespace-nowrap">Policy No.</th>
                <th class="${insuredHeaderClass}">Insured</th>
                <th class="${marketingHeaderClass}">Marketing</th>
                <th class="py-3 px-4 text-left font-bold text-gray-600 uppercase whitespace-nowrap min-w-[112px]">Inception</th>
                <th class="py-3 px-4 text-left font-bold text-gray-600 uppercase whitespace-nowrap min-w-[112px]">Expiry</th>
                <th class="${moneyHeaderClass}">TSI</th>
                <th class="${moneyHeaderClass}">Premium</th>
                <th class="${moneyHeaderClass}">Brokerage</th>
                <th class="${moneyHeaderClass}">Discount</th>
                <th class="${moneyHeaderClass}">PPh 2%</th>
                <th class="${moneyHeaderClass}">PPN 2.2%</th>
                <th class="${moneyHeaderClass}">Agent Commission</th>
                <th class="${moneyHeaderClass}">Net Brokerage</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-100 bg-white">
              ${closedPolicyPortfolioPageRows.length === 0 ? `<tr><td colspan="14" class="py-6 text-center text-gray-400">No closed policies found for ${reportYear}.</td></tr>` : closedPolicyPortfolioPageRows.map((rec, index) => `
                <tr class="${rowStripeClass}">
                  <td class="py-3 px-4 text-center text-slate-500 font-medium tabular-nums whitespace-nowrap${rowCellAlignClass}">${(closedPolicyPortfolioPage - 1) * closedPolicyPortfolioPageSize + index + 1}</td>
                  <td class="py-3 px-4 font-mono font-bold text-blue-900 whitespace-nowrap min-w-[165px]${rowCellAlignClass}">${escapeHtml(rec.policy_no || '-')}</td>
                  <td class="${insuredCellClass}">${escapeHtml(resolveClientName(rec))}</td>
                  <td class="${marketingCellClass}">${escapeHtml(resolveMarketingName(rec))}</td>
                  <td class="py-3 px-4 font-mono whitespace-nowrap min-w-[112px] text-slate-700${rowCellAlignClass}">${formatDatePart(rec.inception_date)}</td>
                  <td class="py-3 px-4 font-mono whitespace-nowrap min-w-[112px] text-slate-700${rowCellAlignClass}">${formatDatePart(rec.expiry_date || rec.conversion_to)}</td>
                  <td class="${moneyCellClass}">${formatCurrency(resolveTsi(rec), rec.currency_code)}</td>
                  <td class="${moneyCellClass}">${formatCurrency(resolveGrossPremium(rec), rec.currency_code)}</td>
                  <td class="${moneyCellClass}">${formatCurrency(resolveBrokerage(rec), rec.currency_code)}</td>
                  <td class="${moneyCellClass}">${formatCurrency(resolveDiscount(rec), rec.currency_code)}</td>
                  <td class="${moneyCellClass}">${formatCurrency(resolvePph(rec), rec.currency_code)}</td>
                  <td class="${moneyCellClass}">${formatCurrency(resolvePpn(rec), rec.currency_code)}</td>
                  <td class="${moneyCellClass}">${formatCurrency(resolveAgentCommission(rec), rec.currency_code)}</td>
                  <td class="${moneyCellClass}">${formatCurrency(resolveNetBrokerage(rec), rec.currency_code)}</td>
                </tr>
              `).join('')}
            </tbody>
            <tfoot class="bg-slate-100 border-t font-bold">
              ${closedPolicyFooterHtml}
            </tfoot>
          </table>
        </div>
        <div id="closedPolicyPortfolioPagination" class="px-4 py-3 border-t flex items-center justify-between gap-3 bg-slate-50 text-xs">
          <span>Showing ${yearRecords.length === 0 ? 0 : (closedPolicyPortfolioPage - 1) * closedPolicyPortfolioPageSize + 1}-${Math.min(closedPolicyPortfolioPage * closedPolicyPortfolioPageSize, yearRecords.length)} of ${yearRecords.length} records</span>
          <div class="flex items-center gap-2">
            <button type="button" id="closedPolicyPortfolioPrev" ${closedPolicyPortfolioPage <= 1 ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Previous</button>
            <span>Page ${closedPolicyPortfolioPage} of ${closedPolicyPortfolioTotalPages}</span>
            <button type="button" id="closedPolicyPortfolioNext" ${closedPolicyPortfolioPage >= closedPolicyPortfolioTotalPages ? 'disabled' : ''} class="btn-secondary px-3 py-1.5 text-xs disabled:opacity-40">Next</button>
          </div>
        </div>
        `}
      </div>
    </div>
  `;

  ['reportProductionYear', 'reportProductionMarketing', 'reportProductionAgent', 'reportProductionRenewal', 'reportSourceMonth', 'reportSourceChartMetric'].forEach((id) => {
    document.getElementById(id)?.addEventListener('change', () => {
      closedPolicyPortfolioPage = 1;
      renderReportProduction(container);
    });
  });

  document.getElementById('closedPolicyPortfolioPrev')?.addEventListener('click', () => {
    if (closedPolicyPortfolioPage > 1) {
      closedPolicyPortfolioPage -= 1;
      renderReportProduction(container);
    }
  });
  document.getElementById('closedPolicyPortfolioNext')?.addEventListener('click', () => {
    if (closedPolicyPortfolioPage < closedPolicyPortfolioTotalPages) {
      closedPolicyPortfolioPage += 1;
      renderReportProduction(container);
    }
  });
}
