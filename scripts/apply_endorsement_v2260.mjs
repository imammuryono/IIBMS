/**
 * IIBMS v2.26.0 — Deterministic Targeted Patcher for Underwriting Endorsement & Endorsement Slip
 * Safely updates C:\PROJECTS\IIBMS\frontend\js\app.js without touching any unrelated code.
 * Creates an automatic backup before applying changes.
 */
import fs from 'node:fs';
import path from 'node:path';

const targetPath = path.resolve(process.cwd(), 'frontend', 'js', 'app.js');
if (!fs.existsSync(targetPath)) {
  console.error(`[ERROR] File not found: ${targetPath}`);
  process.exit(1);
}

let src = fs.readFileSync(targetPath, 'utf8');
const original = src;
const newline = src.includes('\r\n') ? '\r\n' : '\n';
const norm = (s) => s.replace(/\r\n/g, '\n');
let work = norm(src);

function replaceExact(label, fromStr, toStr) {
  const fromNorm = norm(fromStr);
  const toNorm = norm(toStr);
  if (!work.includes(fromNorm)) {
    throw new Error(`[PATCH FAILED] Anchor not found for: ${label}`);
  }
  work = work.replace(fromNorm, toNorm);
  console.log(`[OK] Applied: ${label}`);
}

// 1. Remove dropdown under title & "+ Record Official Policy" button in Policy Administration
replaceExact(
  'Poin 1: Remove Endorsement header dropdown and Record Official Policy button',
  `  container.innerHTML = \`
    <div class="flex flex-wrap justify-between items-center gap-3 mb-4">
      <h2 class="text-lg font-bold text-gray-800"><i class="fas fa-file-contract text-blue-600 mr-2"></i>Policy Administration & Endorsements</h2><select id="endorsementTypeDropdownV2250" class="form-input py-1.5 text-xs ml-2"><option value="">Action: Select Type</option><option value="NON_FINANCIAL">Non Financial</option><option value="FINANCIAL">Financial</option><option value="CANCELLATION">Cancellation</option></select>
      <button id="btn-new-pol" class="min-h-11 cursor-pointer bg-blue-700 hover:bg-blue-800 active:bg-blue-900 text-white text-xs font-semibold px-4 py-2 rounded-lg shadow-sm focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">
          <i class="fas fa-plus mr-1"></i> Record Official Policy
      </button>
    </div>`,
  `  container.innerHTML = \`
    <div class="flex flex-wrap justify-between items-center gap-3 mb-4">
      <h2 class="text-lg font-bold text-gray-800"><i class="fas fa-file-contract text-blue-600 mr-2"></i>Policy Administration & Endorsements</h2>
    </div>`
);

// 2. Update Policy Administration table headers to exact 10 columns
replaceExact(
  'Poin 2: Update Policy Administration table headers to 10 columns',
  `        <table class="w-full text-sm text-left">
          <thead class="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-600">
            <tr>
              <th class="py-3 px-4">Policy No.</th>
              <th class="py-3 px-4">Insured</th>
              <th class="py-3 px-4">LoB</th>
              <th class="py-3 px-4">Policy Period</th>
              <th class="py-3 px-4 text-right">Sum Insured</th>
              <th class="py-3 px-4 text-right">Gross Premium</th>
              <th class="py-3 px-4">Status</th>
              <th class="py-3 px-4">Actions</th>
            </tr>
          </thead>
          <tbody id="endorsementPolicyTableBody" class="divide-y divide-gray-100"></tbody>
        </table>`,
  `        <table class="w-full text-sm text-left">
          <thead class="bg-gray-50 border-b border-gray-200 text-xs uppercase text-gray-600">
            <tr>
              <th class="py-3 px-4 whitespace-nowrap">No</th>
              <th class="py-3 px-4 whitespace-nowrap">Reg No</th>
              <th class="py-3 px-4 whitespace-nowrap">Policy No.</th>
              <th class="py-3 px-4 whitespace-nowrap">Client</th>
              <th class="py-3 px-4 whitespace-nowrap">QQ Name</th>
              <th class="py-3 px-4 whitespace-nowrap">COB</th>
              <th class="py-3 px-4 whitespace-nowrap">Inception date</th>
              <th class="py-3 px-4 whitespace-nowrap">Expiry date</th>
              <th class="py-3 px-4 whitespace-nowrap">Status</th>
              <th class="py-3 px-4 whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody id="endorsementPolicyTableBody" class="divide-y divide-gray-100"></tbody>
        </table>`
);

