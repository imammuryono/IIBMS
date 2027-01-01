/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.15:
 * 1. Fixes saving & loading Bank Premium (DN) & Bank Opex (CN) accounts in Master -> Company Profile:
 *    - Backend (backend/modules/master/master.service.js):
 *      * Adds dynamic INFORMATION_SCHEMA-backed `syncCompanyBankColumns(conn, companyId, clean)`
 *        so BOTH `createCompany` and `updateCompany` reliably persist `bank_name`, `bank_account`,
 *        `bank_account_idr`, `bank_account_usd`, `bank_opex_name`, `bank_opex_account_idr`, and
 *        `bank_opex_account_usd` (never silently failing if any optional column is absent).
 *      * Ensures `listCompanies()` enriches returned rows with all existing bank columns from `companies`.
 *      * Ensures `validateCompanyPayload()` normalizes all 6 bank fields cleanly.
 *    - Frontend (frontend/js/app.js):
 *      * Adds `readCompanyBankPayloadV215()` and merges all 6 bank fields directly into the
 *        Company Profile POST/PUT request body so Save ALWAYS sends Bank Premium & Bank Opex data.
 *      * Adds `fillCompanyBankFieldsV215(rec)` so both initial load and Edit button reliably
 *        populate all 6 bank inputs.
 *      * Safely guards any remaining references to removed legacy `#bankAccount` input.
 *      * Forces `cache: 'no-store'` on `/master/companies` fetch so updates appear immediately.
 * 2. Updates Master -> Company Profile -> Company Entities List table:
 *    - Targets the exact table under the "Company Entities List" heading.
 *    - Places `No.` column immediately before `Code`, and places `Bank Premium (DN)` & `Bank Opex (CN)`
 *      columns (displaying Bank Name, IDR, and USD for all accounts) immediately before `Actions`.
 * 3. Preserves all existing features (DN/CN printouts, Invoice, Queries, Quotations, Reports, RBAC).
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const cwd = process.cwd();

function readNormalized(filePath) {
  if (!fs.existsSync(filePath)) {
    console.error('ERROR: File not found:', filePath);
    process.exit(1);
  }
  const original = fs.readFileSync(filePath, 'utf8');
  return {
    original,
    usesCrlf: original.includes('\r\n'),
    text: original.replace(/\r\n/g, '\n'),
  };
}

function writeWithBackup(filePath, original, usesCrlf, updatedText) {
  const backupPath = `${filePath}.bak.v215`;
  if (!fs.existsSync(backupPath)) {
    fs.writeFileSync(backupPath, original, 'utf8');
  }
  const finalContent = usesCrlf ? updatedText.replace(/\n/g, '\r\n') : updatedText;
  fs.writeFileSync(filePath, finalContent, 'utf8');
}

