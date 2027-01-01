/**
 * IIBMS v2.29.0 — Frontend Patcher (Option A: Upload PDF + Native PDF Viewer + Editable Reference Wording)
 * 1) Updates renderMasterDefaultQuotationView in frontend/js/app.js for PDF upload, inline native PDF viewer (650px),
 *    best-effort PDF text extraction, and 5 editable Reference Wording fields for Tab Word.
 * 2) Archives superseded v2.28.x .docx-specific unit tests so `npm test` runs cleanly with 0 failures.
 */
import fs from 'node:fs';
import path from 'node:path';

// 1. Archive superseded v2.28.x .docx unit tests so they do not conflict with Option A (PDF)
const supersededTests = [
  'default_quotation_v2280.test.js',
  'default_quotation_v2281.test.js',
  'default_quotation_v2282.test.js',
  'default_quotation_v2283.test.js',
  'default_quotation_v2284.test.js',
];
const archiveDir = path.resolve(process.cwd(), 'tests', '_archived_docx_v228x');
for (const fname of supersededTests) {
  const srcTest = path.resolve(process.cwd(), 'tests', fname);
  if (fs.existsSync(srcTest)) {
    fs.mkdirSync(archiveDir, { recursive: true });
    fs.renameSync(srcTest, path.join(archiveDir, `${fname}.bak`));
    console.log(`[OK] Archived superseded test: tests/${fname}`);
  }
}

// 2. Patch frontend/js/app.js
const appJsPath = path.resolve(process.cwd(), 'frontend', 'js', 'app.js');
if (!fs.existsSync(appJsPath)) {
  console.error(`[ERROR] File not found: ${appJsPath}`);
  process.exit(1);
}

const origApp = fs.readFileSync(appJsPath, 'utf8');
const nl = origApp.includes('\r\n') ? '\r\n' : '\n';
let work = origApp.replace(/\r\n/g, '\n');

const startMarker = 'async function renderMasterDefaultQuotationView(container) {';
const endMarker = '\nfunction renderComplianceModuleView(container, name, desc) {';

const startIdx = work.indexOf(startMarker);
const endIdx = work.indexOf(endMarker, startIdx);

if (startIdx === -1 || endIdx === -1) {
  console.error('[ERROR] Could not locate renderMasterDefaultQuotationView boundaries in frontend/js/app.js');
  process.exit(1);
}

