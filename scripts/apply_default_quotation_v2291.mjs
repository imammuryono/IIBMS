/**
 * IIBMS v2.29.1 — Frontend Patcher for Accurate Client-Side PDF Extraction (pdf.js)
 * Fixes empty Reference Wording fields on PDF upload and makes "Re-extract Wording from PDF" work reliably
 * on CID/ToUnicode fonts (Chrome/Word Save as PDF) with cross-page header/footer filtering.
 * Safely updates ONLY renderMasterDefaultQuotationView in frontend/js/app.js.
 */
import fs from 'node:fs';
import path from 'node:path';

const appJsPath = path.resolve(process.cwd(), 'frontend', 'js', 'app.js');
if (!fs.existsSync(appJsPath)) {
  console.error(`[ERROR] File not found: ${appJsPath}`);
  process.exit(1);
}

const origApp = fs.readFileSync(appJsPath, 'utf8');
const nl = origApp.includes('\r\n') ? '\r\n' : '\n';
let work = origApp.replace(/\r\n/g, '\n');

const helperInjectionAnchor = `  let uploadedFilePayload = null;
  let activePdfBlobUrl = null;`;

const helperInjectionCode = `  let uploadedFilePayload = null;
  let activePdfBlobUrl = null;
  let activePdfArrayBuffer = null;

  const ensurePdfJsLibV2291 = async () => {
    if (window.pdfjsLib && typeof window.pdfjsLib.getDocument === 'function') return window.pdfjsLib;
    await new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
    if (window.pdfjsLib?.GlobalWorkerOptions) {
      window.pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
    }
    return window.pdfjsLib;
  };

  const extractWordingFromPdfLinesV2291 = (linesInput) => {
    const result = {
      territorial_limit: '',
      extended_coverage: '',
      additional_clauses: '',
      exclude_perils: '',
      deductible: '',
    };
    const flatLines = (Array.isArray(linesInput) ? linesInput : String(linesInput || '').split(/\\r?\\n/))
      .map((l) => String(l || '').replace(/\\s+/g, ' ').trim())
      .filter(Boolean);

    const TARGET_MATCHERS = [
      { key: 'territorial_limit', re: /^territorial\\s*limit\\b\\s*:?\\s*(.*)$/i },
      { key: 'extended_coverage', re: /^extended\\s*coverage\\b\\s*:?\\s*(.*)$/i },
      { key: 'deductible', re: /^(?:deductible|own\\s*risk)\\b\\s*:?\\s*(.*)$/i },
      { key: 'additional_clauses', re: /^(?:additional\\s*clauses?|clauses?)\\b\\s*:?\\s*(.*)$/i },
      { key: 'exclude_perils', re: /^(?:exclude\\s*perils?|exclusions?)\\b\\s*:?\\s*(.*)$/i },
    ];

    const IGNORE_HEADER_FOOTER = [
      /^:+$/,
      /^sinergi\\b.*utama$/i,
      /^pt\\.?\\s*sinergi\\s+adi\\s+utama\\b/i,
      /^insurance\\s+brokers?\\s*&?\\s*consultants?/i,
      /^\\(?izin\\s+ojk\\b/i,
      /^tanggal\\s*:\\s*18\\s+april\\s+2012/i,
      /^office\\s*:?$/i,
      /^graha\\s+as\\b/i,
      /^jl\\.?\\s*prof\\.?\\s*dr\\.?\\s*soepomo/i,
      /^jakarta\\s+selatan/i,
      /^telp\\.?\\s*\\(?021\\)?/i,
      /^page\\s+\\d+\\s*(?:of\\s+\\d+)?$/i,
    ];

    const STOP_HEADINGS = [
      /^type\\s+of\\s+insurance\\b/i,
      /^insured\\s+name\\b/i,
      /^the\\s+insured\\b/i,
      /^address\\b/i,
      /^period\\s+of\\s+insurance\\b/i,
      /^insured\\s+interest\\b/i,
      /^coverage\\b/i,
      /^premium\\s+rate\\b/i,
      /^premium\\s+calculation\\b/i,
      /^security\\b/i,
      /^brokerage\\b/i,
      /^discount\\b/i,
      /^confirmed\\s+and\\s+accepted\\s+by\\b/i,
      /^signed\\s+for\\s+and\\s+on\\s+behalf\\s+of\\b/i,
    ];

    const buffers = {
      territorial_limit: [],
      extended_coverage: [],
      additional_clauses: [],
      exclude_perils: [],
      deductible: [],
    };

    let activeKey = null;
    for (const rawLine of flatLines) {
      if (IGNORE_HEADER_FOOTER.some((re) => re.test(rawLine))) continue;
      let matchedTarget = false;
      for (const tm of TARGET_MATCHERS) {
        const m = rawLine.match(tm.re);
        if (m) {
          activeKey = tm.key;
          const remainder = String(m[1] || '').replace(/^:\\s*/, '').trim();
          if (remainder) buffers[activeKey].push(remainder);
          matchedTarget = true;
          break;
        }
      }
      if (matchedTarget) continue;
      if (STOP_HEADINGS.some((re) => re.test(rawLine))) {
        activeKey = null;
        continue;
      }
      if (activeKey) {
        const cleaned = rawLine.replace(/^:\\s*/, '').trim();
        if (cleaned) buffers[activeKey].push(cleaned);
      }
    }

    for (const k of Object.keys(result)) {
      const merged = [];
      const arr = buffers[k];
      for (let i = 0; i < arr.length; i += 1) {
        if (/^\\d+\\.$/.test(arr[i]) && i + 1 < arr.length) {
          merged.push(\`\${arr[i]} \${arr[i + 1]}\`);
          i += 1;
        } else {
          merged.push(arr[i]);
        }
      }
      result[k] = merged.join('\\n').trim();
    }
    return result;
  };

  const extractWordingFromPdfArrayBufferV2291 = async (arrayBuf) => {
    const pdfjsLib = await ensurePdfJsLibV2291();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuf.slice(0) }).promise;
    const allLines = [];
    for (let p = 1; p <= pdf.numPages; p += 1) {
      const page = await pdf.getPage(p);
      const tc = await page.getTextContent();
      // Group text items into visual lines by Y coordinate (within 3pt tolerance)
      const rowsByY = [];
      for (const item of tc.items || []) {
        const str = String(item.str || '').trim();
        if (!str) continue;
        const x = Number(item.transform?.[4] ?? 0);
        const y = Number(item.transform?.[5] ?? 0);
        let row = rowsByY.find((r) => Math.abs(r.y - y) <= 3.5);
        if (!row) {
          row = { y, parts: [] };
          rowsByY.push(row);
        }
        row.parts.push({ x, str });
      }
      rowsByY.sort((a, b) => b.y - a.y);
      for (const row of rowsByY) {
        row.parts.sort((a, b) => a.x - b.x);
        const lineText = row.parts.map((pt) => pt.str).join(' ').replace(/\\s+/g, ' ').trim();
        if (lineText) allLines.push(lineText);
      }
    }
    return extractWordingFromPdfLinesV2291(allLines);
  };

  const applyExtractedWordingToInputsV2291 = (w) => {
    document.getElementById('dqTerritorialV2280').value = w.territorial_limit || '';
    document.getElementById('dqExtendedCoverageV2280').value = w.extended_coverage || '';
    document.getElementById('dqAdditionalClausesV2280').value = w.additional_clauses || '';
    document.getElementById('dqExcludePerilsV2280').value = w.exclude_perils || '';
    document.getElementById('dqDeductibleV2280').value = w.deductible || '';
  };`;

