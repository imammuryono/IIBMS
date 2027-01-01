/**
 * IIBMS v2.28.0 — Master Default Quotation & Registration Quotation Tab Word Integration Patcher
 * 1) Mounts registerDefaultQuotationRoutes(router) into backend/modules/master/master.routes.js
 * 2) Replaces renderMasterDefaultQuotationView in frontend/js/app.js with full COB/Sub COB .doc/.docx upload + Word-like View/Edit
 * 3) Wires auto-lookup & auto-refresh of Tab Word Quot. on COB/Sub COB change in renderTxnRegistrationQuotationView
 *    with fallback to general default wording and permanent snapshot preservation on Quotation/Placing Slip.
 */
import fs from 'node:fs';
import path from 'node:path';

// 1. Mount backend routes in master.routes.js
const masterRoutesPath = path.resolve(process.cwd(), 'backend', 'modules', 'master', 'master.routes.js');
if (fs.existsSync(masterRoutesPath)) {
  const origRoutes = fs.readFileSync(masterRoutesPath, 'utf8');
  if (!origRoutes.includes('registerDefaultQuotationRoutes')) {
    const nl = origRoutes.includes('\r\n') ? '\r\n' : '\n';
    let workRoutes = origRoutes.replace(/\r\n/g, '\n');
    const mountSnippet = [
      "const { registerDefaultQuotationRoutes } = require('./default_quotation.routes');",
      'registerDefaultQuotationRoutes(router);',
      '',
      'module.exports = router;',
    ].join('\n');
    if (workRoutes.includes('module.exports = router;')) {
      fs.writeFileSync(`${masterRoutesPath}.bak_v2280`, origRoutes, 'utf8');
      workRoutes = workRoutes.replace('module.exports = router;', mountSnippet);
      fs.writeFileSync(masterRoutesPath, nl === '\r\n' ? workRoutes.replace(/\n/g, '\r\n') : workRoutes, 'utf8');
      console.log('[OK] Mounted default_quotation.routes.js into backend/modules/master/master.routes.js');
    } else {
      console.warn('[WARN] module.exports = router; not found in master.routes.js — please mount registerDefaultQuotationRoutes(router) manually.');
    }
  } else {
    console.log('[OK] default_quotation.routes.js already mounted in master.routes.js');
  }
} else {
  console.warn('[WARN] backend/modules/master/master.routes.js not found — skipped route auto-mount.');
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

// 2a. Update router call to await renderMasterDefaultQuotationView(main)
if (work.includes("else if (activeView === 'master_default_quotation') renderMasterDefaultQuotationView(main);")) {
  work = work.replace(
    "else if (activeView === 'master_default_quotation') renderMasterDefaultQuotationView(main);",
    "else if (activeView === 'master_default_quotation') await renderMasterDefaultQuotationView(main);"
  );
  console.log('[OK] Updated loadActiveView router for async renderMasterDefaultQuotationView.');
}

// 2b. Replace renderMasterDefaultQuotationView(container)
const oldDefaultQuotFn = `function renderMasterDefaultQuotationView(container) {
  container.innerHTML = \`
    <div class="bg-white rounded-xl shadow p-6">
      <div class="flex items-center justify-between border-b pb-3 mb-4">
        <div>
          <h2 class="text-xl font-bold text-gray-800">
            <i class="fas fa-file-circle-check text-blue-600 mr-2"></i>Default Quotation
          </h2>
          <p class="text-xs text-gray-500 mt-0.5">Master default underwriting quotation values.</p>
        </div>
        \${renderStatusBadge('CONFIG')}
      </div>
      <p class="text-sm text-slate-600">Konfigurasi Default Quotation tersedia sebagai menu struktur IIBMS. Implementasi field dan penyimpanan akan mengikuti master quotation yang aktif.</p>
    </div>
  \`;
}`;

const newDefaultQuotFn = `async function renderMasterDefaultQuotationView(container) {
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
  const generalDef = typeof getDefaultQuotationWording === 'function' ? getDefaultQuotationWording() : DEFAULT_QUOTATION_WORDING;

  let uploadedFilePayload = null;

  container.innerHTML = \`
    <div class="mb-6 flex flex-wrap justify-between items-center gap-3">
      <div>
        <h1 class="text-2xl font-bold text-gray-800"><i class="fas fa-file-word text-blue-600 mr-2"></i>Master Default Quotation</h1>
        <p class="text-gray-600 text-sm">Kelola Master Quotation (.doc / .docx) per COB &amp; Sub COB sebagai rujukan otomatis Tab Word pada Registration Quotation.</p>
      </div>
      <button type="button" id="btnResetDefQuotV2280" class="btn-secondary text-xs">
        <i class="fas fa-plus mr-1 text-blue-600"></i>New Master Quotation
      </button>
    </div>

    <div class="bg-white rounded-xl shadow overflow-hidden mb-6">
      <div class="px-6 py-4 border-b flex flex-wrap justify-between items-center gap-2">
        <h3 class="font-bold text-gray-800"><i class="fas fa-upload mr-2 text-blue-600"></i>Upload &amp; Edit Master Quotation (.doc / .docx)</h3>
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

        <div class="p-4 rounded-lg border border-dashed border-blue-300 bg-blue-50/40">
          <label class="form-label text-blue-900" for="dqFileInputV2280"><i class="fas fa-file-word mr-1.5"></i>Upload Master Quotation File (.doc / .docx)</label>
          <div class="flex flex-wrap items-center gap-3 mt-1">
            <input type="file" id="dqFileInputV2280" accept=".doc,.docx,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document" class="text-xs border rounded-lg bg-white px-3 py-2" />
            <span id="dqFileStatusV2280" class="text-xs text-slate-600">Belum ada file dipilih. File disimpan sebagaimana adanya tanpa ekstraksi.</span>
          </div>
        </div>

        <div class="border border-slate-200 rounded-lg overflow-hidden">
          <div class="px-4 py-2 bg-slate-100 border-b flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-slate-700"><i class="fas fa-edit mr-1.5 text-blue-600"></i>Document View &amp; Editor (Format Dokumen Word)</span>
            <div class="flex flex-wrap gap-1">
              <button type="button" data-doc-cmd="bold" class="dq-cmd-btn px-2 py-1 bg-white border rounded font-bold hover:bg-slate-50" title="Bold">B</button>
              <button type="button" data-doc-cmd="italic" class="dq-cmd-btn px-2 py-1 bg-white border rounded italic hover:bg-slate-50" title="Italic">I</button>
              <button type="button" data-doc-cmd="underline" class="dq-cmd-btn px-2 py-1 bg-white border rounded underline hover:bg-slate-50" title="Underline">U</button>
              <button type="button" data-doc-cmd="insertOrderedList" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Numbered List"><i class="fas fa-list-ol"></i></button>
              <button type="button" data-doc-cmd="insertUnorderedList" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Bullet List"><i class="fas fa-list-ul"></i></button>
            </div>
          </div>
          <div id="dqDocumentEditorV2280" contenteditable="true" class="p-4 min-h-[140px] bg-white text-sm leading-relaxed focus:outline-none" style="font-family:'Times New Roman',Georgia,serif;"></div>
        </div>

        <div class="border-t pt-4">
          <h4 class="font-bold text-slate-700 mb-3"><i class="fas fa-link mr-1.5 text-indigo-600"></i>Wording Rujukan untuk Tab Word (Registration Quotation)</h4>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label" for="dqTerritorialV2280">Territorial Limit</label>
              <input type="text" id="dqTerritorialV2280" value="\${escapeHtml(generalDef.territorial)}" class="form-input text-xs" />
            </div>
            <div>
              <label class="form-label" for="dqExcludePerilsV2280">Exclude Perils</label>
              <input type="text" id="dqExcludePerilsV2280" value="\${escapeHtml(generalDef.exclude_perils)}" class="form-input text-xs" />
            </div>
            <div>
              <label class="form-label" for="dqExtendedCoverageV2280">Extended Coverage</label>
              <textarea id="dqExtendedCoverageV2280" rows="5" class="form-input font-mono text-[11px]">\${escapeHtml(generalDef.extended_coverage)}</textarea>
            </div>
            <div>
              <label class="form-label" for="dqDeductibleV2280">Deductible</label>
              <textarea id="dqDeductibleV2280" rows="5" class="form-input font-mono text-[11px]">\${escapeHtml(generalDef.deductible)}</textarea>
            </div>
            <div class="md:col-span-2">
              <label class="form-label" for="dqAdditionalClausesV2280">Additional Clauses</label>
              <textarea id="dqAdditionalClausesV2280" rows="6" class="form-input font-mono text-[11px]">\${escapeHtml(generalDef.additional_clauses)}</textarea>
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
              <th class="px-4 py-3 text-left uppercase text-gray-500">Master File (.doc / .docx)</th>
              <th class="px-4 py-3 text-center uppercase text-gray-500">Ver</th>
              <th class="px-4 py-3 text-left uppercase text-gray-500">Status</th>
              <th class="px-4 py-3 text-left uppercase text-gray-500">Actions</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-gray-200 bg-white">
            \${rows.length === 0 ? \`<tr><td colspan="7" class="px-4 py-6 text-center text-gray-400">Belum ada Master Default Quotation tersimpan.</td></tr>\` : rows.map((r, idx) => {
              const isAct = Number(r.is_active) === 1;
              return \`
                <tr class="hover:bg-slate-50 \${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-center text-slate-500 tabular-nums">\${idx + 1}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800">\${escapeHtml(r.cob_code || '')} — \${escapeHtml(r.cob_name || '-')}</td>
                  <td class="px-4 py-3 text-slate-700">\${escapeHtml(r.sub_cob_code || '')} — \${escapeHtml(r.sub_cob_name || '-')}</td>
                  <td class="px-4 py-3 font-mono text-blue-800">\${escapeHtml(r.file_name || '(Editor Only)')}</td>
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

  document.querySelectorAll('.dq-cmd-btn').forEach((btn) => {
    btn.onclick = () => {
      document.getElementById('dqDocumentEditorV2280')?.focus();
      document.execCommand(btn.dataset.docCmd, false, null);
    };
  });

  document.getElementById('dqFileInputV2280').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) { uploadedFilePayload = null; return; }
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'doc' && ext !== 'docx') {
      showToast('Hanya file berformat .doc atau .docx yang diperbolehkan.', 'error');
      e.target.value = '';
      uploadedFilePayload = null;
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      uploadedFilePayload = {
        file_name: file.name,
        file_mime: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        file_base64: String(reader.result || ''),
      };
      document.getElementById('dqFileStatusV2280').innerHTML = \`File siap disimpan: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB)\`;
    };
    reader.readAsDataURL(file);
  };

  const resetForm = () => {
    document.getElementById('defaultQuotationFormV2280').reset();
    document.getElementById('dqIdV2280').value = '';
    document.getElementById('dqDocumentEditorV2280').innerHTML = '';
    document.getElementById('dqFileStatusV2280').textContent = 'Belum ada file dipilih. File disimpan sebagaimana adanya tanpa ekstraksi.';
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
      document_html: document.getElementById('dqDocumentEditorV2280').innerHTML,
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
      await renderMasterDefaultQuotationView(container);
    } catch (err) {
      showToast(\`[\${err.code || 'ERROR'}] \${err.message}\`, 'error');
    }
  };

  document.querySelectorAll('.btn-view-dq').forEach((btn) => {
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

if (work.includes(oldDefaultQuotFn)) {
  work = work.replace(oldDefaultQuotFn, newDefaultQuotFn);
  console.log('[OK] Replaced renderMasterDefaultQuotationView with full COB/Sub COB .doc/.docx management view.');
} else if (work.includes('id="defaultQuotationFormV2280"')) {
  console.log('[OK] renderMasterDefaultQuotationView (v2.28.0) already applied.');
} else {
  console.error('[ERROR] Could not locate renderMasterDefaultQuotationView in frontend/js/app.js');
  process.exit(1);
}

// 2c. Wire auto-refresh of Tab Word Quot. on COB & Sub COB change in Registration Quotation
const subCobChangeAnchor = `  document.getElementById('cob').onchange = (e) => {
    applyCobTrigger(e.target.value, true);
  };

  document.getElementById('subCob').onchange = (e) => {
    const opt = e.target.selectedOptions[0];
    document.getElementById('subCobName').value = opt && opt.value ? (opt.dataset.name || '') : '';
  };`;

const subCobChangeReplacement = `  const syncTabWordFromMasterDefaultQuotationV2280 = async (cobIdVal, subCobIdVal) => {
    const fallback = typeof getDefaultQuotationWording === 'function' ? getDefaultQuotationWording() : DEFAULT_QUOTATION_WORDING;
    const applyWordingToTab = (w) => {
      const setVal = (id, val) => { const el = document.getElementById(id); if (el) el.value = val ?? ''; };
      setVal('wqTerritorial', w.territorial_limit ?? w.territorial ?? fallback.territorial);
      setVal('wqExcludePerils', w.exclude_perils ?? fallback.exclude_perils);
      setVal('wqExtendedCoverage', w.extended_coverage ?? fallback.extended_coverage);
      setVal('wqDeductible', w.deductible ?? fallback.deductible);
      setVal('wqAdditionalClauses', w.additional_clauses ?? fallback.additional_clauses);
    };
    if (!cobIdVal || !subCobIdVal) {
      applyWordingToTab(fallback);
      return;
    }
    try {
      const res = await apiRequest(\`/master/default-quotations/by-cob?cob_id=\${encodeURIComponent(cobIdVal)}&sub_cob_id=\${encodeURIComponent(subCobIdVal)}&_ts=\${Date.now()}\`, { cache: 'no-store' });
      if (res?.data) {
        applyWordingToTab(res.data);
        showToast('Tab Word diperbarui otomatis dari Master Default Quotation.');
      } else {
        applyWordingToTab(fallback);
      }
    } catch {
      applyWordingToTab(fallback);
    }
  };

  document.getElementById('cob').onchange = (e) => {
    applyCobTrigger(e.target.value, true);
    const subVal = document.getElementById('subCob')?.value || '';
    syncTabWordFromMasterDefaultQuotationV2280(e.target.value, subVal);
  };

  document.getElementById('subCob').onchange = (e) => {
    const opt = e.target.selectedOptions[0];
    document.getElementById('subCobName').value = opt && opt.value ? (opt.dataset.name || '') : '';
    const cobVal = document.getElementById('cob')?.value || '';
    syncTabWordFromMasterDefaultQuotationV2280(cobVal, e.target.value);
  };`;

if (work.includes(subCobChangeAnchor)) {
  work = work.replace(subCobChangeAnchor, subCobChangeReplacement);
  console.log('[OK] Wired syncTabWordFromMasterDefaultQuotationV2280 on COB & Sub COB change.');
} else if (work.includes('syncTabWordFromMasterDefaultQuotationV2280')) {
  console.log('[OK] syncTabWordFromMasterDefaultQuotationV2280 already wired.');
} else {
  console.error('[ERROR] Could not locate COB/Sub COB onchange handlers in frontend/js/app.js');
  process.exit(1);
}

const backupPath = `${appJsPath}.bak_v2280`;
fs.writeFileSync(backupPath, origApp, 'utf8');
fs.writeFileSync(appJsPath, nl === '\r\n' ? work.replace(/\n/g, '\r\n') : work, 'utf8');
console.log(`[SUCCESS] Patched ${appJsPath} (v2.28.0). Backup saved at ${backupPath}`);