// 3. Update Policy Administration row mapping + mobile card mapping + 10-row paging
replaceExact(
  'Poin 2 & 3: Map 10 columns in Policy Administration rows and mobile cards',
  `    if (tableBody) {
      tableBody.innerHTML = pageRows.map((pol) => {
        const index = closedPolicyRows.indexOf(pol);
        return \`
          <tr class="hover:bg-slate-50">
            <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900">\${escapeHtml(pol.policy_number || '')}</td>
            <td class="py-2.5 px-4">\${escapeHtml(pol.customer_name || '')}</td>
            <td class="py-2.5 px-4 text-xs font-semibold">\${escapeHtml(pol.lob_code || pol.cob_name || pol.lob_name || '')}</td>
            <td class="py-2.5 px-4 font-mono text-xs">\${escapeHtml(policyPeriod(pol))}</td>
            <td class="py-2.5 px-4 text-right font-mono tabular-nums">\${formatCurrency(pol.sum_insured, pol.currency_code)}</td>
            <td class="py-2.5 px-4 text-right font-mono tabular-nums">\${formatCurrency(pol.gross_premium, pol.currency_code)}</td>
            <td class="py-2.5 px-4">\${renderStatusBadge(pol.status)}</td>
            <td class="py-2.5 px-4">\${actionMarkup(pol, index)}</td>
          </tr>\`;
      }).join('');
    }
    if (mobileCards) {
      mobileCards.innerHTML = pageRows.map((pol) => {
        const index = closedPolicyRows.indexOf(pol);
        return \`
          <article class="p-4 space-y-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <h3 class="font-mono text-xs font-bold text-blue-900 break-all">\${escapeHtml(pol.policy_number || '')}</h3>
                <p class="mt-1 text-sm font-semibold text-slate-900 break-words">\${escapeHtml(pol.customer_name || '')}</p>
              </div>
              <div class="shrink-0">\${renderStatusBadge(pol.status)}</div>
            </div>
            <dl class="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <div><dt class="font-semibold text-slate-700">LoB</dt><dd class="mt-0.5 break-words">\${escapeHtml(pol.lob_code || pol.cob_name || pol.lob_name || '')}</dd></div>
              <div><dt class="font-semibold text-slate-700">Policy Period</dt><dd class="mt-0.5 break-words">\${escapeHtml(policyPeriod(pol))}</dd></div>
              <div><dt class="font-semibold text-slate-700">Sum Insured</dt><dd class="mt-0.5 font-mono">\${formatCurrency(pol.sum_insured, pol.currency_code)}</dd></div>
              <div><dt class="font-semibold text-slate-700">Gross Premium</dt><dd class="mt-0.5 font-mono">\${formatCurrency(pol.gross_premium, pol.currency_code)}</dd></div>
            </dl>
            \${actionMarkup(pol, index)}
          </article>\`;
      }).join('');
    }`,
  `    if (tableBody) {
      tableBody.innerHTML = pageRows.map((pol, rowIdx) => {
        const index = closedPolicyRows.indexOf(pol);
        const rowNo = start + rowIdx + 1;
        const regNo = pol.quotation_number || pol.reg_no || '-';
        const qqName = String(pol.client_qq || '').trim() || '-';
        const cobLabel = pol.cob_name || pol.lob_name || pol.lob_code || '-';
        const inceptionDate = String(pol.inception_date || '').slice(0, 10) || '-';
        const expiryDate = String(pol.expiry_date || '').slice(0, 10) || '-';
        return \`
          <tr class="hover:bg-slate-50">
            <td class="py-2.5 px-4 text-xs text-slate-500 tabular-nums">\${rowNo}</td>
            <td class="py-2.5 px-4 font-mono text-xs font-bold text-blue-900 whitespace-nowrap">\${escapeHtml(regNo)}</td>
            <td class="py-2.5 px-4 font-mono text-xs font-semibold text-emerald-800 whitespace-nowrap">\${escapeHtml(pol.policy_number || '-')}</td>
            <td class="py-2.5 px-4 text-xs font-semibold text-slate-800">\${escapeHtml(pol.customer_name || '-')}</td>
            <td class="py-2.5 px-4 text-xs text-slate-700">\${escapeHtml(qqName)}</td>
            <td class="py-2.5 px-4 text-xs text-slate-700">\${escapeHtml(cobLabel)}</td>
            <td class="py-2.5 px-4 font-mono text-xs whitespace-nowrap">\${escapeHtml(inceptionDate)}</td>
            <td class="py-2.5 px-4 font-mono text-xs whitespace-nowrap">\${escapeHtml(expiryDate)}</td>
            <td class="py-2.5 px-4">\${renderStatusBadge(pol.status)}</td>
            <td class="py-2.5 px-4">\${actionMarkup(pol, index)}</td>
          </tr>\`;
      }).join('');
    }
    if (mobileCards) {
      mobileCards.innerHTML = pageRows.map((pol, rowIdx) => {
        const index = closedPolicyRows.indexOf(pol);
        const rowNo = start + rowIdx + 1;
        const regNo = pol.quotation_number || pol.reg_no || '-';
        const qqName = String(pol.client_qq || '').trim() || '-';
        const cobLabel = pol.cob_name || pol.lob_name || pol.lob_code || '-';
        const inceptionDate = String(pol.inception_date || '').slice(0, 10) || '-';
        const expiryDate = String(pol.expiry_date || '').slice(0, 10) || '-';
        return \`
          <article class="p-4 space-y-3">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <span class="text-[11px] font-mono text-slate-500">#\${rowNo} &bull; \${escapeHtml(regNo)}</span>
                <h3 class="font-mono text-xs font-bold text-emerald-800 break-all">\${escapeHtml(pol.policy_number || '-')}</h3>
                <p class="mt-1 text-sm font-semibold text-slate-900 break-words">\${escapeHtml(pol.customer_name || '-')}</p>
              </div>
              <div class="shrink-0">\${renderStatusBadge(pol.status)}</div>
            </div>
            <dl class="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
              <div><dt class="font-semibold text-slate-700">QQ Name</dt><dd class="mt-0.5 break-words">\${escapeHtml(qqName)}</dd></div>
              <div><dt class="font-semibold text-slate-700">COB</dt><dd class="mt-0.5 break-words">\${escapeHtml(cobLabel)}</dd></div>
              <div><dt class="font-semibold text-slate-700">Inception date</dt><dd class="mt-0.5 font-mono">\${escapeHtml(inceptionDate)}</dd></div>
              <div><dt class="font-semibold text-slate-700">Expiry date</dt><dd class="mt-0.5 font-mono">\${escapeHtml(expiryDate)}</dd></div>
            </dl>
            \${actionMarkup(pol, index)}
          </article>\`;
      }).join('');
    }`
);

// 4. Preserve Official Policy modal trigger safely after removing #btn-new-pol
replaceExact(
  'Poin 1 safety: Route internal record-policy call to helper function',
  `          document.getElementById('btn-new-pol')?.click();`,
  `          openRecordOfficialPolicyModalV2260();`
);
replaceExact(
  'Poin 1 safety: Convert #btn-new-pol.onclick to openRecordOfficialPolicyModalV2260 helper',
  `  document.getElementById('btn-new-pol').onclick = () => {`,
  `  const openRecordOfficialPolicyModalV2260 = () => {`
);

// 5. Add Edit & Delete actions for Endorsement rows in Quotation List (Poin 4 + Klarifikasi #3)
replaceExact(
  'Poin 4 & Klarifikasi #3: Add Edit and Delete buttons to Endorsement rows in Quotation List',
  `                    \${isEndorsement ? \`
                      <button type="button" data-print-endorsement="\${q.id}" class="btn-print-endorsement inline-flex min-h-11 cursor-pointer items-center px-2 text-blue-700 hover:underline active:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 font-semibold"><i class="fas fa-print mr-0.5"></i>Print</button>
                      \${isAct ? \`<button type="button" data-close-endorsement="\${q.endorsement_id}" title="Close after the insurer returns the endorsement" class="btn-close-endorsement inline-flex min-h-11 cursor-pointer items-center px-2 text-emerald-700 hover:underline active:text-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 font-semibold">Close</button>\` : ''}
                    \` : \``,
  `                    \${isEndorsement ? \`
                      \${isAct && String(q.status || '').toLowerCase() !== 'closed' ? \`<button type="button" data-edit-endorsement="\${q.id}" class="btn-edit-endorsement inline-flex min-h-11 cursor-pointer items-center px-2 text-blue-700 hover:underline active:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 font-semibold">Edit</button>\` : ''}
                      <button type="button" data-print-endorsement="\${q.id}" class="btn-print-endorsement inline-flex min-h-11 cursor-pointer items-center px-2 text-blue-700 hover:underline active:text-blue-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 font-semibold"><i class="fas fa-print mr-0.5"></i>Print</button>
                      \${isAct && String(q.status || '').toLowerCase() !== 'closed' ? \`<button type="button" data-close-endorsement="\${q.endorsement_id}" title="Close after the insurer returns the endorsement" class="btn-close-endorsement inline-flex min-h-11 cursor-pointer items-center px-2 text-emerald-700 hover:underline active:text-emerald-900 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700 font-semibold">Close</button>\` : ''}
                      \${isAct && String(q.status || '').toLowerCase() !== 'closed' ? \`<button type="button" data-del-endorsement="\${q.id}" data-endorsement-id="\${q.endorsement_id || ''}" class="btn-del-endorsement inline-flex min-h-11 cursor-pointer items-center px-2 text-red-600 hover:underline active:text-red-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-700 font-semibold">Delete</button>\` : ''}
                    \` : \``
);