if (!work.includes('ensurePdfJsLibV2291')) {
  if (!work.includes(helperInjectionAnchor)) {
    console.error('[ERROR] Could not locate helperInjectionAnchor in frontend/js/app.js');
    process.exit(1);
  }
  work = work.replace(helperInjectionAnchor, helperInjectionCode);
  console.log('[OK] Injected client-side pdf.js extractor helpers (v2.29.1).');
}

// Replace file onchange handler to extract directly via pdf.js first, then fallback to backend
const oldFileOnchange = `    const localBlobUrl = URL.createObjectURL(file);
    setPdfPreviewBlobUrl(localBlobUrl);

    const reader = new FileReader();
    reader.onload = async () => {
      uploadedFilePayload = {
        file_name: file.name,
        file_mime: 'application/pdf',
        file_base64: String(reader.result || ''),
      };
      document.getElementById('dqFileStatusV2280').innerHTML = \`Extracting wording from PDF: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB)...\`;
      try {
        const previewRes = await apiRequest('/master/default-quotations/preview-upload', {
          method: 'POST',
          body: JSON.stringify(uploadedFilePayload),
        });
        const pd = previewRes?.data || {};
        document.getElementById('dqTerritorialV2280').value = pd.territorial_limit || '';
        document.getElementById('dqExtendedCoverageV2280').value = pd.extended_coverage || '';
        document.getElementById('dqAdditionalClausesV2280').value = pd.additional_clauses || '';
        document.getElementById('dqExcludePerilsV2280').value = pd.exclude_perils || '';
        document.getElementById('dqDeductibleV2280').value = pd.deductible || '';
        document.getElementById('dqFileStatusV2280').innerHTML = pd.warning
          ? \`Ready to save: <strong>\${escapeHtml(file.name)}</strong> — <span class="text-amber-700 font-semibold">\${escapeHtml(pd.warning)}</span>\`
          : \`Ready to save &amp; pre-filled: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB). Review or edit Reference Wording below.\`;
      } catch {
        document.getElementById('dqFileStatusV2280').innerHTML = \`Ready to save: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB). Enter or review Reference Wording below.\`;
      }
    };
    reader.readAsDataURL(file);`;

