/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.21.1:
 * Removes `partner_id` / customer code from auto-generated Quotation Slip (QS) & Placing Slip (PS)
 * PDF save filenames and ensures QQ name is formatted cleanly as `QQ <name>`:
 *   - Placing Slip   : `PS Motor Vehicle Insurance PT. BCA Finance Indonesia QQ Ngadiman Sastro`
 *   - Quotation Slip : `QS Motor Vehicle Insurance PT. BCA Finance Indonesia QQ Ngadiman Sastro`
 *
 * Root cause fixed:
 * - In v2.21, `openPrintWindowForSlip()` read `liveClientName` from
 *   `document.getElementById('client')?.selectedOptions?.[0]?.textContent`, which displays
 *   `<partner_id> - <Client Name>` (or `<Client Name> (<partner_id>)`).
 *
 * Fix:
 * 1. Resolves `liveClientName` directly from `allCustomers` / `lookups.customers` by selected
 *    `client` ID (`liveClientObj.name`) in `openPrintWindowForSlip()`, with a safe regex fallback
 *    that strips any leading/trailing `partner_id` or code token.
 * 2. Enhances `buildDocumentSaveFilename()` to:
 *    - Strip any accidental leading/trailing partner_id / code token from `client` and `cob`.
 *    - Prefix `QQ ` automatically when `qq` is provided without `QQ` (e.g. `Ngadiman Sastro` ->
 *      `QQ Ngadiman Sastro`), while avoiding duplicate `QQ` if already present.
 * 3. Keeps all other working features (DN/CN, v2.20 multi-page PDF header/footer spacer table,
 *    v2.19 PDF layout sync, v2.18 hidden Sec. Code, v2.17 slip preview, v2.16 QR signature &
 *    blue 6px rp#N footer, Company Profile, Reports, RBAC) 100% untouched.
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
  const backupPath = `${filePath}.bak.v2211`;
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

const appPath = path.join(cwd, 'frontend', 'js', 'app.js');
{
  const { original, usesCrlf, text } = readNormalized(appPath);
  let code = text;

  // 1. Upgrade buildDocumentSaveFilename() to strip partner_id / code prefixes and normalize `QQ <name>`
  {
    const fnStart = code.indexOf('function buildDocumentSaveFilename(');
    if (fnStart === -1) {
      console.error('ERROR: Could not locate buildDocumentSaveFilename() in frontend/js/app.js. Please apply v2.21 first.');
      process.exit(1);
    }
    const fnEnd = findFunctionEnd(code, fnStart);
    if (fnEnd === -1) {
      console.error('ERROR: Could not parse buildDocumentSaveFilename() boundaries.');
      process.exit(1);
    }

    const upgradedHelper = `function buildDocumentSaveFilename(prefix, { cob = '', client = '', qq = '', fallback = '' } = {}) {
  const stripLeadingCode = (val) => String(val || '')
    .replace(/^\\s*(?:[A-Z]{1,8}[._/-]?\\d[A-Z0-9._/-]*|\\d{2,})\\s*[-–—|:]\\s*/i, '')
    .replace(/\\s*\\(\\s*[A-Z]{1,8}[._/-]?\\d[A-Z0-9._/-]*\\s*\\)\\s*$/i, '')
    .trim();
  const sanitizePart = (val) => {
    const cleaned = String(val || '')
      .replace(/[\\\\/:*?"<>|]+/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
    return (!cleaned || cleaned === '-') ? '' : cleaned;
  };
  const p = sanitizePart(prefix).toUpperCase();
  const cobPart = sanitizePart(stripLeadingCode(cob));
  const clientPart = sanitizePart(stripLeadingCode(client));
  let qqPart = sanitizePart(qq);
  if (qqPart) {
    const qqBody = qqPart.replace(/^q\\.?\\s*q\\.?\\s+/i, '').trim();
    if (!qqBody || qqBody === '-') {
      qqPart = '';
    } else if (clientPart && clientPart.toLowerCase().includes(qqBody.toLowerCase())) {
      qqPart = '';
    } else {
      qqPart = \`QQ \${qqBody}\`;
    }
  }
  const parts = [p, cobPart, clientPart, qqPart].filter(Boolean);
  if (parts.length > 1) return parts.join(' ');
  const fb = sanitizePart(fallback);
  return fb || p || 'IIBMS Document';
}`;

    code = code.slice(0, fnStart) + upgradedHelper + code.slice(fnEnd);
  }

  // 2. Update liveClientName inside openPrintWindowForSlip() to look up pure client.name (never partner_id)
  {
    const liveStart = code.indexOf('const openPrintWindowForSlip = ');
    const liveEnd = findFunctionEnd(code, liveStart);
    if (liveStart === -1 || liveEnd === -1) {
      console.error('ERROR: Could not locate openPrintWindowForSlip() in frontend/js/app.js');
      process.exit(1);
    }
    let liveBlock = code.slice(liveStart, liveEnd);
    const oldLiveClientLine = "const liveClientName = String(document.getElementById('client')?.selectedOptions?.[0]?.textContent || '').trim();";
    const newLiveClientBlock = `const liveClientId = document.getElementById('client')?.value || '';
    const liveClientLookup = (Array.isArray(allCustomers) ? allCustomers : (lookups?.customers || []))
      .find((c) => String(c.id) === String(liveClientId));
    const liveClientName = String(
      liveClientLookup?.name
      || document.getElementById('client')?.selectedOptions?.[0]?.textContent
      || ''
    ).trim();`;

    if (liveBlock.includes(oldLiveClientLine)) {
      liveBlock = liveBlock.replace(oldLiveClientLine, newLiveClientBlock);
      code = code.slice(0, liveStart) + liveBlock + code.slice(liveEnd);
    } else if (!liveBlock.includes('const liveClientLookup =')) {
      console.error('ERROR: Could not locate liveClientName declaration in openPrintWindowForSlip().');
      process.exit(1);
    }
  }

  // 3. Also ensure openHistoricalSlipWindow() resolves pure client.name cleanly without partner_id
  {
    const histStart = code.indexOf('async function openHistoricalSlipWindow(');
    const histEnd = findFunctionEnd(code, histStart);
    if (histStart !== -1 && histEnd !== -1) {
      let histBlock = code.slice(histStart, histEnd);
      if (histBlock.includes("client: rec.client_name || '',")) {
        histBlock = histBlock.replace(
          "client: rec.client_name || '',",
          "client: (Array.isArray(lookups?.customers) ? (lookups.customers.find((c) => String(c.id) === String(rec.client_id))?.name || rec.client_name) : rec.client_name) || '',"
        );
        code = code.slice(0, histStart) + histBlock + code.slice(histEnd);
      }
    }
  }

  // Safety checks before writing
  const checks = [
    'const stripLeadingCode = (val) =>',
    'qqPart = `QQ ${qqBody}`;',
    'const liveClientLookup =',
    "buildDocumentSaveFilename(stageVal === 'INSURER_PLACING' ? 'PS' : 'QS'",
    "buildDocumentSaveFilename(isPlacing ? 'PS' : 'QS'",
    "buildDocumentSaveFilename(isDn ? 'DN' : 'CN'",
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  if (code !== text) {
    writeWithBackup(appPath, original, usesCrlf, code);
    console.log(`SUCCESS: Applied v2.21.1 partner_id removal & QQ formatting on QS/PS auto-save filenames in frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v2211).`);
  } else {
    console.log('INFO: frontend/js/app.js already has v2.21.1 partner_id removal & QQ formatting.');
  }
}

// Immediately verify auto_save_filename_v221.test.js and related tests (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'auto_save_filename_v221.test.js'),
  path.join('tests', 'unit', 'slip_multipage_pdf_header_v220.test.js'),
  path.join('tests', 'unit', 'pdf_print_layout_sync_v219.test.js'),
  path.join('tests', 'unit', 'hide_seccode_print_v218.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.21.1 & related document output unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