replaceExact(
  'Poin 4 & Klarifikasi #3: Wire Edit and Delete handlers for Endorsement rows in Quotation List',
  `  document.querySelectorAll('.btn-print-endorsement').forEach((btn) => {
    btn.onclick = () => {
      const registration = rows.find((row) => String(row.id) === String(btn.dataset.printEndorsement));
      if (registration) printRegisteredEndorsementV2250(registration);
    };
  });`,
  `  document.querySelectorAll('.btn-edit-endorsement').forEach((btn) => {
    btn.onclick = () => {
      const registration = rows.find((row) => String(row.id) === String(btn.dataset.editEndorsement));
      if (!registration) return;
      const details = registration.endorsement_details || {};
      const snap = details.policy_snapshot || {};
      const eType = String(registration.endorsement_type || '').toUpperCase();
      const fType = String(registration.endorsement_financial_type || '').toUpperCase();
      const mode = fType === 'CANCELLATION' ? 'CANCELLATION' : (eType === 'NON_FINANCIAL' ? 'NON_FINANCIAL' : 'FINANCIAL');
      const policyForEdit = {
        id: registration.policy_id || snap.policy_id || snap.id || null,
        policy_number: registration.policy_no || snap.policy_number || '',
        customer_name: details.insured_name || registration.client_name || '',
        client_qq: details.client_qq || registration.client_qq || '',
        customer_address: details.correspondence_address || registration.address || '',
        cob_name: details.cob_name || registration.cob_name || '',
        sub_cob_name: details.sub_cob_name || registration.sub_cob_name || '',
        inception_date: registration.inception_date_iso || registration.inception_date || snap.inception_date || '',
        expiry_date: registration.expiry_date_iso || registration.expiry_date || snap.expiry_date || '',
        sum_insured: snap.sum_insured ?? registration.tsi_amount ?? 0,
        gross_premium: snap.gross_premium ?? registration.premium_details?.gross_premium ?? registration.premium_amount ?? 0,
        rate_pct: details.rate_pct ?? registration.rate_pct ?? 0,
        currency_code: registration.currency_code || 'IDR',
        insurers: registration.insurers || snap.insurers || [],
        premium_details: {
          discount_pct: details.discount_pct ?? registration.premium_details?.discount_pct ?? 0,
          policy_fee: details.policy_fee ?? registration.premium_details?.policy_fee ?? 0,
          stamp_duty: details.stamp_duty ?? registration.premium_details?.stamp_duty ?? 0,
        },
      };
      openEndorsementModalV2250(policyForEdit, mode, () => renderTxnRegistrationQuotationView(container), registration);
    };
  });

  document.querySelectorAll('.btn-print-endorsement').forEach((btn) => {
    btn.onclick = () => {
      const registration = rows.find((row) => String(row.id) === String(btn.dataset.printEndorsement));
      if (registration) printRegisteredEndorsementV2250(registration);
    };
  });

  document.querySelectorAll('.btn-del-endorsement').forEach((btn) => {
    btn.onclick = () => {
      const registration = rows.find((row) => String(row.id) === String(btn.dataset.delEndorsement));
      const label = registration?.endorsement_number || registration?.reg_no || '';
      openDeleteQuotationReasonModal(btn.dataset.delEndorsement, label, async () => {
        await renderTxnRegistrationQuotationView(container);
      });
    };
  });`
);