const newFileOnchange = `    const localBlobUrl = URL.createObjectURL(file);
    setPdfPreviewBlobUrl(localBlobUrl);
    const reextractBtn = document.getElementById('btnReextractPdfV2290');
    if (reextractBtn) reextractBtn.classList.remove('hidden');

    const runClientExtraction = async (arrBuf, fname, fsize) => {
      document.getElementById('dqFileStatusV2280').innerHTML = \`Extracting wording from PDF: <strong>\${escapeHtml(fname)}</strong> (\${Math.round(fsize / 1024)} KB)...\`;
      try {
        const extracted = await extractWordingFromPdfArrayBufferV2291(arrBuf);
        applyExtractedWordingToInputsV2291(extracted);
        const foundCount = Object.values(extracted).filter((v) => String(v || '').trim() !== '').length;
        document.getElementById('dqFileStatusV2280').innerHTML = foundCount > 0
          ? \`Ready to save &amp; extracted (\${foundCount}/5 sections): <strong>\${escapeHtml(fname)}</strong> (\${Math.round(fsize / 1024)} KB). Review or edit Reference Wording below.\`
          : \`Ready to save: <strong>\${escapeHtml(fname)}</strong> — <span class="text-amber-700 font-semibold">No standard wording headings detected. You can edit Reference Wording manually below.</span>\`;
      } catch {
        const previewRes = await apiRequest('/master/default-quotations/preview-upload', {
          method: 'POST',
          body: JSON.stringify(uploadedFilePayload),
        }).catch(() => null);
        const pd = previewRes?.data || {};
        applyExtractedWordingToInputsV2291(pd);
        document.getElementById('dqFileStatusV2280').innerHTML = \`Ready to save: <strong>\${escapeHtml(fname)}</strong> (\${Math.round(fsize / 1024)} KB). Review or edit Reference Wording below.\`;
      }
    };

    const reader = new FileReader();
    reader.onload = async () => {
      uploadedFilePayload = {
        file_name: file.name,
        file_mime: 'application/pdf',
        file_base64: String(reader.result || ''),
      };
      activePdfArrayBuffer = await file.arrayBuffer();
      if (reextractBtn) {
        reextractBtn.onclick = async () => {
          if (activePdfArrayBuffer) {
            await runClientExtraction(activePdfArrayBuffer, file.name, file.size);
            showToast('Reference Wording re-extracted from PDF.');
          }
        };
      }
      await runClientExtraction(activePdfArrayBuffer, file.name, file.size);
    };
    reader.readAsDataURL(file);`;

