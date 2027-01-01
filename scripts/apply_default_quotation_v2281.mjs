/**
 * IIBMS v2.28.1 — Frontend Patcher for Master Default Quotation Precision Extraction & Clickable Master File
 * Updates ONLY renderMasterDefaultQuotationView and syncTabWordFromMasterDefaultQuotationV2280 in frontend/js/app.js.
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

// 1. Make Master File column clickable in Master Default Quotation List
const oldFileCell = `<td class="px-4 py-3 font-mono text-blue-800">\${escapeHtml(r.file_name || '(Editor Only)')}</td>`;
const newFileCell = `<td class="px-4 py-3 font-mono text-blue-800">
                    <button type="button" data-open-dq-file="\${r.id}" class="btn-open-dq-file text-blue-800 hover:text-blue-600 hover:underline text-left font-mono font-semibold" title="Klik untuk membuka &amp; mengedit dokumen Word di Document View &amp; Editor">
                      <i class="fas fa-file-word mr-1 text-blue-600"></i>\${escapeHtml(r.file_name || '(Editor Only)')}
                    </button>
                  </td>`;

if (work.includes(oldFileCell)) {
  work = work.replace(oldFileCell, newFileCell);
  console.log('[OK] Made Master File (.doc/.docx) column clickable.');
}

// 2. Clear initial default values on 5 Wording Rujukan inputs (empty when not extracted)
const wordingClearReplacements = [
  ['value="\${escapeHtml(generalDef.territorial)}" class="form-input text-xs" />', 'value="" placeholder="Otomatis diekstrak dari dokumen Word (kosong jika tidak ada)" class="form-input text-xs" />'],
  ['value="\${escapeHtml(generalDef.exclude_perils)}" class="form-input text-xs" />', 'value="" placeholder="Otomatis diekstrak dari dokumen Word (kosong jika tidak ada)" class="form-input text-xs" />'],
  ['<textarea id="dqExtendedCoverageV2280" rows="5" class="form-input font-mono text-[11px]">\${escapeHtml(generalDef.extended_coverage)}</textarea>', '<textarea id="dqExtendedCoverageV2280" rows="5" placeholder="Otomatis diekstrak dari dokumen Word (kosong jika tidak ada)" class="form-input font-mono text-[11px]"></textarea>'],
  ['<textarea id="dqDeductibleV2280" rows="5" class="form-input font-mono text-[11px]">\${escapeHtml(generalDef.deductible)}</textarea>', '<textarea id="dqDeductibleV2280" rows="5" placeholder="Otomatis diekstrak dari dokumen Word (kosong jika tidak ada)" class="form-input font-mono text-[11px]"></textarea>'],
  ['<textarea id="dqAdditionalClausesV2280" rows="6" class="form-input font-mono text-[11px]">\${escapeHtml(generalDef.additional_clauses)}</textarea>', '<textarea id="dqAdditionalClausesV2280" rows="6" placeholder="Otomatis diekstrak dari dokumen Word (kosong jika tidak ada)" class="form-input font-mono text-[11px]"></textarea>'],
];
for (const [fromS, toS] of wordingClearReplacements) {
  if (work.includes(fromS)) work = work.replace(fromS, toS);
}

// 3. Wire preview-upload on file selection so Document View & Editor + 5 Wording Rujukan populate immediately
const oldFileOnload = `    reader.onload = () => {
      uploadedFilePayload = {
        file_name: file.name,
        file_mime: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        file_base64: String(reader.result || ''),
      };
      document.getElementById('dqFileStatusV2280').innerHTML = \`File siap disimpan: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB)\`;
    };`;

const newFileOnload = `    reader.onload = async () => {
      uploadedFilePayload = {
        file_name: file.name,
        file_mime: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        file_base64: String(reader.result || ''),
      };
      document.getElementById('dqFileStatusV2280').innerHTML = \`Memproses dokumen: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB)...\`;
      try {
        const previewRes = await apiRequest('/master/default-quotations/preview-upload', {
          method: 'POST',
          body: JSON.stringify(uploadedFilePayload),
        });
        const pd = previewRes?.data || {};
        document.getElementById('dqDocumentEditorV2280').innerHTML = pd.document_html || '';
        document.getElementById('dqTerritorialV2280').value = pd.territorial_limit || '';
        document.getElementById('dqExtendedCoverageV2280').value = pd.extended_coverage || '';
        document.getElementById('dqAdditionalClausesV2280').value = pd.additional_clauses || '';
        document.getElementById('dqExcludePerilsV2280').value = pd.exclude_perils || '';
        document.getElementById('dqDeductibleV2280').value = pd.deductible || '';
        document.getElementById('dqFileStatusV2280').innerHTML = pd.warning
          ? \`File siap disimpan: <strong>\${escapeHtml(file.name)}</strong> — <span class="text-amber-700 font-semibold">\${escapeHtml(pd.warning)}</span>\`
          : \`File siap disimpan &amp; terekstrak presisi: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB)\`;
      } catch (err) {
        document.getElementById('dqFileStatusV2280').innerHTML = \`File siap disimpan: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB)\`;
      }
    };`;

if (work.includes(oldFileOnload)) {
  work = work.replace(oldFileOnload, newFileOnload);
  console.log('[OK] Wired automatic .docx/.doc preview & precision extraction on file upload.');
}

// 4. Wire click on both Master File column (.btn-open-dq-file) and View/Edit (.btn-view-dq) to fetch /content
const oldViewHandler = `  document.querySelectorAll('.btn-view-dq').forEach((btn) => {
    btn.onclick = () => {
      const rec = rows.find((x) => String(x.id) === String(btn.dataset.viewDq));
      if (!rec) return;
      document.getElementById('dqIdV2280').value = rec.id;
      const insType = rec.insurance_type || 'GI';
      document.getElementById('dqTypeV2280').value = insType;
      populateCob(insType, rec.lob_id);
      populateSubCob(rec.lob_id, rec.sub_lob_id);
      document.getElementById('dqDocumentEditorV2280').innerHTML = rec.document_html || '';
      document.getElementById('dqTerritorialV2280').value = rec.territorial_limit || '';
      document.getElementById('dqExtendedCoverageV2280').value = rec.extended_coverage || '';
      document.getElementById('dqAdditionalClausesV2280').value = rec.additional_clauses || '';
      document.getElementById('dqExcludePerilsV2280').value = rec.exclude_perils || '';
      document.getElementById('dqDeductibleV2280').value = rec.deductible || '';
      document.getElementById('dqFileStatusV2280').innerHTML = rec.file_name
        ? \`File tersimpan: <strong>\${escapeHtml(rec.file_name)}</strong> (upload file baru untuk mengganti)\`
        : 'Belum ada file .doc/.docx terlampir.';
      document.getElementById('defQuotModeBadgeV2280').textContent = \`Mode: View & Edit (\${rec.sub_cob_code || rec.cob_code} • v\${rec.version_no || 1})\`;
      document.getElementById('defaultQuotationFormV2280').scrollIntoView({ behavior: 'smooth', block: 'start' });
    };
  });`;

const newViewHandler = `  const openDefaultQuotationIntoEditor = async (dqId) => {
    try {
      const res = await apiRequest(\`/master/default-quotations/\${dqId}/content?_ts=\${Date.now()}\`, { cache: 'no-store' });
      const rec = res?.data;
      if (!rec) return;
      document.getElementById('dqIdV2280').value = rec.id;
      const insType = rec.insurance_type || 'GI';
      document.getElementById('dqTypeV2280').value = insType;
      populateCob(insType, rec.lob_id);
      populateSubCob(rec.lob_id, rec.sub_lob_id);
      document.getElementById('dqDocumentEditorV2280').innerHTML = rec.document_html || '';
      document.getElementById('dqTerritorialV2280').value = rec.territorial_limit || '';
      document.getElementById('dqExtendedCoverageV2280').value = rec.extended_coverage || '';
      document.getElementById('dqAdditionalClausesV2280').value = rec.additional_clauses || '';
      document.getElementById('dqExcludePerilsV2280').value = rec.exclude_perils || '';
      document.getElementById('dqDeductibleV2280').value = rec.deductible || '';
      document.getElementById('dqFileStatusV2280').innerHTML = rec.file_name
        ? \`File tersimpan: <strong>\${escapeHtml(rec.file_name)}</strong>\${rec.warning ? \` — <span class="text-amber-700 font-semibold">\${escapeHtml(rec.warning)}</span>\` : ' (upload file baru untuk mengganti)'}\`
        : 'Belum ada file .doc/.docx terlampir.';
      document.getElementById('defQuotModeBadgeV2280').textContent = \`Mode: View & Edit (\${rec.sub_cob_code || rec.cob_code} • v\${rec.version_no || 1})\`;
      document.getElementById('dqDocumentEditorV2280').scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('dqDocumentEditorV2280').focus();
    } catch (err) {
      showToast(\`[\${err.code || 'ERROR'}] \${err.message}\`, 'error');
    }
  };

  document.querySelectorAll('.btn-view-dq').forEach((btn) => {
    btn.onclick = () => openDefaultQuotationIntoEditor(btn.dataset.viewDq);
  });

  document.querySelectorAll('.btn-open-dq-file').forEach((btn) => {
    btn.onclick = () => openDefaultQuotationIntoEditor(btn.dataset.openDqFile);
  });`;

if (work.includes(oldViewHandler)) {
  work = work.replace(oldViewHandler, newViewHandler);
  console.log('[OK] Wired clickable Master File & View/Edit to load Word document into Document View & Editor.');
}

// 5. Ensure syncTabWordFromMasterDefaultQuotationV2280 preserves empty fields when Master Default Quotation exists
const oldSyncApply = `    const applyWordingToTab = (w) => {
      const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
      setVal('wqTerritorial', w.territorial_limit ?? w.territorial ?? fallback.territorial);
      setVal('wqExcludePerils', w.exclude_perils ?? fallback.exclude_perils);
      setVal('wqExtendedCoverage', w.extended_coverage ?? fallback.extended_coverage);
      setVal('wqDeductible', w.deductible ?? fallback.deductible);
      setVal('wqAdditionalClauses', w.additional_clauses ?? fallback.additional_clauses);
    };`;

const newSyncApply = `    const applyWordingToTab = (w, isMasterRecord = false) => {
      const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
      if (isMasterRecord) {
        setVal('wqTerritorial', w.territorial_limit || '');
        setVal('wqExcludePerils', w.exclude_perils || '');
        setVal('wqExtendedCoverage', w.extended_coverage || '');
        setVal('wqDeductible', w.deductible || '');
        setVal('wqAdditionalClauses', w.additional_clauses || '');
      } else {
        setVal('wqTerritorial', w.territorial_limit ?? w.territorial ?? fallback.territorial);
        setVal('wqExcludePerils', w.exclude_perils ?? fallback.exclude_perils);
        setVal('wqExtendedCoverage', w.extended_coverage ?? fallback.extended_coverage);
        setVal('wqDeductible', w.deductible ?? fallback.deductible);
        setVal('wqAdditionalClauses', w.additional_clauses ?? fallback.additional_clauses);
      }
    };`;

if (work.includes(oldSyncApply)) {
  work = work.replace(oldSyncApply, newSyncApply);
  work = work.replace('applyWordingToTab(res.data);', 'applyWordingToTab(res.data, true);');
  console.log('[OK] Updated Tab Word sync to preserve empty fields when absent in Master Default Quotation.');
}

const backupPath = `${appJsPath}.bak_v2281`;
fs.writeFileSync(backupPath, origApp, 'utf8');
fs.writeFileSync(appJsPath, nl === '\r\n' ? work.replace(/\n/g, '\r\n') : work, 'utf8');
console.log(`[SUCCESS] Patched ${appJsPath} (v2.28.1). Backup saved at ${backupPath}`);