// 6. Upgrade buildEndorsementPrintHtmlV2250 (Poin 5, 6, 7, 8, 9 + Klarifikasi #1 & #2)
replaceExact(
  'Poin 5-9 & Klarifikasi #1-#2: Upgrade Endorsement Slip print output',
  `function buildEndorsementPrintHtmlV2250(record, signatureBundle = null) {
  const details = record.details || {};
  const calc = record.calculation || {};
  const isNonFinancial = record.type === 'NON_FINANCIAL';
  const isCancellation = record.type === 'CANCELLATION';
  const docTitle = 'ENDORSEMENT SLIP';
  const headerHtml = typeof buildPrintHeaderHtml === 'function' ? buildPrintHeaderHtml() : '';
  const footerHtml = typeof buildPrintFooterHtml === 'function' ? buildPrintFooterHtml() : '';
  const css = typeof buildPrintLetterheadPageCss === 'function' ? buildPrintLetterheadPageCss() : '';
  const ts = Date.now();
  const originBase = typeof window !== 'undefined' && window.location.origin ? \`\${window.location.origin}/\` : '';
  const amount = (value) => formatEnglishDecimal(Number(value || 0));
  const signedAmount = (value) => Number(value || 0) < 0
    ? \`(\${amount(Math.abs(Number(value)))})\`
    : amount(value);
  const row = (label, value) => \`<tr><th>\${escapeHtml(label)}</th><td class="endorsement-print-colon">:</td><td>\${value}</td></tr>\`;
  const text = (value) => escapeHtml(value || '');
  const currency = text(details.currency_code || record.currency_code || 'IDR');
  const classOfBusiness = [details.cob_name, details.sub_cob_name].filter(Boolean).map(text).join(': ');
  const commonRows = [
    row('Endorsement Number', text(record.endorsement_no)),
    row('Policy Number', text(record.policy_number)),
    row('Class of Business', classOfBusiness),
    row('Insured', \`\${text(details.insured_name)}\${details.client_qq ? \` QQ \${text(details.client_qq)}\` : ''}\`),
    row('Policy Period', \`\${text(record.inception_date)} to \${text(record.expiry_date)} (12:00 noon local time)\`),
    row(isCancellation ? 'Cancellation Effective Date' : 'Effective Date of Endorsement', \`\${text(record.effective_date)} (12:00 noon local time)\`),
    row('Endorsement Type', isNonFinancial
      ? 'Non-Financial Endorsement (Administrative / Wording Change)'
      : isCancellation ? 'Cancellation Endorsement (Return Premium)' : 'Financial Endorsement (Additional / Return Premium)'),
  ];
  let detailRows = '';
  let bodyText = '';
  if (isNonFinancial) {
    detailRows = row('Reason / Nature of Change', text(record.description));
    bodyText = \`It is hereby noted and agreed that with effective from \${text(record.effective_date)}, \${text(details.change_description)} should be read:<br><strong>\${text(details.amended_wording)}</strong><br><br>Instead of:<br><strong>\${text(details.previous_wording)}</strong><br><br>This endorsement is issued without any additional or return premium. Please send us the endorsement and subject to other terms and conditions remain unchanged.\`;
  } else if (isCancellation) {
    detailRows = [
      row('Reason for Cancellation', text(record.description)),
    ].join('');
    bodyText = \`It is hereby noted and agreed that with effective from \${text(record.effective_date)} (12:00 noon local time), the above-mentioned Policy is hereby cancelled in full due to \${text(record.description)}.<br><br>As consequence of the above cancellation, the return premium will be calculated on \${details.refund_basis === 'SHORT_PERIOD' ? 'Short Period' : 'Pro-Rata'} basis (\${Number(calc.days_on_risk || 0)} / 365 days) as below:\`;
  } else {
    detailRows = [
      row('Reason / Nature of Change', text(record.description)),
    ].join('');
    bodyText = \`It is hereby noted and agreed that with effective from \${text(record.effective_date)}, \${text(details.change_description)} should be read:<br><strong>\${text(details.amended_wording)}</strong><br><br>Instead of:<br><strong>\${text(details.previous_wording)}</strong><br><br>As consequence of the above alterations, the additional/return premium will be calculated as below:\`;
  }
  const premiumRows = isCancellation
    ? [
      ['Original Gross Premium', amount(record.gross_premium)],
      ['Return Premium (Gross)', amount(Math.abs(calc.gross_delta || 0))],
      ['Less: Discount Adjustment', \`(\${amount(Math.abs(calc.discount_delta || 0))})\`],
      ['Total Return Premium', amount(Math.abs(calc.net_delta || 0))],
    ]
    : [
      ['Premium', signedAmount(calc.gross_delta)],
      [\`Discount (\${amount(details.discount_pct)}%)\`, \`(\${amount(Math.abs(calc.discount_delta || 0))})\`],
      ['Policy Cost', amount(calc.policy_fee)],
      ['Stamp Duty', amount(calc.stamp_duty)],
      ['Total Premium Due / (Refundable)', signedAmount(calc.net_delta)],
    ];
  const premiumTable = !isNonFinancial
    ? \`<h2 class="endorsement-print-subtitle">Premium Calculation:</h2><table class="endorsement-print-table endorsement-print-premium-table"><thead><tr><th>Premium Calculation</th><th>Currency</th><th>Amount</th></tr></thead><tbody>\${premiumRows.map(([label, value]) => \`<tr><td>\${escapeHtml(label)}</td><td>\${currency}</td><td>\${value}</td></tr>\`).join('')}</tbody></table>\`
    : '';
  const signatureHtml = typeof buildAuthorizedSignatureQrHtml === 'function'
    ? buildAuthorizedSignatureQrHtml(signatureBundle)
    : '';
  const issuedIn = \`Jakarta, \${text(record.issue_date)}\`;

  return \`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>\${text(record.endorsement_no || docTitle)}</title>\${originBase ? \`<base href="\${originBase}">\` : ''}<style>
    \${css}
    body{font-family:Arial,sans-serif;color:#111827;font-size:11pt}
    .endorsement-print-actions{padding:12px;text-align:right}
    .endorsement-print-actions button{min-height:44px;padding:8px 14px;border:1px solid #1d4ed8;border-radius:6px;background:#1d4ed8;color:#fff;font-weight:600;cursor:pointer}
    .endorsement-print-actions button:hover{background:#1e40af}
    .endorsement-print-actions button:active{background:#1e3a8a}
    .endorsement-print-actions button:focus-visible{outline:2px solid #1d4ed8;outline-offset:2px}
    .endorsement-print-doc{padding:0 48px}
    .endorsement-print-title{text-align:center;margin:0 0 4px;font-size:15pt}
    .endorsement-print-attached{text-align:center;margin:0 0 14px}
    .endorsement-print-subtitle{font-size:11pt;margin:12px 0 4px}
    .endorsement-print-table{width:100%;border-collapse:collapse;background:transparent}
    .endorsement-print-table th,.endorsement-print-table td{border:1px solid #334155;padding:6px 8px;text-align:left;vertical-align:top;background:transparent;overflow-wrap:anywhere}
    .endorsement-print-table th{width:34%;font-weight:600}
    .endorsement-print-colon{width:12px;text-align:center!important}
    .endorsement-print-premium-table th:first-child{width:auto}
    .endorsement-print-premium-table td:last-child{text-align:right}
    .endorsement-print-copy{margin:14px 0;line-height:1.55}
    .endorsement-print-sign{margin-top:18px;line-height:1.45}
    @media print{.endorsement-print-actions{display:none}.endorsement-print-doc{padding:0 48px!important}.endorsement-print-table{break-inside:avoid}.endorsement-print-sign{break-inside:avoid}}
  </style></head><body>
    <nav class="endorsement-print-actions" aria-label="Print actions"><button type="button" onclick="window.print()">Print Endorsement</button></nav>
    <img class="print-letterhead-page-bg" src="assets/letterhead.png?v=\${ts}" width="1054" height="1492" alt="" />
    <header class="print-page-header-fixed">\${headerHtml}</header>
    <footer class="print-page-footer-fixed">\${footerHtml}</footer>
    <table class="print-page-frame">
      <thead class="print-page-header-spacer-group"><tr><td><div class="print-page-header-spacer"></div></td></tr></thead>
      <tbody><tr><td><main><article class="endorsement-print-doc">
        <h1 class="endorsement-print-title">\${docTitle}</h1>
        <p class="endorsement-print-attached">Attaching to and forming part of Policy no. \${text(record.policy_number)} end no: \${text(record.endorsement_no)}</p>
        <table class="endorsement-print-table"><tbody>\${commonRows.join('')}\${detailRows}</tbody></table>
        <p class="endorsement-print-copy">\${bodyText}</p>
        \${premiumTable}
        <p class="endorsement-print-copy">\${isNonFinancial
          ? ''
          : isCancellation
            ? 'From the cancellation effective date stated above, all liability of the Insurer under the Policy shall cease, subject to no paid or pending claims prior to the cancellation date. Please send us the cancellation endorsement accordingly.'
            : 'Please send us the endorsement and subject to other terms and conditions remain unchanged.'}</p>
        <div class="endorsement-print-sign">Signed for and on behalf of<br>Confirmed and Accepted by: PT. Sinergi Adi Utama<br>Insurance Brokers<br>\${signatureHtml}<span>………………………</span> <span>(Authorized Signature)</span></div>
        <p>\${issuedIn}</p>
      </article></main></td></tr></tbody>
      <tfoot class="print-page-footer-spacer-group"><tr><td><div class="print-page-footer-spacer"></div></td></tr></tfoot>
    </table>
    <script>window.onload=function(){window.print();};</script>
  </body></html>\`;
}`,
  `function formatEndorsementDateEnV2260(dateVal) {
  if (!dateVal) return '-';
  const raw = String(dateVal).trim();
  const m = raw.slice(0, 10).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return raw;
  const monthsEn = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const monIdx = Math.max(0, Math.min(11, Number(m[2]) - 1));
  return \`\${Number(m[3])} \${monthsEn[monIdx]} \${m[1]}\`;
}

function buildEndorsementPrintHtmlV2250(record, signatureBundle = null) {
  const details = record.details || {};
  const calc = record.calculation || {};
  const isNonFinancial = record.type === 'NON_FINANCIAL';
  const isCancellation = record.type === 'CANCELLATION';
  const docTitle = 'ENDORSEMENT SLIP';
  const headerHtml = typeof buildPrintHeaderHtml === 'function' ? buildPrintHeaderHtml() : '';
  const footerHtml = typeof buildPrintFooterHtml === 'function' ? buildPrintFooterHtml() : '';
  const css = typeof buildPrintLetterheadPageCss === 'function' ? buildPrintLetterheadPageCss() : '';
  const ts = Date.now();
  const lhUrl = \`assets/letterhead.png?v=\${ts}\`;
  const originBase = typeof window !== 'undefined' && window.location.origin ? \`\${window.location.origin}/\` : '';
  const amount = (value) => formatEnglishDecimal(Number(value || 0));
  const signedAmount = (value) => Number(value || 0) < 0
    ? \`(\${amount(Math.abs(Number(value)))})\`
    : amount(value);
  const row = (label, value) => \`<tr><th>\${escapeHtml(label)}</th><td class="endorsement-print-colon">:</td><td>\${value}</td></tr>\`;
  const text = (value) => escapeHtml(value || '');
  const currency = text(details.currency_code || record.currency_code || 'IDR');
  const classOfBusiness = [details.cob_name, details.sub_cob_name].filter(Boolean).map(text).join(': ');
  const effectiveDateDisplay = formatEndorsementDateEnV2260(record.effective_date);
  const issueDateDisplay = formatEndorsementDateEnV2260(record.issue_date || new Date().toISOString().slice(0, 10));
  const insuredDisplay = \`\${String(details.insured_name || '').trim()}\${details.client_qq ? \` QQ \${String(details.client_qq).trim()}\` : ''}\`.trim() || 'Insured';
  const insurersArr = Array.isArray(record.insurers) ? record.insurers : (Array.isArray(details.insurers) ? details.insurers : []);
  const insurerDisplay = String(
    details.insurer_name
    || record.insurer_name
    || insurersArr[0]?.insurer_name
    || insurersArr[0]?.name
    || 'Insurance Company'
  ).trim();
  const approvalStage = String(details.approval_stage || record.approval_stage || 'INSURER_DRAFT').toUpperCase();
  const confirmedByDisplay = approvalStage === 'CLIENT_APPROVAL' ? insuredDisplay : insurerDisplay;
  const centeredAlterationHtml = \`<div class="endorsement-wording-change" style="text-align:center;margin:14px 0;"><div style="font-weight:bold;">\${text(details.amended_wording)}</div><div style="margin:6px 0;">Instead of:</div><div style="font-weight:bold;">\${text(details.previous_wording)}</div></div>\`;

  const commonRows = [
    row('Endorsement Number', text(record.endorsement_no)),
    row('Policy Number', text(record.policy_number)),
    row('Class of Business', classOfBusiness),
    row('Insured', escapeHtml(insuredDisplay)),
    row('Policy Period', \`\${text(record.inception_date)} to \${text(record.expiry_date)} (12:00 noon local time)\`),
    row(isCancellation ? 'Cancellation Effective Date' : 'Effective Date of Endorsement', \`\${escapeHtml(effectiveDateDisplay)} (12:00 noon local time)\`),
    row('Endorsement Type', isNonFinancial
      ? 'Non-Financial Endorsement (Administrative / Wording Change)'
      : isCancellation ? 'Cancellation Endorsement (Return Premium)' : 'Financial Endorsement (Additional / Return Premium)'),
  ];
  let detailRows = '';
  let bodyHtml = '';
  if (isNonFinancial) {
    detailRows = row('Reason / Nature of Change', text(record.description));
    bodyHtml = \`<p class="endorsement-print-copy">It is hereby noted and agreed that with effective from \${escapeHtml(effectiveDateDisplay)}, \${text(details.change_description)}</p>\${centeredAlterationHtml}<p class="endorsement-print-copy">This endorsement is issued without any additional or return premium. Please send us the endorsement and subject to other terms and conditions remain unchanged.</p>\`;
  } else if (isCancellation) {
    detailRows = [
      row('Reason for Cancellation', text(record.description)),
    ].join('');
    bodyHtml = \`<p class="endorsement-print-copy">It is hereby noted and agreed that with effective from \${escapeHtml(effectiveDateDisplay)} (12:00 noon local time), the above-mentioned Policy is hereby cancelled in full due to \${text(record.description)}.<br><br>As consequence of the above cancellation, the return premium will be calculated on \${details.refund_basis === 'SHORT_PERIOD' ? 'Short Period' : 'Pro-Rata'} basis (\${Number(calc.days_on_risk || 0)} / 365 days) as below:</p>\`;
  } else {
    detailRows = [
      row('Reason / Nature of Change', text(record.description)),
    ].join('');
    bodyHtml = \`<p class="endorsement-print-copy">It is hereby noted and agreed that with effective from \${escapeHtml(effectiveDateDisplay)}, \${text(details.change_description)}</p>\${centeredAlterationHtml}<p class="endorsement-print-copy">As consequence of the above alterations, the additional/return premium will be calculated as below:</p>\`;
  }
  const premiumRows = isCancellation
    ? [
      ['Original Gross Premium', amount(record.gross_premium)],
      ['Return Premium (Gross)', amount(Math.abs(calc.gross_delta || 0))],
      ['Less: Discount Adjustment', \`(\${amount(Math.abs(calc.discount_delta || 0))})\`],
      ['Total Return Premium', amount(Math.abs(calc.net_delta || 0))],
    ]
    : [
      ['Premium', signedAmount(calc.gross_delta)],
      [\`Discount (\${amount(details.discount_pct)}%)\`, \`(\${amount(Math.abs(calc.discount_delta || 0))})\`],
      ['Policy Cost', amount(calc.policy_fee)],
      ['Stamp Duty', amount(calc.stamp_duty)],
      ['Total Premium Due / (Refundable)', signedAmount(calc.net_delta)],
    ];
  const premiumTable = !isNonFinancial
    ? \`<h2 class="endorsement-print-subtitle">Premium Calculation:</h2><table class="endorsement-print-table endorsement-print-premium-table"><thead><tr><th>Premium Calculation</th><th>Currency</th><th>Amount</th></tr></thead><tbody>\${premiumRows.map(([label, value]) => \`<tr><td>\${escapeHtml(label)}</td><td>\${currency}</td><td>\${value}</td></tr>\`).join('')}</tbody></table>\`
    : '';
  const signatureHtml = typeof buildAuthorizedSignatureQrHtml === 'function'
    ? buildAuthorizedSignatureQrHtml(signatureBundle)
    : '';

  return \`<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>\${text(record.endorsement_no || docTitle)}</title>\${originBase ? \`<base href="\${originBase}">\` : ''}<style>
    \${css}
    body{font-family:'Times New Roman',Georgia,serif;color:#111827;font-size:13px;line-height:1.45}
    .endorsement-print-actions{padding:12px 16px;text-align:right;background:#f8fafc;border-bottom:1px solid #e2e8f0;display:flex;flex-wrap:wrap;justify-content:flex-end;align-items:center;gap:8px}
    .endorsement-print-actions select{min-height:40px;padding:6px 10px;border:1px solid #cbd5e1;border-radius:6px;font-size:12px;background:#fff}
    .endorsement-print-actions button{min-height:40px;padding:8px 14px;border:1px solid #1d4ed8;border-radius:6px;background:#1d4ed8;color:#fff;font-weight:600;cursor:pointer}
    .endorsement-print-actions button:hover{background:#1e40af}
    .endorsement-print-actions button:active{background:#1e3a8a}
    .endorsement-print-actions button:focus-visible{outline:2px solid #1d4ed8;outline-offset:2px}
    .endorsement-print-doc table,.endorsement-print-doc thead,.endorsement-print-doc tbody,.endorsement-print-doc tr,.endorsement-print-doc th,.endorsement-print-doc td{background:transparent!important;background-color:transparent!important}
    .endorsement-print-title{text-align:center;margin:0 0 4px;font-size:16px;font-weight:bold;text-decoration:underline;letter-spacing:1px}
    .endorsement-print-attached{text-align:center;margin:0 0 14px;font-size:12px}
    .endorsement-print-subtitle{font-size:13px;font-weight:bold;margin:12px 0 4px}
    .endorsement-print-table{width:100%;border-collapse:collapse;background:transparent!important}
    .endorsement-print-table th,.endorsement-print-table td{border:1px solid #111827;padding:5px 8px;text-align:left;vertical-align:top;background:transparent!important;overflow-wrap:anywhere;font-size:12px}
    .endorsement-print-table th{width:34%;font-weight:bold}
    .endorsement-print-colon{width:14px;text-align:center!important}
    .endorsement-print-premium-table th:first-child{width:auto}
    .endorsement-print-premium-table td:last-child{text-align:right}
    .endorsement-print-copy{margin:12px 0;line-height:1.5}
    .endorsement-print-sign{margin-top:28px;padding-top:10px}
    @media print{.endorsement-print-actions{display:none!important}.endorsement-print-table{break-inside:avoid}.endorsement-print-sign{break-inside:avoid}}
  </style></head><body>
    <nav class="endorsement-print-actions" aria-label="Print actions">
      <label for="endorsementApprovalStageSelect" style="font-family:Arial,sans-serif;font-size:12px;font-weight:600;color:#334155;">Approval Stage:</label>
      <select id="endorsementApprovalStageSelect">
        <option value="INSURER_DRAFT" \${approvalStage === 'INSURER_DRAFT' ? 'selected' : ''}>1. Insurer (Draft Approval)</option>
        <option value="CLIENT_APPROVAL" \${approvalStage === 'CLIENT_APPROVAL' ? 'selected' : ''}>2. Client (Insured Approval)</option>
        <option value="INSURER_FINAL" \${approvalStage === 'INSURER_FINAL' ? 'selected' : ''}>3. Insurer (Final Endorsement)</option>
      </select>
      <button type="button" onclick="window.print()">Print Endorsement</button>
    </nav>
    <img class="print-letterhead-page-bg" src="\${lhUrl}" width="1054" height="1492" alt="" />
    <header class="print-page-header-fixed">\${headerHtml}</header>
    <footer class="print-page-footer-fixed">\${footerHtml}</footer>
    <table class="print-page-frame">
      <thead class="print-page-header-spacer-group"><tr><td class="print-page-header-spacer">&nbsp;</td></tr></thead>
      <tbody><tr><td style="padding:0;border:none;vertical-align:top;"><main>
        <div class="print-doc-page-sheet endorsement-print-doc" style="position:relative;z-index:1;max-width:794px;min-height:1123px;margin:0 auto;padding:28px 48px 0 48px;box-sizing:border-box;background-color:#ffffff;background-image:url('\${lhUrl}');background-repeat:repeat-y;background-position:top center;background-size:100% 1123px;-webkit-print-color-adjust:exact;print-color-adjust:exact;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="position:relative;z-index:1;">
            <div class="print-inline-header">\${headerHtml}</div>
            <h1 class="endorsement-print-title">\${docTitle}</h1>
            <p class="endorsement-print-attached">Attaching to and forming part of Policy no. \${text(record.policy_number)} end no: \${text(record.endorsement_no)}</p>
            <table class="endorsement-print-table"><tbody>\${commonRows.join('')}\${detailRows}</tbody></table>
            \${bodyHtml}
            \${premiumTable}
            \${!isNonFinancial ? \`<p class="endorsement-print-copy">\${isCancellation
              ? 'From the cancellation effective date stated above, all liability of the Insurer under the Policy shall cease, subject to no paid or pending claims prior to the cancellation date. Please send us the cancellation endorsement accordingly.'
              : 'Please send us the endorsement and subject to other terms and conditions remain unchanged.'}</p>\` : ''}
            <div class="endorsement-print-sign">
              <table style="width:100%;border-collapse:collapse;font-size:13px;line-height:1.45;background:transparent!important;">
                <tr>
                  <td style="width:44%;padding:0;vertical-align:bottom;border:none;">
                    <div style="height:36px;"></div>
                    <div>Confirmed and Accepted by:</div>
                  </td>
                  <td style="width:12%;border:none;"></td>
                  <td style="width:44%;padding:0;text-align:center;vertical-align:bottom;border:none;">
                    <div>Jakarta, \${escapeHtml(issueDateDisplay)}</div>
                    <div>Signed for and on behalf of</div>
                  </td>
                </tr>
                <tr>
                  <td style="width:44%;padding:0;vertical-align:top;border:none;">
                    <div style="height:68px;"></div>
                  </td>
                  <td style="width:12%;border:none;"></td>
                  <td style="width:44%;padding:0;text-align:center;vertical-align:top;border:none;">
                    <div style="font-weight:bold;text-decoration:underline;margin-top:4px;">PT. Sinergi Adi Utama Insurance Brokers</div>
                    \${signatureHtml}
                  </td>
                </tr>
                <tr>
                  <td style="width:44%;padding:0;vertical-align:top;border:none;">
                    <div id="endorsementConfirmedByName" style="border-top:1px solid #111827;padding-top:4px;font-weight:bold;">\${escapeHtml(confirmedByDisplay)}</div>
                  </td>
                  <td style="width:12%;border:none;"></td>
                  <td style="width:44%;padding:0;text-align:center;vertical-align:top;border:none;">
                    <div style="border-top:1px solid #111827;padding-top:4px;">Authorized Signatory</div>
                  </td>
                </tr>
              </table>
            </div>
          </div>
          <div class="print-inline-footer" style="position:relative;z-index:1;">\${footerHtml}</div>
        </div>
      </main></td></tr></tbody>
      <tfoot class="print-page-footer-spacer-group"><tr><td class="print-page-footer-spacer">&nbsp;</td></tr></tfoot>
    </table>
    <script>
      (function(){
        var sel = document.getElementById('endorsementApprovalStageSelect');
        var target = document.getElementById('endorsementConfirmedByName');
        var insurerName = \${JSON.stringify(insurerDisplay)};
        var insuredName = \${JSON.stringify(insuredDisplay)};
        if (sel && target) {
          sel.addEventListener('change', function(){
            target.textContent = sel.value === 'CLIENT_APPROVAL' ? insuredName : insurerName;
          });
        }
      })();
      window.onload=function(){window.print();};
    </script>
  </body></html>\`;
}`
);