const newFn = `async function renderMasterDefaultQuotationView(container) {
  const [dqRes, lookupsRes] = await Promise.all([
    apiRequest('/master/default-quotations?_ts=' + Date.now(), { cache: 'no-store' }).catch(() => ({ data: [] })),
    (Array.isArray(lookups?.lobs) && Array.isArray(lookups?.sub_lobs))
      ? Promise.resolve({ data: lookups })
      : apiRequest('/master/lookups').catch(() => ({ data: null })),
  ]);
  if (lookupsRes?.data) lookups = { ...lookups, ...lookupsRes.data };
  const allCobs = lookups.lobs || [];
  const allSubCobs = lookups.sub_lobs || [];
  const rows = Array.isArray(dqRes.data) ? dqRes.data : [];

  let uploadedFilePayload = null;
  let activePdfBlobUrl = null;

  const setPdfPreviewBlobUrl = (blobUrl) => {
    if (activePdfBlobUrl && activePdfBlobUrl !== blobUrl) {
      try { URL.revokeObjectURL(activePdfBlobUrl); } catch {}
    }
    activePdfBlobUrl = blobUrl || null;
    const frame = document.getElementById('dqPdfViewerFrameV2290');
    const emptyEl = document.getElementById('dqPdfViewerEmptyV2290');
    const openBtn = document.getElementById('btnOpenPdfNewTabV2290');
    if (activePdfBlobUrl) {
      if (frame) {
        frame.src = activePdfBlobUrl;
        frame.classList.remove('hidden');
      }
      if (emptyEl) emptyEl.classList.add('hidden');
      if (openBtn) {
        openBtn.href = activePdfBlobUrl;
        openBtn.classList.remove('hidden');
      }
    } else {
      if (frame) {
        frame.src = 'about:blank';
        frame.classList.add('hidden');
      }
      if (emptyEl) emptyEl.classList.remove('hidden');
      if (openBtn) openBtn.classList.add('hidden');
    }
  };

  container.innerHTML = \`
    <div class="mb-6 flex flex-wrap justify-between items-center gap-3">
      <div>
        <h1 class="text-2xl font-bold text-gray-800"><i class="fas fa-file-pdf text-red-600 mr-2"></i>Master Default Quotation</h1>
        <p class="text-gray-600 text-sm">Manage Master Quotation PDF documents by COB &amp; Sub COB with editable Reference Wording for Tab Word in Registration Quotation.</p>
      </div>
      <button type="button" id="btnResetDefQuotV2280" class="btn-secondary text-xs">
        <i class="fas fa-plus mr-1 text-blue-600"></i>New Master Quotation
      </button>
    </div>

    <div class="bg-white rounded-xl shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
        <h3 class="font-bold text-gray-800"><i class="fas fa-upload mr-2 text-blue-600"></i>Upload Master Quotation (.pdf) &amp; Manage Reference Wording</h3>
        <span id="defQuotModeBadgeV2280" class="text-xs font-semibold px-2.5 py-1 rounded bg-blue-50 text-blue-800">Mode: Add / Upload Master Quotation</span>
      </div>
      <form id="defaultQuotationFormV2280" class="p-6 space-y-5 text-xs">
        <input type="hidden" id="dqIdV2280" />
        <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label class="form-label" for="dqTypeV2280">Insurance Type</label>
            <select id="dqTypeV2280" class="form-input text-xs">
              <option value="">All Types</option>
              <option value="GI" selected>General Insurance (GI)</option>
              <option value="LI">Life Insurance (LI)</option>
            </select>
          </div>
          <div>
            <label class="form-label" for="dqCobV2280">COB <span class="text-red-500">*</span></label>
            <select id="dqCobV2280" required class="form-input text-xs">
              <option value="">-- Select COB --</option>
            </select>
          </div>
          <div>
            <label class="form-label" for="dqSubCobV2280">Sub COB <span class="text-red-500">*</span></label>
            <select id="dqSubCobV2280" required class="form-input text-xs">
              <option value="">-- Select Sub COB --</option>
            </select>
          </div>
        </div>

        <div class="p-4 rounded-lg border border-dashed border-red-300 bg-red-50/30">
          <label class="form-label text-slate-800" for="dqFileInputV2280"><i class="fas fa-file-pdf text-red-600 mr-1.5"></i>Upload Master Quotation File (.pdf)</label>
          <div class="flex flex-wrap items-center gap-3 mt-1">
            <input type="file" id="dqFileInputV2280" accept=".pdf,application/pdf" class="text-xs border rounded-lg bg-white px-3 py-2" />
            <span id="dqFileStatusV2280" class="text-xs text-slate-600">No file selected. Upload a .pdf file to preview it exactly as designed and pre-fill Reference Wording below.</span>
          </div>
        </div>

        <div class="border border-slate-300 rounded-xl overflow-hidden shadow-sm">
          <div class="px-4 py-2.5 bg-slate-100 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-slate-800"><i class="fas fa-file-pdf mr-1.5 text-red-600"></i>Document Viewer (Original PDF Format)</span>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" id="btnReextractPdfV2290" class="hidden px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-300 rounded text-[11px] font-semibold hover:bg-amber-100" title="Re-extract the 5 Reference Wording fields from the stored PDF">
                <i class="fas fa-sync-alt mr-1"></i>Re-extract Wording from PDF
              </button>
              <a id="btnOpenPdfNewTabV2290" href="#" target="_blank" rel="noopener" class="hidden px-2.5 py-1 bg-white text-blue-700 border border-blue-200 rounded text-[11px] font-semibold hover:bg-blue-50">
                <i class="fas fa-external-link-alt mr-1"></i>Open PDF in New Tab
              </a>
            </div>
          </div>
          <div id="dqPdfViewerContainerV2290" class="bg-slate-200/80 h-[650px] relative">
            <div id="dqPdfViewerEmptyV2290" class="h-full flex flex-col items-center justify-center text-slate-500 p-6 text-center">
              <i class="fas fa-file-pdf text-4xl text-slate-400 mb-3"></i>
              <p class="font-semibold text-slate-700">No PDF Document Loaded</p>
              <p class="text-xs text-slate-500 mt-1">Upload a new <strong>.pdf</strong> file above or click a filename in the <strong>Master Default Quotation List</strong> below to view it here.</p>
            </div>
            <iframe id="dqPdfViewerFrameV2290" title="Master Default Quotation PDF Viewer" class="hidden w-full h-full border-0 bg-white"></iframe>
          </div>
        </div>

        <div class="border-t pt-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h4 class="font-bold text-slate-700"><i class="fas fa-edit mr-1.5 text-indigo-600"></i>Reference Wording for Tab Word (Registration Quotation)</h4>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-800 border border-blue-200"><i class="fas fa-pen mr-1"></i>Editable — Exported to Tab Word</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label" for="dqTerritorialV2280">Territorial Limit</label>
              <input type="text" id="dqTerritorialV2280" value="" placeholder="Auto-extracted from PDF or enter manually (leave empty if not applicable)" class="form-input text-xs bg-white text-slate-900" />
            </div>
            <div>
              <label class="form-label" for="dqExcludePerilsV2280">Exclude Perils</label>
              <input type="text" id="dqExcludePerilsV2280" value="" placeholder="Auto-extracted from PDF or enter manually (leave empty if not applicable)" class="form-input text-xs bg-white text-slate-900" />
            </div>
            <div>
              <label class="form-label" for="dqExtendedCoverageV2280">Extended Coverage</label>
              <textarea id="dqExtendedCoverageV2280" rows="5" placeholder="Auto-extracted from PDF or enter manually (leave empty if not applicable)" class="form-input font-mono text-[11px] bg-white text-slate-900"></textarea>
            </div>
            <div>
              <label class="form-label" for="dqDeductibleV2280">Deductible</label>
              <textarea id="dqDeductibleV2280" rows="5" placeholder="Auto-extracted from PDF or enter manually (leave empty if not applicable)" class="form-input font-mono text-[11px] bg-white text-slate-900"></textarea>
            </div>
            <div class="md:col-span-2">
              <label class="form-label" for="dqAdditionalClausesV2280">Additional Clauses</label>
              <textarea id="dqAdditionalClausesV2280" rows="6" placeholder="Auto-extracted from PDF or enter manually (leave empty if not applicable)" class="form-input font-mono text-[11px] bg-white text-slate-900"></textarea>
            </div>
          </div>
        </div>

        <div class="flex justify-end gap-2 pt-3 border-t">
          <button type="button" id="btnCancelDefQuotV2280" class="btn-secondary text-xs">Reset / Cancel</button>
          <button type="submit" id="btnSaveDefQuotV2280" class="btn-primary text-xs"><i class="fas fa-save mr-1.5"></i>Save Master Quotation</button>
        </div>
      </form>
    </div>

    <div class="bg-white rounded-xl shadow overflow-hidden">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-3">
        <h3 class="font-bold text-gray-800"><i class="fas fa-list mr-2 text-blue-600"></i>Master Default Quotation List</h3>
        <span class="text-xs text-slate-500">Total: <strong>\${rows.length}</strong> Master Quotations</span>
      </div>
      <div class="table-responsive overflow-x-auto">
        <table id="masterDefaultQuotationTableV2280" class="min-w-full divide-y divide-gray-200 text-xs">
          <thead class="bg-gray-50">
            <tr>
              <th class="px-4 py-3 text-center uppercase text-gray-500 w-12">No</th>
              <th class="px-4 py-3 text-left uppercase text-gray-500">COB</th>
              <th class="px-4 py-3 text-left uppercase text-gray-500">Sub COB</th>
              <th class="px-4 py-3 text-left uppercase text-gray-500">Master File (.pdf)</th>
              <th class="px-4 py-3 text-center uppercase text-gray-500">Ver</th>
              <th class="px-4 py-3 text-left uppercase text-gray-500">Status</th>
              <th class="px-4 py-3 text-left uppercase text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200 bg-white">
            \${rows.length === 0 ? \`<tr><td colspan="7" class="px-4 py-6 text-center text-gray-400">No Master Default Quotations saved yet.</td></tr>\` : rows.map((r, idx) => {
              const isAct = Number(r.is_active) === 1;
              return \`
                <tr class="hover:bg-slate-50 \${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-center text-slate-500 tabular-nums">\${idx + 1}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800">\${escapeHtml(r.cob_code || '')} — \${escapeHtml(r.cob_name || '-')}</td>
                  <td class="px-4 py-3 text-slate-700">\${escapeHtml(r.sub_cob_code || '')} — \${escapeHtml(r.sub_cob_name || '-')}</td>
                  <td class="px-4 py-3 font-mono text-red-700">
                    <button type="button" data-open-dq-file="\${r.id}" class="btn-open-dq-file text-red-700 hover:text-red-900 hover:underline text-left font-mono font-semibold" title="Click to preview PDF and edit Reference Wording">
                      <i class="fas fa-file-pdf mr-1 text-red-600"></i>\${escapeHtml(r.file_name || '(No PDF File)')}
                    </button>
                  </td>
                  <td class="px-4 py-3 text-center font-mono">v\${r.version_no || 1}</td>
                  <td class="px-4 py-3">\${renderStatusBadge(isAct ? 'ACTIVE' : 'INACTIVE')}</td>
                  <td class="px-4 py-3 space-x-2 whitespace-nowrap">
                    <button type="button" data-view-dq="\${r.id}" class="btn-view-dq text-blue-700 hover:underline font-semibold"><i class="fas fa-eye mr-0.5"></i>View / Edit</button>
                    \${r.file_path ? \`<a href="/api/master/default-quotations/\${r.id}/download" target="_blank" class="text-emerald-700 hover:underline font-semibold"><i class="fas fa-download mr-0.5"></i>Download</a>\` : ''}
                    \${isAct ? \`<button type="button" data-del-dq="\${r.id}" class="btn-del-dq text-red-600 hover:underline font-semibold">Delete</button>\` : \`<button type="button" data-restore-dq="\${r.id}" class="btn-restore-dq text-emerald-700 hover:underline font-semibold">Restore</button>\`}
                  </td>
                </tr>
              \`;
            }).join('')}
          </tbody>
        </table>
      </div>
    </div>
  \`;

  const populateCob = (insType, selectedCobId = '') => {
    const sel = document.getElementById('dqCobV2280');
    const list = insType ? allCobs.filter((c) => !c.insurance_type || c.insurance_type === insType) : allCobs;
    sel.innerHTML = '<option value="">-- Select COB --</option>' + list.map(
      (c) => \`<option value="\${c.id}" \${String(c.id) === String(selectedCobId) ? 'selected' : ''}>\${escapeHtml(c.code)} - \${escapeHtml(c.name)}</option>\`
    ).join('');
  };

  const populateSubCob = (cobId, selectedSubId = '') => {
    const sel = document.getElementById('dqSubCobV2280');
    const list = cobId ? allSubCobs.filter((s) => String(s.lob_id) === String(cobId)) : [];
    sel.innerHTML = '<option value="">-- Select Sub COB --</option>' + list.map(
      (s) => \`<option value="\${s.id}" \${String(s.id) === String(selectedSubId) ? 'selected' : ''}>\${escapeHtml(s.code)} - \${escapeHtml(s.name)}</option>\`
    ).join('');
  };

  populateCob('GI', '');
  populateSubCob('', '');

  document.getElementById('dqTypeV2280').onchange = (e) => { populateCob(e.target.value, ''); populateSubCob('', ''); };
  document.getElementById('dqCobV2280').onchange = (e) => { populateSubCob(e.target.value, ''); };

  document.getElementById('dqFileInputV2280').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) { uploadedFilePayload = null; return; }
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'pdf') {
      showToast('Only .pdf files are allowed.', 'error');
      e.target.value = '';
      uploadedFilePayload = null;
      return;
    }
    const localBlobUrl = URL.createObjectURL(file);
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
    reader.readAsDataURL(file);
  };

  const resetForm = () => {
    document.getElementById('defaultQuotationFormV2280').reset();
    document.getElementById('dqIdV2280').value = '';
    setPdfPreviewBlobUrl(null);
    document.getElementById('btnReextractPdfV2290')?.classList.add('hidden');
    document.getElementById('dqFileStatusV2280').textContent = 'No file selected. Upload a .pdf file to preview it exactly as designed and pre-fill Reference Wording below.';
    document.getElementById('defQuotModeBadgeV2280').textContent = 'Mode: Add / Upload Master Quotation';
    uploadedFilePayload = null;
    populateCob('GI', '');
    populateSubCob('', '');
  };

  document.getElementById('btnResetDefQuotV2280').onclick = resetForm;
  document.getElementById('btnCancelDefQuotV2280').onclick = resetForm;

  document.getElementById('defaultQuotationFormV2280').onsubmit = async (e) => {
    e.preventDefault();
    const editId = document.getElementById('dqIdV2280').value;
    const payload = {
      lob_id: document.getElementById('dqCobV2280').value,
      sub_lob_id: document.getElementById('dqSubCobV2280').value,
      territorial_limit: document.getElementById('dqTerritorialV2280').value,
      extended_coverage: document.getElementById('dqExtendedCoverageV2280').value,
      additional_clauses: document.getElementById('dqAdditionalClausesV2280').value,
      exclude_perils: document.getElementById('dqExcludePerilsV2280').value,
      deductible: document.getElementById('dqDeductibleV2280').value,
      ...(uploadedFilePayload || {}),
    };
    try {
      if (editId) {
        await apiRequest(\`/master/default-quotations/\${editId}\`, { method: 'PUT', body: JSON.stringify(payload) });
        showToast('Master Default Quotation updated successfully.');
      } else {
        await apiRequest('/master/default-quotations', { method: 'POST', body: JSON.stringify(payload) });
        showToast('Master Default Quotation saved successfully.');
      }
      setPdfPreviewBlobUrl(null);
      await renderMasterDefaultQuotationView(container);
    } catch (err) {
      showToast(\`[\${err.code || 'ERROR'}] \${err.message}\`, 'error');
    }
  };

  const openDefaultQuotationIntoViewer = async (dqId, forceReextract = false) => {
    try {
      const res = await apiRequest(\`/master/default-quotations/\${dqId}/content?\${forceReextract ? 'refresh=1&' : ''}_ts=\${Date.now()}\`, { cache: 'no-store' });
      const rec = res?.data;
      if (!rec) return;
      document.getElementById('dqIdV2280').value = rec.id;
      const insType = rec.insurance_type || 'GI';
      document.getElementById('dqTypeV2280').value = insType;
      populateCob(insType, rec.lob_id);
      populateSubCob(rec.lob_id, rec.sub_lob_id);
      document.getElementById('dqTerritorialV2280').value = rec.territorial_limit || '';
      document.getElementById('dqExtendedCoverageV2280').value = rec.extended_coverage || '';
      document.getElementById('dqAdditionalClausesV2280').value = rec.additional_clauses || '';
      document.getElementById('dqExcludePerilsV2280').value = rec.exclude_perils || '';
      document.getElementById('dqDeductibleV2280').value = rec.deductible || '';
      document.getElementById('defQuotModeBadgeV2280').textContent = \`Mode: View & Edit (\${rec.sub_cob_code || rec.cob_code} • v\${rec.version_no || 1})\`;

      const reextractBtn = document.getElementById('btnReextractPdfV2290');
      if (rec.file_path && rec.is_pdf) {
        document.getElementById('dqFileStatusV2280').innerHTML = \`Stored PDF: <strong>\${escapeHtml(rec.file_name)}</strong>\${rec.warning ? \` — <span class="text-amber-700 font-semibold">\${escapeHtml(rec.warning)}</span>\` : ' (upload a new .pdf file to replace)'}\`;
        if (reextractBtn) {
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
        }
      } else {
        setPdfPreviewBlobUrl(null);
        if (reextractBtn) reextractBtn.classList.add('hidden');
        document.getElementById('dqFileStatusV2280').innerHTML = rec.file_name
          ? \`Legacy file: <strong>\${escapeHtml(rec.file_name)}</strong> — <span class="text-amber-700 font-semibold">Please upload a .pdf version to preview inline.</span>\`
          : 'No .pdf file attached.';
      }
      document.getElementById('dqPdfViewerContainerV2290')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      showToast(\`[\${err.code || 'ERROR'}] \${err.message}\`, 'error');
    }
  };

  document.querySelectorAll('.btn-view-dq').forEach((btn) => {
    btn.onclick = () => openDefaultQuotationIntoViewer(btn.dataset.viewDq);
  });

  document.querySelectorAll('.btn-open-dq-file').forEach((btn) => {
    btn.onclick = () => openDefaultQuotationIntoViewer(btn.dataset.openDqFile);
  });

  document.querySelectorAll('.btn-del-dq').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(\`/master/default-quotations/\${btn.dataset.delDq}/soft-delete\`, { method: 'PATCH' });
        showToast('Master Default Quotation deactivated.');
        await renderMasterDefaultQuotationView(container);
      } catch (err) {
        showToast(\`[\${err.code || 'ERROR'}] \${err.message}\`, 'error');
      }
    };
  });

  document.querySelectorAll('.btn-restore-dq').forEach((btn) => {
    btn.onclick = async () => {
      try {
        await apiRequest(\`/master/default-quotations/\${btn.dataset.restoreDq}/restore\`, { method: 'PATCH' });
        showToast('Master Default Quotation restored.');
        await renderMasterDefaultQuotationView(container);
      } catch (err) {
        showToast(\`[\${err.code || 'ERROR'}] \${err.message}\`, 'error');
      }
    };
  });
}`;

const prevHelperIdx = work.indexOf('function extractWordingFromEditorHtmlV2283(');
const replaceStart = prevHelperIdx !== -1 && prevHelperIdx < startIdx ? prevHelperIdx : startIdx;
work = work.slice(0, replaceStart) + newFn + '\n' + work.slice(endIdx);

const backupPath = `${appJsPath}.bak_v2290`;
fs.writeFileSync(backupPath, origApp, 'utf8');
fs.writeFileSync(appJsPath, nl === '\r\n' ? work.replace(/\n/g, '\r\n') : work, 'utf8');
console.log(`[SUCCESS] Patched ${appJsPath} (v2.29.0 Option A: PDF Viewer + Editable Reference Wording). Backup saved at ${backupPath}`);