if (work.includes(oldFileOnchange)) {
  work = work.replace(oldFileOnchange, newFileOnchange);
  console.log('[OK] Updated PDF upload handler to use client-side pdf.js extraction.');
}

// Update openDefaultQuotationIntoViewer so Re-extract button uses client-side pdf.js on the loaded PDF ArrayBuffer
const oldStoredPdfBlock = `        if (reextractBtn) {
          reextractBtn.classList.remove('hidden');
          reextractBtn.onclick = () => openDefaultQuotationIntoViewer(rec.id, true);
        }
        const resp = await fetch(\`/api/master/default-quotations/\${rec.id}/download?inline=1&_ts=\${Date.now()}\`, {
          headers: getToken() ? { Authorization: \`Bearer \${getToken()}\` } : {},
        });
        if (resp.ok) {
          const buf = await resp.arrayBuffer();
          const blob = new Blob([buf], { type: 'application/pdf' });
          setPdfPreviewBlobUrl(URL.createObjectURL(blob));
        } else {
          setPdfPreviewBlobUrl(null);
        }`;

const newStoredPdfBlock = `        const resp = await fetch(\`/api/master/default-quotations/\${rec.id}/download?inline=1&_ts=\${Date.now()}\`, {
          headers: getToken() ? { Authorization: \`Bearer \${getToken()}\` } : {},
        });
        if (resp.ok) {
          const buf = await resp.arrayBuffer();
          activePdfArrayBuffer = buf;
          const blob = new Blob([buf], { type: 'application/pdf' });
          setPdfPreviewBlobUrl(URL.createObjectURL(blob));
          if (forceReextract) {
            try {
              const extracted = await extractWordingFromPdfArrayBufferV2291(buf);
              applyExtractedWordingToInputsV2291(extracted);
              showToast('Reference Wording re-extracted from PDF.');
            } catch {}
          }
          if (reextractBtn) {
            reextractBtn.classList.remove('hidden');
            reextractBtn.onclick = async () => {
              if (!activePdfArrayBuffer) return;
              try {
                const extracted = await extractWordingFromPdfArrayBufferV2291(activePdfArrayBuffer);
                applyExtractedWordingToInputsV2291(extracted);
                showToast('Reference Wording re-extracted from PDF.');
              } catch (err) {
                showToast(\`Re-extract failed: \${err.message || 'Unable to read PDF'}\`, 'error');
              }
            };
          }
        } else {
          activePdfArrayBuffer = null;
          setPdfPreviewBlobUrl(null);
          if (reextractBtn) reextractBtn.classList.add('hidden');
        }`;

if (work.includes(oldStoredPdfBlock)) {
  work = work.replace(oldStoredPdfBlock, newStoredPdfBlock);
  console.log('[OK] Wired Re-extract Wording from PDF button to client-side pdf.js extractor.');
}

const backupPath = `${appJsPath}.bak_v2291`;
fs.writeFileSync(backupPath, origApp, 'utf8');
fs.writeFileSync(appJsPath, nl === '\r\n' ? work.replace(/\n/g, '\r\n') : work, 'utf8');
console.log(`[SUCCESS] Patched ${appJsPath} (v2.29.1). Backup saved at ${backupPath}`);