// 7. Pass insurers & approval_stage into buildEndorsementRecordFromRegistrationV2250
replaceExact(
  'Poin 9 & Klarifikasi #2: Preserve insurer & approval stage on registration print',
  `    currency_code: registration.currency_code || 'IDR',
    calculation,
    details: {`,
  `    currency_code: registration.currency_code || 'IDR',
    insurers: registration.insurers || details.policy_snapshot?.insurers || [],
    calculation,
    details: {`
);

// 8. Upgrade openEndorsementModalV2250 to support Edit mode + Approval Stage selector (Poin 4 & Klarifikasi #2)
replaceExact(
  'Poin 4 & Klarifikasi #2: Support Edit mode and Approval Stage in openEndorsementModalV2250',
  `function openEndorsementModalV2250(policy, mode, onSaved = null) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('endorsementModalV2250');
  if (existing) existing.remove();
  const polNo = policy?.policy_number || policy?.quotation_no || 'POL';
  const premiumDetails = policy?.premium_details || {};
  const isNonFin = mode === 'NON_FINANCIAL';
  const isFin = mode === 'FINANCIAL';
  const isCancel = mode === 'CANCELLATION';
  const inceptionDate = String(policy?.inception_date || '').slice(0, 10);
  const expiryDate = String(policy?.expiry_date || '').slice(0, 10);
  const localToday = () => {
    const now = new Date();
    return \`\${now.getFullYear()}-\${String(now.getMonth() + 1).padStart(2, '0')}-\${String(now.getDate()).padStart(2, '0')}\`;
  };
  const today = localToday();
  const effectiveDefault = today >= inceptionDate && today <= expiryDate ? today : inceptionDate;
  const datePlus = (value, days) => {
    const date = new Date(\`\${value}T00:00:00\`);
    date.setDate(date.getDate() + days);
    return \`\${date.getFullYear()}-\${String(date.getMonth() + 1).padStart(2, '0')}-\${String(date.getDate()).padStart(2, '0')}\`;
  };
  const defaultDiscount = premiumDetails.discount_pct ?? 0;
  const defaultRate = policy?.rate_pct ?? premiumDetails.rate_pct ?? 0;
  const defaultPolicyFee = premiumDetails.policy_fee ?? 0;
  const defaultStampDuty = premiumDetails.stamp_duty ?? 0;
  const defaultDays = Math.max(0, Math.min(365, endorsementDaysBetweenV2250(effectiveDefault, expiryDate)));`,
  `function openEndorsementModalV2250(policy, mode, onSaved = null, editRegistration = null) {
  if (typeof document === 'undefined') return;
  const existing = document.getElementById('endorsementModalV2250');
  if (existing) existing.remove();
  const isEditMode = Boolean(editRegistration);
  const editDetails = editRegistration?.endorsement_details || {};
  const polNo = policy?.policy_number || policy?.quotation_no || 'POL';
  const premiumDetails = policy?.premium_details || {};
  const isNonFin = mode === 'NON_FINANCIAL';
  const isFin = mode === 'FINANCIAL';
  const isCancel = mode === 'CANCELLATION';
  const inceptionDate = String(policy?.inception_date || '').slice(0, 10);
  const expiryDate = String(policy?.expiry_date || '').slice(0, 10);
  const localToday = () => {
    const now = new Date();
    return \`\${now.getFullYear()}-\${String(now.getMonth() + 1).padStart(2, '0')}-\${String(now.getDate()).padStart(2, '0')}\`;
  };
  const today = localToday();
  const editEffRaw = String(editRegistration?.endorsement_effective_date || editRegistration?.effective_date || '').slice(0, 10);
  const effectiveDefault = (isEditMode && editEffRaw) ? editEffRaw : (today >= inceptionDate && today <= expiryDate ? today : inceptionDate);
  const datePlus = (value, days) => {
    const date = new Date(\`\${value}T00:00:00\`);
    date.setDate(date.getDate() + days);
    return \`\${date.getFullYear()}-\${String(date.getMonth() + 1).padStart(2, '0')}-\${String(date.getDate()).padStart(2, '0')}\`;
  };
  const defaultDiscount = editDetails.discount_pct ?? premiumDetails.discount_pct ?? 0;
  const defaultRate = editDetails.rate_pct ?? policy?.rate_pct ?? premiumDetails.rate_pct ?? 0;
  const defaultPolicyFee = editDetails.policy_fee ?? premiumDetails.policy_fee ?? 0;
  const defaultStampDuty = editDetails.stamp_duty ?? premiumDetails.stamp_duty ?? 0;
  const defaultNewSi = editDetails.new_sum_insured ?? policy?.sum_insured ?? 0;
  const defaultDays = editDetails.prorata_days !== undefined ? Number(editDetails.prorata_days) : Math.max(0, Math.min(365, endorsementDaysBetweenV2250(effectiveDefault, expiryDate)));
  const defaultApprovalStage = String(editDetails.approval_stage || 'INSURER_DRAFT').toUpperCase();
  const defaultInsurerName = String(editDetails.insurer_name || policy?.insurers?.[0]?.insurer_name || policy?.insurers?.[0]?.name || '').trim();`
);

