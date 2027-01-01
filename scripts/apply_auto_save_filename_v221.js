/**
 * Surgical, CRLF/LF-safe, idempotent patcher for IIBMS v2.21:
 * Automatically generates clean space-separated PDF save filenames (via print window `<title>`)
 * across all 4 system outputs so users never have to type filenames manually:
 *   1. Quotation Slip : `QS <COB> <Client> <QQ name>`
 *   2. Placing Slip   : `PS <COB> <Client> <QQ name>`
 *   3. Debit Note     : `DN <COB> <Client> <QQ name>`
 *   4. Credit Note    : `CN <COB> <Client> <QQ name>`
 *
 * Rules:
 * - Parts are separated by a single space (` `).
 * - Strips Windows-illegal filename characters (`\ / : * ? " < > |`) and collapses extra spaces.
 * - Cleanly omits empty or `-` parts (e.g. if QQ name is empty) and avoids duplicating QQ if
 *   already embedded inside Client name.
 * - Preserves 100% of existing features (v2.20 multi-page PDF header/footer spacer table,
 *   v2.19 PDF print sync, v2.18 hidden Sec. Code, v2.17 slip preview fix, v2.16 QR signature
 *   & blue 6px rp#N footer, v2.15 Company Profile, v2.14.1 DN/CN border, Reports, RBAC).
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
  const backupPath = `${filePath}.bak.v221`;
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

  // 1. Insert buildDocumentSaveFilename() helper right before buildAuthorizedSignatureQrHtml()
  if (!code.includes('function buildDocumentSaveFilename(')) {
    const helperCode = `// ==================== AUTO SAVE PDF FILENAME HELPER (v2.21) ====================
function buildDocumentSaveFilename(prefix, { cob = '', client = '', qq = '', fallback = '' } = {}) {
  const sanitizePart = (val) => {
    const cleaned = String(val || '')
      .replace(/[\\\\/:*?"<>|]+/g, ' ')
      .replace(/\\s+/g, ' ')
      .trim();
    return (!cleaned || cleaned === '-') ? '' : cleaned;
  };
  const p = sanitizePart(prefix).toUpperCase();
  const cobPart = sanitizePart(cob);
  const clientPart = sanitizePart(client);
  let qqPart = sanitizePart(qq);
  if (qqPart && clientPart && clientPart.toLowerCase().includes(qqPart.toLowerCase())) {
    qqPart = '';
  }
  const parts = [p, cobPart, clientPart, qqPart].filter(Boolean);
  if (parts.length > 1) return parts.join(' ');
  const fb = sanitizePart(fallback);
  return fb || p || 'IIBMS Document';
}

`;
    const anchor = code.indexOf('function buildAuthorizedSignatureQrHtml(');
    if (anchor === -1) {
      console.error('ERROR: Could not locate buildAuthorizedSignatureQrHtml() in frontend/js/app.js');
      process.exit(1);
    }
    code = code.slice(0, anchor) + helperCode + code.slice(anchor);
  }

  // 2. Wire auto filename into printBillingNoteDocument() (DN & CN)
  {
    const pbnStart = code.indexOf('async function printBillingNoteDocument(');
    const pbnEnd = findFunctionEnd(code, pbnStart);
    if (pbnStart === -1 || pbnEnd === -1) {
      console.error('ERROR: Could not locate printBillingNoteDocument() in frontend/js/app.js');
      process.exit(1);
    }
    let pbnBlock = code.slice(pbnStart, pbnEnd);
    const oldDnCnTitle = '<title>${escapeHtml(docTitleEn)} - ${escapeHtml(note.note_number)}</title>';
    if (pbnBlock.includes(oldDnCnTitle)) {
      const injectDecl = `const autoSaveTitle = buildDocumentSaveFilename(isDn ? 'DN' : 'CN', {
      cob: cobPart,
      client: clientNameClean,
      qq: qqClean,
      fallback: \`\${docTitleEn} \${note.note_number || ''}\`,
    });
    const html = \`<!DOCTYPE html><html><head><title>\${escapeHtml(autoSaveTitle)}</title>`;
      pbnBlock = pbnBlock.replace(
        `const html = \`<!DOCTYPE html><html><head>${oldDnCnTitle}`,
        injectDecl
      );
      code = code.slice(0, pbnStart) + pbnBlock + code.slice(pbnEnd);
    } else if (!pbnBlock.includes("buildDocumentSaveFilename(isDn ? 'DN' : 'CN'")) {
      console.error('ERROR: Could not locate DN/CN <title> tag inside printBillingNoteDocument().');
      process.exit(1);
    }
  }

  // 3. Wire auto filename into openHistoricalSlipWindow() (Historical QS & PS)
  {
    const histStart = code.indexOf('async function openHistoricalSlipWindow(');
    const histEnd = findFunctionEnd(code, histStart);
    if (histStart === -1 || histEnd === -1) {
      console.error('ERROR: Could not locate openHistoricalSlipWindow() in frontend/js/app.js');
      process.exit(1);
    }
    let histBlock = code.slice(histStart, histEnd);
    const oldHistTitle = '<title>${escapeHtml(docTitle)} - ${escapeHtml(rec.reg_no || \'-\')}</title>';
    if (histBlock.includes(oldHistTitle)) {
      const injectDecl = `const histCobLookup = Array.isArray(lookups?.lobs)
    ? lookups.lobs.find((c) => String(c.id) === String(rec.cob_id))
    : null;
  const histCobName = String(rec.cob_name || histCobLookup?.name || rec.cob_code || histCobLookup?.code || '').trim();
  const autoSaveTitle = buildDocumentSaveFilename(isPlacing ? 'PS' : 'QS', {
    cob: histCobName,
    client: rec.client_name || '',
    qq: rec.client_qq || '',
    fallback: \`\${docTitle} \${rec.reg_no || ''}\`,
  });
  const html = \`<!DOCTYPE html><html><head><title>\${escapeHtml(autoSaveTitle)}</title>`;
      histBlock = histBlock.replace(
        `const html = \`<!DOCTYPE html><html><head>${oldHistTitle}`,
        injectDecl
      );
      code = code.slice(0, histStart) + histBlock + code.slice(histEnd);
    } else if (!histBlock.includes("buildDocumentSaveFilename(isPlacing ? 'PS' : 'QS'")) {
      console.error('ERROR: Could not locate Historical Slip <title> tag inside openHistoricalSlipWindow().');
      process.exit(1);
    }
  }

  // 4. Wire auto filename into openPrintWindowForSlip() (Live QS & PS)
  {
    const liveStart = code.indexOf('const openPrintWindowForSlip = ');
    const liveEnd = findFunctionEnd(code, liveStart);
    if (liveStart === -1 || liveEnd === -1) {
      console.error('ERROR: Could not locate openPrintWindowForSlip() in frontend/js/app.js');
      process.exit(1);
    }
    let liveBlock = code.slice(liveStart, liveEnd);
    const oldLiveTitle = '<title>${escapeHtml(docTitle)}</title>';
    if (liveBlock.includes(oldLiveTitle)) {
      const injectDecl = `const liveCobId = typeof getCurrentCobId === 'function'
      ? getCurrentCobId()
      : (document.getElementById('cob')?.value || document.getElementById('cobId')?.value || '');
    const liveCobLookup = Array.isArray(lookups?.lobs)
      ? lookups.lobs.find((c) => String(c.id) === String(liveCobId))
      : null;
    const liveCobName = String(
      liveCobLookup?.name
      || document.getElementById('cob')?.selectedOptions?.[0]?.textContent
      || document.getElementById('cobId')?.selectedOptions?.[0]?.textContent
      || ''
    ).trim();
    const liveClientName = String(document.getElementById('client')?.selectedOptions?.[0]?.textContent || '').trim();
    const liveQqName = String(
      document.getElementById('clientQq')?.value
      || document.getElementById('qq')?.value
      || document.getElementById('clientQQ')?.value
      || document.querySelector('[name="client_qq"]')?.value
      || ''
    ).trim();
    const autoSaveTitle = buildDocumentSaveFilename(stageVal === 'INSURER_PLACING' ? 'PS' : 'QS', {
      cob: liveCobName,
      client: liveClientName,
      qq: liveQqName,
      fallback: docTitle,
    });
    w.document.open();`;
      liveBlock = liveBlock
        .replace('w.document.open();', injectDecl)
        .replace(oldLiveTitle, '<title>${escapeHtml(autoSaveTitle)}</title>');
      code = code.slice(0, liveStart) + liveBlock + code.slice(liveEnd);
    } else if (!liveBlock.includes("buildDocumentSaveFilename(stageVal === 'INSURER_PLACING' ? 'PS' : 'QS'")) {
      console.error('ERROR: Could not locate Live Slip <title> tag inside openPrintWindowForSlip().');
      process.exit(1);
    }
  }

  // Safety checks before writing
  const checks = [
    'function buildDocumentSaveFilename(',
    "buildDocumentSaveFilename(isDn ? 'DN' : 'CN'",
    "buildDocumentSaveFilename(isPlacing ? 'PS' : 'QS'",
    "buildDocumentSaveFilename(stageVal === 'INSURER_PLACING' ? 'PS' : 'QS'",
    '<title>${escapeHtml(autoSaveTitle)}</title>',
    '<table class="print-page-frame">',
    'function buildPrintLetterheadPageCss()',
  ];
  for (const chk of checks) {
    if (!code.includes(chk)) {
      console.error('ERROR: Post-patch safety check failed for:', chk);
      process.exit(1);
    }
  }

  if (code !== text) {
    writeWithBackup(appPath, original, usesCrlf, code);
    console.log(`SUCCESS: Applied v2.21 automatic PDF save filename rules (QS/PS/DN/CN + COB + Client + QQ) to frontend/js/app.js (EOL: ${usesCrlf ? 'CRLF' : 'LF'}, backup: frontend/js/app.js.bak.v221).`);
  } else {
    console.log('INFO: frontend/js/app.js already has v2.21 automatic PDF save filename rules.');
  }
}

// Immediately verify related unit tests (Node v24 Windows-safe)
const verifyTests = [
  path.join('tests', 'unit', 'auto_save_filename_v221.test.js'),
  path.join('tests', 'unit', 'slip_multipage_pdf_header_v220.test.js'),
  path.join('tests', 'unit', 'pdf_print_layout_sync_v219.test.js'),
  path.join('tests', 'unit', 'hide_seccode_print_v218.test.js'),
  path.join('tests', 'unit', 'slip_preview_seccode_v217.test.js'),
  path.join('tests', 'unit', 'print_signature_security_v216.test.js'),
].filter((p) => fs.existsSync(path.join(cwd, p)));

if (verifyTests.length > 0) {
  console.log('\nVerifying v2.21 & related document output unit tests...');
  const res = spawnSync(process.execPath, ['--test', ...verifyTests], {
    cwd,
    stdio: 'inherit',
  });
  process.exit(res.status ?? 0);
}