function findFunctionEnd(source, fnStartIdx) {
  const braceStart = source.indexOf('{', fnStartIdx);
  if (braceStart === -1) return -1;
  let depth = 0;
  let i = braceStart;
  const len = source.length;
  let state = 'CODE';
  const tplBraceStack = [];

  while (i < len) {
    const ch = source[i];
    const next = i + 1 < len ? source[i + 1] : '';

    if (state === 'LINE_CMT') {
      if (ch === '\n') state = 'CODE';
      i += 1;
      continue;
    }
    if (state === 'BLOCK_CMT') {
      if (ch === '*' && next === '/') { state = 'CODE'; i += 2; }
      else i += 1;
      continue;
    }
    if (state === 'SQ' || state === 'DQ') {
      if (ch === '\\') { i += 2; continue; }
      if ((state === 'SQ' && ch === "'") || (state === 'DQ' && ch === '"')) state = 'CODE';
      i += 1;
      continue;
    }
    if (state === 'TPL') {
      if (ch === '\\') { i += 2; continue; }
      if (ch === '$' && next === '{') {
        tplBraceStack.push(depth);
        depth += 1;
        state = 'CODE';
        i += 2;
        continue;
      }
      if (ch === '`') state = 'CODE';
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') { state = 'LINE_CMT'; i += 2; continue; }
    if (ch === '/' && next === '*') { state = 'BLOCK_CMT'; i += 2; continue; }
    if (ch === "'") { state = 'SQ'; i += 1; continue; }
    if (ch === '"') { state = 'DQ'; i += 1; continue; }
    if (ch === '`') { state = 'TPL'; i += 1; continue; }
    if (ch === '{') { depth += 1; i += 1; continue; }
    if (ch === '}') {
      depth -= 1;
      if (tplBraceStack.length > 0 && depth === tplBraceStack[tplBraceStack.length - 1]) {
        tplBraceStack.pop();
        state = 'TPL';
        i += 1;
        continue;
      }
      if (depth === 0) return i + 1;
      i += 1;
      continue;
    }
    i += 1;
  }
  return -1;
}

// ============================================================================
// PART A: BACKEND — backend/modules/master/master.service.js
// ============================================================================
const masterSvcPath = path.join(cwd, 'backend', 'modules', 'master', 'master.service.js');
{
  const { original, usesCrlf, text } = readNormalized(masterSvcPath);
  let code = text;

  // A1. Insert dynamic column-safe bank persistence & enrichment helpers
  if (!code.includes('async function syncCompanyBankColumns(')) {
    const helperCode = `
// ==================== COMPANY BANK COLUMNS HELPER (v2.15) ====================
async function getCompanyBankColumnsSet(executor) {
  const [cols] = await executor.query(
    \`SELECT COLUMN_NAME FROM INFORMATION_SCHEMA.COLUMNS
     WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'companies'\`
  );
  return new Set((cols || []).map((r) => String(r.COLUMN_NAME || '').toLowerCase()));
}

async function syncCompanyBankColumns(conn, companyId, clean) {
  if (!companyId) return;
  const colSet = await getCompanyBankColumnsSet(conn);
  const bankIdrVal = String(clean.bank_account_idr || clean.bank_account || '').trim() || null;
  const fieldMap = [
    ['bank_name', String(clean.bank_name || '').trim() || null],
    ['bank_account', bankIdrVal],
    ['bank_account_idr', bankIdrVal],
    ['bank_account_usd', String(clean.bank_account_usd || '').trim() || null],
    ['bank_opex_name', String(clean.bank_opex_name || '').trim() || null],
    ['bank_opex_account_idr', String(clean.bank_opex_account_idr || '').trim() || null],
    ['bank_opex_account_usd', String(clean.bank_opex_account_usd || '').trim() || null],
  ];
  const sets = [];
  const params = [];
  for (const [col, val] of fieldMap) {
    if (colSet.has(col)) {
      sets.push(\`\${col} = ?\`);
      params.push(val);
    }
  }
  if (sets.length > 0) {
    params.push(companyId);
    await conn.query(\`UPDATE companies SET \${sets.join(', ')} WHERE id = ?\`, params);
  }
}

async function enrichCompaniesWithBankColumns(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  try {
    const colSet = await getCompanyBankColumnsSet(pool);
    const wanted = ['bank_name', 'bank_account', 'bank_account_idr', 'bank_account_usd', 'bank_opex_name', 'bank_opex_account_idr', 'bank_opex_account_usd']
      .filter((c) => colSet.has(c));
    if (wanted.length === 0) return rows;
    const ids = rows.map((r) => r.id).filter((v) => v !== undefined && v !== null);
    if (ids.length === 0) return rows;
    const [bankRows] = await pool.query(
      \`SELECT id, \${wanted.join(', ')} FROM companies WHERE id IN (\${ids.map(() => '?').join(',')})\`,
      ids
    );
    const byId = new Map((bankRows || []).map((b) => [String(b.id), b]));
    return rows.map((r) => {
      const b = byId.get(String(r.id));
      return b ? { ...r, ...b } : r;
    });
  } catch {
    return rows;
  }
}

`;
    const createIdx = code.indexOf('async function createCompany(');
    if (createIdx === -1) {
      console.error('ERROR: Could not locate createCompany in backend/modules/master/master.service.js');
      process.exit(1);
    }
    code = code.slice(0, createIdx) + helperCode + code.slice(createIdx);
  }

  // A2. Ensure validateCompanyPayload always normalizes all 6 bank fields
  const valStart = code.indexOf('function validateCompanyPayload(');
  if (valStart !== -1) {
    const valEnd = findFunctionEnd(code, valStart);
    if (valEnd !== -1) {
      let valBlock = code.slice(valStart, valEnd);
      if (!valBlock.includes('bank_opex_account_idr')) {
        valBlock = valBlock.replace(
          /(bank_account:\s*[^\n,]+,)/,
          `$1
    bank_account_idr: String(payload.bank_account_idr || payload.bank_account || '').trim() || null,
    bank_account_usd: String(payload.bank_account_usd || '').trim() || null,
    bank_opex_name: String(payload.bank_opex_name || '').trim() || null,
    bank_opex_account_idr: String(payload.bank_opex_account_idr || '').trim() || null,
    bank_opex_account_usd: String(payload.bank_opex_account_usd || '').trim() || null,`
        );
      }
      code = code.slice(0, valStart) + valBlock + code.slice(valEnd);
    }
  }

  // A3. Call syncCompanyBankColumns inside createCompany right before conn.commit()
  {
    const ccStart = code.indexOf('async function createCompany(');
    const ccEnd = findFunctionEnd(code, ccStart);
    if (ccStart !== -1 && ccEnd !== -1) {
      let ccBlock = code.slice(ccStart, ccEnd);
      if (!ccBlock.includes('syncCompanyBankColumns(')) {
        ccBlock = ccBlock.replace(
          'await conn.commit();',
          'await syncCompanyBankColumns(conn, res.insertId, clean);\n    await conn.commit();'
        );
        code = code.slice(0, ccStart) + ccBlock + code.slice(ccEnd);
      }
    }
  }

  // A4. Call syncCompanyBankColumns inside updateCompany right before conn.commit()
  {
    const ucStart = code.indexOf('async function updateCompany(');
    const ucEnd = findFunctionEnd(code, ucStart);
    if (ucStart !== -1 && ucEnd !== -1) {
      let ucBlock = code.slice(ucStart, ucEnd);
      if (!ucBlock.includes('syncCompanyBankColumns(')) {
        ucBlock = ucBlock.replace(
          'await conn.commit();',
          'await syncCompanyBankColumns(conn, id, clean);\n    await conn.commit();'
        );
        code = code.slice(0, ucStart) + ucBlock + code.slice(ucEnd);
      }
    }
  }

  // A5. Enrich listCompanies() returned rows with all bank columns
  {
    const lcStart = code.indexOf('async function listCompanies(');
    const lcEnd = findFunctionEnd(code, lcStart);
    if (lcStart !== -1 && lcEnd !== -1) {
      let lcBlock = code.slice(lcStart, lcEnd);
      if (!lcBlock.includes('enrichCompaniesWithBankColumns(')) {
        // Handle `return rows;` or `return { data: rows, ... }`
        if (/return\s+rows\s*;/.test(lcBlock)) {
          lcBlock = lcBlock.replace(/return\s+rows\s*;/, 'return await enrichCompaniesWithBankColumns(rows);');
        } else if (/data:\s*rows\b/.test(lcBlock)) {
          lcBlock = lcBlock.replace(/data:\s*rows\b/, 'data: await enrichCompaniesWithBankColumns(rows)');
        }
        code = code.slice(0, lcStart) + lcBlock + code.slice(lcEnd);
      }
    }
  }

  writeWithBackup(masterSvcPath, original, usesCrlf, code);
  console.log('SUCCESS: Updated backend/modules/master/master.service.js with dynamic syncCompanyBankColumns & listCompanies enrichment (v2.15).');
}

// ============================================================================
// PART B: FRONTEND — frontend/js/app.js
// ============================================================================
const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  const compApiIdx = code.indexOf("'/master/companies'");
  const compFnStart = compApiIdx !== -1
    ? code.lastIndexOf('async function ', compApiIdx)
    : code.search(/async function render\w*Company\w*\(/i);
  if (compFnStart === -1) {
    console.error('ERROR: Could not locate Company Profile view function in frontend/js/app.js');
    process.exit(1);
  }
  const compFnEnd = findFunctionEnd(code, compFnStart);
  if (compFnEnd === -1) {
    console.error('ERROR: Could not parse Company Profile function end.');
    process.exit(1);
  }
  let compBlock = code.slice(compFnStart, compFnEnd);

  // B1. Force cache: 'no-store' when fetching /master/companies so fresh bank data always loads
  compBlock = compBlock.replace(
    /apiRequest\(\s*['"]\/master\/companies['"]\s*\)/g,
    "apiRequest(`/master/companies?_ts=${Date.now()}`, { cache: 'no-store' })"
  );

  // B2. Inject readCompanyBankPayloadV215 & fillCompanyBankFieldsV215 helpers at top of Company Profile view
  if (!compBlock.includes('function readCompanyBankPayloadV215(')) {
    const firstBrace = compBlock.indexOf('{');
    const helpersSnippet = `
  // v2.15 Reliable Bank Premium (DN) & Bank Opex (CN) form readers & populators
  const readCompanyBankPayloadV215 = () => {
    const premName = (document.querySelector('#companyForm input[name="bank_name"], #bankName, #compBankName')?.value || '').trim();
    const premIdr = (document.getElementById('bankAccountIdr')?.value || '').trim();
    const premUsd = (document.getElementById('bankAccountUsd')?.value || '').trim();
    const opexName = (document.getElementById('bankOpexName')?.value || '').trim();
    const opexIdr = (document.getElementById('bankOpexAccountIdr')?.value || '').trim();
    const opexUsd = (document.getElementById('bankOpexAccountUsd')?.value || '').trim();
    return {
      bank_name: premName,
      bank_account: premIdr,
      bank_account_idr: premIdr,
      bank_account_usd: premUsd,
      bank_opex_name: opexName,
      bank_opex_account_idr: opexIdr,
      bank_opex_account_usd: opexUsd,
    };
  };

  const fillCompanyBankFieldsV215 = (rec) => {
    if (!rec) return;
    const premNameEl = document.querySelector('#companyForm input[name="bank_name"], #bankName, #compBankName');
    const premIdrEl = document.getElementById('bankAccountIdr');
    const premUsdEl = document.getElementById('bankAccountUsd');
    const opexNameEl = document.getElementById('bankOpexName');
    const opexIdrEl = document.getElementById('bankOpexAccountIdr');
    const opexUsdEl = document.getElementById('bankOpexAccountUsd');
    if (premNameEl) premNameEl.value = rec.bank_name || '';
    if (premIdrEl) premIdrEl.value = rec.bank_account_idr || rec.bank_account || '';
    if (premUsdEl) premUsdEl.value = rec.bank_account_usd || '';
    if (opexNameEl) opexNameEl.value = rec.bank_opex_name || '';
    if (opexIdrEl) opexIdrEl.value = rec.bank_opex_account_idr || '';
    if (opexUsdEl) opexUsdEl.value = rec.bank_opex_account_usd || '';
  };
`;
    compBlock = compBlock.slice(0, firstBrace + 1) + helpersSnippet + compBlock.slice(firstBrace + 1);
  }

  // B3. Guard ANY unguarded getElementById('...bankAccount...') access so submit/populate never throws TypeError
  compBlock = compBlock.replace(
    /document\.getElementById\('(bankAccount|compBankAccount|companyBankAccount)'\)\.value/g,
    "(document.getElementById('$1')?.value ?? '')"
  );
  // Restore assignment targets if any `.value =` was accidentally wrapped above
  compBlock = compBlock.replace(
    /\(document\.getElementById\('(bankAccount|compBankAccount|companyBankAccount)'\)\?\.value \?\? ''\)\s*=\s*([^;]+);/g,
    "if (document.getElementById('$1')) document.getElementById('$1').value = $2;"
  );

  // B4. Merge readCompanyBankPayloadV215() into EVERY POST / PUT /master/companies payload
  if (!compBlock.includes('...readCompanyBankPayloadV215()')) {
    compBlock = compBlock.replace(
      /body:\s*JSON\.stringify\(\s*([a-zA-Z_$][\w$]*)\s*\)/g,
      'body: JSON.stringify({ ...$1, ...readCompanyBankPayloadV215() })'
    );
  }

  // B5. Invoke fillCompanyBankFieldsV215(rec) whenever a company record is loaded into the form
  if (!compBlock.includes('fillCompanyBankFieldsV215(')) {
    // Match populate helper or bank_name assignment
    compBlock = compBlock.replace(
      /(document\.getElementById\('(?:bankName|compBankName|companyBankName)'\)\.value\s*=\s*([a-zA-Z_$][\w$]*)\.bank_name[^;]*;)/g,
      '$1\n      fillCompanyBankFieldsV215($2);'
    );
    // Also call after any `fillForm(target)` or `populateForm(target)` if present
    compBlock = compBlock.replace(
      /((?:fillForm|populateForm|loadCompanyToForm)\(\s*([a-zA-Z_$][\w$]*)\s*\)\s*;)/g,
      '$1\n      fillCompanyBankFieldsV215($2);'
    );
  }

  // B6. Target the EXACT table under "Company Entities List" heading:
  //     No. (before Code) | Code | Company Name | Status | Bank Premium (DN) | Bank Opex (CN) | Actions
  if (!compBlock.includes('v215-company-entities-table')) {
    const headingMatch = compBlock.match(/Company\s+Entities\s+List/i);
    const searchFrom = headingMatch ? headingMatch.index : 0;
    const tblStart = compBlock.indexOf('<table ', searchFrom);
    const tblEnd = tblStart !== -1 ? compBlock.indexOf('</table>', tblStart) : -1;

    if (tblStart === -1 || tblEnd === -1) {
      console.error('ERROR: Could not locate table under "Company Entities List" in Company Profile view.');
      process.exit(1);
    }

    const oldTbl = compBlock.slice(tblStart, tblEnd + 8);
    const mapMatch = oldTbl.match(/\$\{([a-zA-Z_$][\w$]*)\.(?:length|map)\b/);
    const arrVar = mapMatch ? mapMatch[1] : 'rows';
    const editBtnMatch = oldTbl.match(/class="([^"]*btn-edit[^"]*)"/);
    const editDataMatch = oldTbl.match(/(data-edit-[a-z-]+)="[^"]*"/);
    const delBtnMatch = oldTbl.match(/class="([^"]*btn-del[^"]*)"/);
    const delDataMatch = oldTbl.match(/(data-del-[a-z-]+)="[^"]*"/);
    const restBtnMatch = oldTbl.match(/class="([^"]*btn-restore[^"]*)"/);
    const restDataMatch = oldTbl.match(/(data-restore-[a-z-]+)="[^"]*"/);

    const editAttr = editDataMatch ? editDataMatch[1] : 'data-edit-company';
    const editCls = editBtnMatch ? editBtnMatch[1] : 'btn-edit-company text-blue-700 hover:underline font-semibold';
    const delAttr = delDataMatch ? delDataMatch[1] : 'data-del-company';
    const delCls = delBtnMatch ? delBtnMatch[1] : 'btn-del-company text-red-600 hover:underline font-semibold';
    const restAttr = restDataMatch ? restDataMatch[1] : 'data-restore-company';
    const restCls = restBtnMatch ? restBtnMatch[1] : 'btn-restore-company text-emerald-700 hover:underline font-semibold';

    const newEntitiesTbl = `<table class="min-w-full divide-y divide-gray-200 text-xs v214-company-entities-table v215-company-entities-table" id="companyEntitiesTable">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase whitespace-nowrap w-12">No.</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase whitespace-nowrap">Code</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase min-w-[170px]">Company Name</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase whitespace-nowrap">Status</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase min-w-[200px]">Bank Premium (DN)</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase min-w-[200px]">Bank Opex (CN)</th>
              <th class="px-3 py-3 text-left font-semibold text-gray-500 uppercase whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody class="bg-white divide-y divide-gray-200">
            \${${arrVar}.length === 0 ? \`<tr><td colspan="7" class="px-4 py-6 text-center text-gray-400">No company entities recorded yet.</td></tr>\` : ${arrVar}.map((c, idx) => {
              const isAct = Number(c.is_active) === 1;
              const premBank = String(c.bank_name || '-').trim() || '-';
              const premIdr = String(c.bank_account_idr || c.bank_account || '-').trim() || '-';
              const premUsd = String(c.bank_account_usd || '-').trim() || '-';
              const opexBank = String(c.bank_opex_name || '-').trim() || '-';
              const opexIdr = String(c.bank_opex_account_idr || '-').trim() || '-';
              const opexUsd = String(c.bank_opex_account_usd || '-').trim() || '-';
              return \`
              <tr class="hover:bg-slate-50 \${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                <td class="px-3 py-3 text-slate-500 tabular-nums whitespace-nowrap align-top">\${idx + 1}</td>
                <td class="px-3 py-3 font-mono font-bold text-blue-900 whitespace-nowrap align-top">\${escapeHtml(c.code || '-')}</td>
                <td class="px-3 py-3 align-top">
                  <div class="font-semibold text-slate-800">\${escapeHtml(c.legal_name || c.name || '-')}</div>
                  \${c.email ? \`<div class="text-[11px] text-slate-500">\${escapeHtml(c.email)}</div>\` : ''}
                </td>
                <td class="px-3 py-3 whitespace-nowrap align-top">\${renderStatusBadge(isAct ? 'ACTIVE' : 'DELETED')}</td>
                <td class="px-3 py-3 align-top">
                  <div class="font-semibold text-blue-900">\${escapeHtml(premBank)}</div>
                  <div class="font-mono text-[11px] text-slate-600">IDR: \${escapeHtml(premIdr)}</div>
                  <div class="font-mono text-[11px] text-slate-600">USD: \${escapeHtml(premUsd)}</div>
                </td>
                <td class="px-3 py-3 align-top">
                  <div class="font-semibold text-indigo-900">\${escapeHtml(opexBank)}</div>
                  <div class="font-mono text-[11px] text-slate-600">IDR: \${escapeHtml(opexIdr)}</div>
                  <div class="font-mono text-[11px] text-slate-600">USD: \${escapeHtml(opexUsd)}</div>
                </td>
                <td class="px-3 py-3 whitespace-nowrap align-top space-x-2">
                  <button type="button" ${editAttr}="\${c.id}" class="${editCls}">Edit</button>
                  \${isAct ? \`
                    <button type="button" ${delAttr}="\${c.id}" class="${delCls}">Delete</button>
                  \` : \`
                    <button type="button" ${restAttr}="\${c.id}" class="${restCls}">Restore</button>
                  \`}
                </td>
              </tr>
              \`;
            }).join('')}
          </tbody>
        </table>`;

    compBlock = compBlock.slice(0, tblStart) + newEntitiesTbl + compBlock.slice(tblEnd + 8);
  }

  code = code.slice(0, compFnStart) + compBlock + code.slice(compFnEnd);

  // Safety checks before writing
  const checks = [
    'readCompanyBankPayloadV215',
    'fillCompanyBankFieldsV215',
    'v215-company-entities-table',
    'Bank Premium (Debit Note / DN)',
    'dn-cn-premium-table',
    'function openClosingPrintModal',
    'function buildFullSlipDocumentHtml',
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  writeWithBackup(appPath, original, usesCrlf, code);
  console.log(`SUCCESS: Applied v2.15 to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v215).`);
}

// Immediately verify key unit tests (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'company_profile_bank_save_v215.test.js'),
  path.join('tests', 'unit', 'company_bank_dn_box_v214.test.js'),
  path.join('tests', 'unit', 'dn_cn_bank_opex_remark_v213.test.js'),
  path.join('tests', 'unit', 'dn_cn_bilingual_v212.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.15 & related Company Profile unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