replaceExact(
  'Poin 4 & Klarifikasi #2: Pre-fill modal header, fields, and approval stage in openEndorsementModalV2250',
  `          <h2 id="endorsementModalTitleV2250" class="text-base font-bold text-slate-900">\${mode.replace('_', ' ')} ENDORSEMENT</h2>
          <p class="mt-1 text-xs text-slate-700">Policy: <span class="font-mono font-semibold">\${escapeHtml(polNo)}</span>. Endorsement number is assigned when saved.</p>`,
  `          <h2 id="endorsementModalTitleV2250" class="text-base font-bold text-slate-900">\${isEditMode ? 'EDIT ' : ''}\${mode.replace('_', ' ')} ENDORSEMENT</h2>
          <p class="mt-1 text-xs text-slate-700">Policy: <span class="font-mono font-semibold">\${escapeHtml(polNo)}</span>. \${isEditMode ? \`Endorsement No: <span class="font-mono font-semibold">\${escapeHtml(editRegistration.endorsement_number || editRegistration.reg_no || '-')}</span>\` : 'Endorsement number is assigned when saved.'}</p>`
);

replaceExact(
  'Poin 4: Pre-fill description, wording, and approval stage fields in openEndorsementModalV2250',
  `          <div>
            <label for="endReasonV2250" class="mb-1 block text-xs font-semibold text-slate-800">\${isNonFin ? 'Description' : isCancel ? 'Reason for Cancellation' : 'Reason / Nature of Change'} *</label>
            <input type="text" id="endReasonV2250" name="description" required maxlength="255" class="form-input min-h-11 w-full text-base sm:text-sm">
          </div>
          \${isNonFin || isFin ? \`
            <div class="sm:col-span-2"><label for="endChangeDescriptionV2250" class="mb-1 block text-xs font-semibold text-slate-800">Description of Change *</label><textarea id="endChangeDescriptionV2250" name="change_description" required rows="2" class="form-input w-full text-base sm:text-sm"></textarea></div>
            <div class="sm:col-span-2"><label for="endPrevWordingV2250" class="mb-1 block text-xs font-semibold text-slate-800">As Previously Stated *</label><textarea id="endPrevWordingV2250" name="previous_wording" required rows="3" class="form-input w-full text-base sm:text-sm"></textarea></div>
            <div class="sm:col-span-2"><label for="endNewWordingV2250" class="mb-1 block text-xs font-semibold text-slate-800">Amended to Read *</label><textarea id="endNewWordingV2250" name="amended_wording" required rows="3" class="form-input w-full text-base sm:text-sm"></textarea></div>
          \` : ''}
          \${isFin ? \`
            <div><label for="endPrevSiV2250" class="mb-1 block text-xs font-semibold text-slate-800">Previous Sum Insured</label><input id="endPrevSiV2250" readonly value="\${escapeHtml(String(policy?.sum_insured || 0))}" class="form-input min-h-11 w-full bg-slate-100 font-mono text-base sm:text-sm"></div>
            <div><label for="endNewSiV2250" class="mb-1 block text-xs font-semibold text-slate-800">Amended Sum Insured *</label><input type="number" min="0" step="0.01" id="endNewSiV2250" name="new_sum_insured" required value="\${escapeHtml(String(policy?.sum_insured || 0))}" class="form-input min-h-11 w-full font-mono text-base sm:text-sm"></div>`,
  `          <div>
            <label for="endReasonV2250" class="mb-1 block text-xs font-semibold text-slate-800">\${isNonFin ? 'Description' : isCancel ? 'Reason for Cancellation' : 'Reason / Nature of Change'} *</label>
            <input type="text" id="endReasonV2250" name="description" required maxlength="255" value="\${escapeHtml(editRegistration?.endorsement_description || '')}" class="form-input min-h-11 w-full text-base sm:text-sm">
          </div>
          <div class="sm:col-span-2">
            <label for="endApprovalStageV2260" class="mb-1 block text-xs font-semibold text-slate-800">Approval Stage (Pola Quotation: Insurer → Client → Insurer)</label>
            <select id="endApprovalStageV2260" name="approval_stage" class="form-input min-h-11 w-full cursor-pointer text-base sm:text-sm">
              <option value="INSURER_DRAFT" \${defaultApprovalStage === 'INSURER_DRAFT' ? 'selected' : ''}>1. Insurer (Draft Approval)</option>
              <option value="CLIENT_APPROVAL" \${defaultApprovalStage === 'CLIENT_APPROVAL' ? 'selected' : ''}>2. Client (Insured Approval)</option>
              <option value="INSURER_FINAL" \${defaultApprovalStage === 'INSURER_FINAL' ? 'selected' : ''}>3. Insurer (Final Endorsement)</option>
            </select>
          </div>
          \${isNonFin || isFin ? \`
            <div class="sm:col-span-2"><label for="endChangeDescriptionV2250" class="mb-1 block text-xs font-semibold text-slate-800">Description of Change *</label><textarea id="endChangeDescriptionV2250" name="change_description" required rows="2" class="form-input w-full text-base sm:text-sm">\${escapeHtml(editDetails.change_description || '')}</textarea></div>
            <div class="sm:col-span-2"><label for="endPrevWordingV2250" class="mb-1 block text-xs font-semibold text-slate-800">As Previously Stated *</label><textarea id="endPrevWordingV2250" name="previous_wording" required rows="3" class="form-input w-full text-base sm:text-sm">\${escapeHtml(editDetails.previous_wording || '')}</textarea></div>
            <div class="sm:col-span-2"><label for="endNewWordingV2250" class="mb-1 block text-xs font-semibold text-slate-800">Amended to Read *</label><textarea id="endNewWordingV2250" name="amended_wording" required rows="3" class="form-input w-full text-base sm:text-sm">\${escapeHtml(editDetails.amended_wording || '')}</textarea></div>
          \` : ''}
          \${isFin ? \`
            <div><label for="endPrevSiV2250" class="mb-1 block text-xs font-semibold text-slate-800">Previous Sum Insured</label><input id="endPrevSiV2250" readonly value="\${escapeHtml(String(policy?.sum_insured || 0))}" class="form-input min-h-11 w-full bg-slate-100 font-mono text-base sm:text-sm"></div>
            <div><label for="endNewSiV2250" class="mb-1 block text-xs font-semibold text-slate-800">Amended Sum Insured *</label><input type="number" min="0" step="0.01" id="endNewSiV2250" name="new_sum_insured" required value="\${escapeHtml(String(defaultNewSi))}" class="form-input min-h-11 w-full font-mono text-base sm:text-sm"></div>`
);

replaceExact(
  'Poin 4 & Klarifikasi #2: Submit button label and Edit persistence in openEndorsementModalV2250',
  `        <button type="submit" form="formEndorsementV2250" id="savePrintEndorseModalV2250" class="min-h-11 cursor-pointer rounded-md bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 active:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">Save &amp; Create Endorsement</button>`,
  `        <button type="submit" form="formEndorsementV2250" id="savePrintEndorseModalV2250" class="min-h-11 cursor-pointer rounded-md bg-blue-700 px-4 text-sm font-semibold text-white hover:bg-blue-800 active:bg-blue-900 disabled:cursor-not-allowed disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700">\${isEditMode ? 'Save Endorsement Changes' : 'Save &amp; Create Endorsement'}</button>`
);

replaceExact(
  'Poin 4 & Klarifikasi #2: Include approval_stage and insurer_name + handle PUT on Edit mode',
  `    const details = {
      insured_name: field('insured_name'),
      client_qq: field('client_qq'),
      correspondence_address: field('correspondence_address'),
      cob_name: field('cob_name'),
      sub_cob_name: field('sub_cob_name'),
    };`,
  `    const details = {
      insured_name: field('insured_name'),
      client_qq: field('client_qq'),
      correspondence_address: field('correspondence_address'),
      cob_name: field('cob_name'),
      sub_cob_name: field('sub_cob_name'),
      approval_stage: field('approval_stage') || 'INSURER_DRAFT',
      insurer_name: defaultInsurerName,
    };`
);

replaceExact(
  'Poin 4: Support PUT update when editing an existing unclosed endorsement',
  `      const response = await apiRequest(\`/underwriting/policies/\${policy.id}/endorsements\`, {
        method: 'POST',
        body: JSON.stringify(requestBody),
      });`,
  `      let response;
      if (isEditMode && editRegistration?.endorsement_id) {
        try {
          response = await apiRequest(\`/underwriting/endorsements/\${editRegistration.endorsement_id}\`, {
            method: 'PUT',
            body: JSON.stringify(requestBody),
          });
        } catch (putErr) {
          if (String(putErr?.status || '') === '404' || String(putErr?.status || '') === '405' || /not found|cannot put/i.test(String(putErr?.message || ''))) {
            response = await apiRequest(\`/master/quotation-records/\${editRegistration.id}\`, {
              method: 'PUT',
              body: JSON.stringify({
                ...editRegistration,
                effective_date: requestBody.effective_date,
                endorsement_effective_date: requestBody.effective_date,
                endorsement_description: requestBody.description,
                endorsement_details: { ...editDetails, ...details },
              }),
            });
            response = {
              data: {
                id: editRegistration.endorsement_id,
                endorsement_number: editRegistration.endorsement_number || editRegistration.reg_no,
                issue_date: editDetails.issue_date || today,
                calculation: editDetails.calculation || calcEndorsementPremiumV2250({
                  type: mode,
                  grossPremium: policy?.gross_premium,
                  prevSumInsured: policy?.sum_insured,
                  newSumInsured: details.new_sum_insured,
                  ratePct: details.rate_pct,
                  discountPct: details.discount_pct,
                  policyFee: details.policy_fee || 0,
                  stampDuty: details.stamp_duty || 0,
                  days: isCancel ? Number(daysOnRiskField?.value) : Number(details.prorata_days),
                  basis: details.refund_basis || 'PRO_RATA',
                }),
              },
            };
          } else {
            throw putErr;
          }
        }
      } else {
        response = await apiRequest(\`/underwriting/policies/\${policy.id}/endorsements\`, {
          method: 'POST',
          body: JSON.stringify(requestBody),
        });
      }`
);

// Write backup and updated app.js preserving original line endings
const backupPath = `${targetPath}.bak_v2260`;
fs.writeFileSync(backupPath, original, 'utf8');
const finalOutput = newline === '\r\n' ? work.replace(/\n/g, '\r\n') : work;
fs.writeFileSync(targetPath, finalOutput, 'utf8');
console.log(`[SUCCESS] Patched ${targetPath} cleanly. Backup saved at ${backupPath}`);
