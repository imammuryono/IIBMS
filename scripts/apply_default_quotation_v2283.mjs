/**
 * IIBMS v2.28.3 — Frontend Patcher for Master Default Quotation:
 * 1) Clean white A4 canvas (650px internal scroll) with full Word toolbar
 * 2) Real-time AUTO SYNCHRONIZE from Document View & Editor -> 5 read-only Reference Wording fields
 * 3) Full English UI labels, placeholders, tooltips, and toast notifications
 * Safely updates ONLY renderMasterDefaultQuotationView and Tab Word toast in frontend/js/app.js.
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

const startMarker = 'async function renderMasterDefaultQuotationView(container) {';
const endMarker = '\nfunction renderComplianceModuleView(container, name, desc) {';

const startIdx = work.indexOf(startMarker);
const endIdx = work.indexOf(endMarker, startIdx);

if (startIdx === -1 || endIdx === -1) {
  console.error('[ERROR] Could not locate renderMasterDefaultQuotationView boundaries in frontend/js/app.js');
  process.exit(1);
}

const newFn = `function extractWordingFromEditorHtmlV2283(htmlStr) {
  const result = {
    territorial_limit: '',
    extended_coverage: '',
    additional_clauses: '',
    exclude_perils: '',
    deductible: '',
  };
  if (!htmlStr) return result;
  const normalized = String(htmlStr)
    .replace(/<tr\\b[^>]*>/gi, '\\n')
    .replace(/<\\/td>\\s*<td\\b[^>]*>/gi, ' | ')
    .replace(/<\\/th>\\s*<th\\b[^>]*>/gi, ' | ')
    .replace(/<br\\s*\\/?>/gi, '\\n')
    .replace(/<\\/(p|div|li|h[1-6]|tr)>/gi, '\\n')
    .replace(/<[^>]+>/g, '');
  const decoded = normalized
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&nbsp;/g, ' ');
  const flatLines = decoded
    .split(/\\r?\\n/)
    .map((line) => {
      const cleaned = line.replace(/\\u00a0/g, ' ').trim();
      if (cleaned.includes(' | ')) {
        const parts = cleaned.split(' | ').map((p) => p.trim()).filter((p) => p && p !== ':');
        if (parts.length >= 2) return \`\${parts[0]} : \${parts.slice(1).join(' ')}\`;
        return parts[0] || '';
      }
      return cleaned;
    })
    .filter(Boolean);

  const TARGET_MATCHERS = [
    { key: 'territorial_limit', re: /^territorial\\s*limit\\b\\s*:?\\s*(.*)$/i },
    { key: 'extended_coverage', re: /^extended\\s*coverage\\b\\s*:?\\s*(.*)$/i },
    { key: 'deductible', re: /^(?:deductible|own\\s*risk)\\b\\s*:?\\s*(.*)$/i },
    { key: 'additional_clauses', re: /^(?:additional\\s*clauses?|clauses?)\\b\\s*:?\\s*(.*)$/i },
    { key: 'exclude_perils', re: /^(?:exclude\\s*perils?|exclusions?)\\b\\s*:?\\s*(.*)$/i },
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
    /^premium\\b/i,
    /^security\\b/i,
    /^brokerage\\b/i,
    /^discount\\b/i,
    /^premium\\s+calculation\\b/i,
    /^confirmed\\s+and\\s+accepted\\s+by\\b/i,
    /^signed\\s+for\\s+and\\s+on\\s+behalf\\s+of\\b/i,
    /^office\\s*:/i,
    /^pt\\.?\\s*sinergi\\s+adi\\s+utama\\b/i,
    /^sinergi\\s+adi\\s+utama\\b/i,
  ];
  const buffers = {
    territorial_limit: [],
    extended_coverage: [],
    additional_clauses: [],
    exclude_perils: [],
    deductible: [],
  };

  let activeKey = null;
  for (const line of flatLines) {
    if (line === ':' || /^telp\\./i.test(line) || /^graha\\s+as\\b/i.test(line) || /^jl\\.\\s*prof\\.\\s*dr\\./i.test(line) || /^jakarta\\s+selatan/i.test(line)) {
      continue;
    }
    let matchedTarget = false;
    for (const tm of TARGET_MATCHERS) {
      const m = line.match(tm.re);
      if (m) {
        activeKey = tm.key;
        const remainder = String(m[1] || '').replace(/^:\\s*/, '').trim();
        if (remainder) buffers[activeKey].push(remainder);
        matchedTarget = true;
        break;
      }
    }
    if (matchedTarget) continue;
    if (STOP_HEADINGS.some((re) => re.test(line))) {
      activeKey = null;
      continue;
    }
    if (activeKey) buffers[activeKey].push(line);
  }

  for (const k of Object.keys(result)) {
    result[k] = buffers[k].join('\\n').trim();
  }
  return result;
}

async function renderMasterDefaultQuotationView(container) {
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

  container.innerHTML = \`
    <div class="mb-6 flex flex-wrap justify-between items-center gap-3">
      <div>
        <h1 class="text-2xl font-bold text-gray-800"><i class="fas fa-file-word text-blue-600 mr-2"></i>Master Default Quotation</h1>
        <p class="text-gray-600 text-sm">Manage Master Quotation templates (.doc / .docx) by COB &amp; Sub COB as automatic references for Tab Word in Registration Quotation.</p>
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
            <span id="dqFileStatusV2280" class="text-xs text-slate-600">No file selected. Upload a .doc or .docx file to load and edit it below.</span>
          </div>
        </div>

        <div class="border border-slate-300 rounded-xl overflow-hidden shadow-sm">
          <div class="px-4 py-2.5 bg-slate-100 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-slate-800"><i class="fas fa-file-word mr-1.5 text-blue-700"></i>Document View &amp; Editor (Word Document Format)</span>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" id="btnReloadOriginalDocV2282" class="hidden px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-300 rounded text-[11px] font-semibold hover:bg-amber-100" title="Re-render document view directly from the original stored .docx/.doc file">
                <i class="fas fa-sync-alt mr-1"></i>Reload from Original File (.docx)
              </button>
              <div class="inline-flex flex-wrap gap-1">
                <button type="button" data-doc-cmd="bold" class="dq-cmd-btn px-2 py-1 bg-white border rounded font-bold hover:bg-slate-50" title="Bold">B</button>
                <button type="button" data-doc-cmd="italic" class="dq-cmd-btn px-2 py-1 bg-white border rounded italic hover:bg-slate-50" title="Italic">I</button>
                <button type="button" data-doc-cmd="underline" class="dq-cmd-btn px-2 py-1 bg-white border rounded underline hover:bg-slate-50" title="Underline">U</button>
                <button type="button" data-doc-cmd="justifyLeft" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Align Left"><i class="fas fa-align-left"></i></button>
                <button type="button" data-doc-cmd="justifyCenter" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Align Center"><i class="fas fa-align-center"></i></button>
                <button type="button" data-doc-cmd="justifyRight" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Align Right"><i class="fas fa-align-right"></i></button>
                <button type="button" data-doc-cmd="justifyFull" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Justify"><i class="fas fa-align-justify"></i></button>
                <button type="button" data-doc-cmd="insertOrderedList" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Numbered List"><i class="fas fa-list-ol"></i></button>
                <button type="button" data-doc-cmd="insertUnorderedList" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Bullet List"><i class="fas fa-list-ul"></i></button>
                <button type="button" data-doc-cmd="outdent" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Outdent"><i class="fas fa-outdent"></i></button>
                <button type="button" data-doc-cmd="indent" class="dq-cmd-btn px-2 py-1 bg-white border rounded hover:bg-slate-50" title="Indent"><i class="fas fa-indent"></i></button>
              </div>
            </div>
          </div>
          <div id="dqDocumentCanvasV2282" class="bg-slate-200/80 p-5 h-[650px] overflow-y-auto">
            <div id="dqDocumentEditorV2280" contenteditable="true" class="mx-auto max-w-[820px] min-h-[600px] bg-white shadow-md border border-slate-200 px-12 py-10 text-[13.5px] leading-relaxed text-slate-900 focus:outline-none" style="font-family:'Times New Roman',Georgia,serif;"></div>
          </div>
        </div>

        <div class="border-t pt-4">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-3">
            <h4 class="font-bold text-slate-700"><i class="fas fa-link mr-1.5 text-indigo-600"></i>Reference Wording for Tab Word (Registration Quotation)</h4>
            <span class="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200"><i class="fas fa-sync mr-1"></i>Auto-Synchronized (Read-Only)</span>
          </div>
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label class="form-label" for="dqTerritorialV2280">Territorial Limit</label>
              <input type="text" id="dqTerritorialV2280" readonly value="" placeholder="Auto-synced from Document View & Editor (empty if not present)" class="form-input text-xs bg-slate-50 text-slate-700 cursor-not-allowed" />
            </div>
            <div>
              <label class="form-label" for="dqExcludePerilsV2280">Exclude Perils</label>
              <input type="text" id="dqExcludePerilsV2280" readonly value="" placeholder="Auto-synced from Document View & Editor (empty if not present)" class="form-input text-xs bg-slate-50 text-slate-700 cursor-not-allowed" />
            </div>
            <div>
              <label class="form-label" for="dqExtendedCoverageV2280">Extended Coverage</label>
              <textarea id="dqExtendedCoverageV2280" readonly rows="5" placeholder="Auto-synced from Document View & Editor (empty if not present)" class="form-input font-mono text-[11px] bg-slate-50 text-slate-700 cursor-not-allowed"></textarea>
            </div>
            <div>
              <label class="form-label" for="dqDeductibleV2280">Deductible</label>
              <textarea id="dqDeductibleV2280" readonly rows="5" placeholder="Auto-synced from Document View & Editor (empty if not present)" class="form-input font-mono text-[11px] bg-slate-50 text-slate-700 cursor-not-allowed"></textarea>
            </div>
            <div class="md:col-span-2">
              <label class="form-label" for="dqAdditionalClausesV2280">Additional Clauses</label>
              <textarea id="dqAdditionalClausesV2280" readonly rows="6" placeholder="Auto-synced from Document View & Editor (empty if not present)" class="form-input font-mono text-[11px] bg-slate-50 text-slate-700 cursor-not-allowed"></textarea>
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
            \${rows.length === 0 ? \`<tr><td colspan="7" class="px-4 py-6 text-center text-gray-400">No Master Default Quotations saved yet.</td></tr>\` : rows.map((r, idx) => {
              const isAct = Number(r.is_active) === 1;
              return \`
                <tr class="hover:bg-slate-50 \${!isAct ? 'opacity-60 bg-red-50/30' : ''}">
                  <td class="px-4 py-3 text-center text-slate-500 tabular-nums">\${idx + 1}</td>
                  <td class="px-4 py-3 font-semibold text-slate-800">\${escapeHtml(r.cob_code || '')} — \${escapeHtml(r.cob_name || '-')}</td>
                  <td class="px-4 py-3 text-slate-700">\${escapeHtml(r.sub_cob_code || '')} — \${escapeHtml(r.sub_cob_name || '-')}</td>
                  <td class="px-4 py-3 font-mono text-blue-800">
                    <button type="button" data-open-dq-file="\${r.id}" class="btn-open-dq-file text-blue-800 hover:text-blue-600 hover:underline text-left font-mono font-semibold" title="Click to open and edit Word document in Document View &amp; Editor">
                      <i class="fas fa-file-word mr-1 text-blue-600"></i>\${escapeHtml(r.file_name || '(Editor Only)')}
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

  const syncReferenceWordingFromEditor = () => {
    const editorEl = document.getElementById('dqDocumentEditorV2280');
    if (!editorEl) return;
    const extracted = extractWordingFromEditorHtmlV2283(editorEl.innerHTML);
    document.getElementById('dqTerritorialV2280').value = extracted.territorial_limit || '';
    document.getElementById('dqExtendedCoverageV2280').value = extracted.extended_coverage || '';
    document.getElementById('dqAdditionalClausesV2280').value = extracted.additional_clauses || '';
    document.getElementById('dqExcludePerilsV2280').value = extracted.exclude_perils || '';
    document.getElementById('dqDeductibleV2280').value = extracted.deductible || '';
  };

  let syncTimer = null;
  document.getElementById('dqDocumentEditorV2280')?.addEventListener('input', () => {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncReferenceWordingFromEditor, 200);
  });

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
      syncReferenceWordingFromEditor();
    };
  });

  document.getElementById('dqFileInputV2280').onchange = (e) => {
    const file = e.target.files?.[0];
    if (!file) { uploadedFilePayload = null; return; }
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (ext !== 'doc' && ext !== 'docx') {
      showToast('Only .doc or .docx files are allowed.', 'error');
      e.target.value = '';
      uploadedFilePayload = null;
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      uploadedFilePayload = {
        file_name: file.name,
        file_mime: file.type || 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        file_base64: String(reader.result || ''),
      };
      document.getElementById('dqFileStatusV2280').innerHTML = \`Processing document: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB)...\`;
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
          ? \`Ready to save: <strong>\${escapeHtml(file.name)}</strong> — <span class="text-amber-700 font-semibold">\${escapeHtml(pd.warning)}</span>\`
          : \`Ready to save &amp; auto-synced: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB)\`;
      } catch (err) {
        document.getElementById('dqFileStatusV2280').innerHTML = \`Ready to save: <strong>\${escapeHtml(file.name)}</strong> (\${Math.round(file.size / 1024)} KB)\`;
      }
    };
    reader.readAsDataURL(file);
  };

  const resetForm = () => {
    document.getElementById('defaultQuotationFormV2280').reset();
    document.getElementById('dqIdV2280').value = '';
    document.getElementById('dqDocumentEditorV2280').innerHTML = '';
    document.getElementById('btnReloadOriginalDocV2282')?.classList.add('hidden');
    document.getElementById('dqFileStatusV2280').textContent = 'No file selected. Upload a .doc or .docx file to load and edit it below.';
    document.getElementById('defQuotModeBadgeV2280').textContent = 'Mode: Add / Upload Master Quotation';
    uploadedFilePayload = null;
    populateCob('GI', '');
    populateSubCob('', '');
  };

  document.getElementById('btnResetDefQuotV2280').onclick = resetForm;
  document.getElementById('btnCancelDefQuotV2280').onclick = resetForm;

  document.getElementById('defaultQuotationFormV2280').onsubmit = async (e) => {
    e.preventDefault();
    syncReferenceWordingFromEditor();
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

  const openDefaultQuotationIntoEditor = async (dqId, forceRefresh = false) => {
    try {
      const res = await apiRequest(\`/master/default-quotations/\${dqId}/content?\${forceRefresh ? 'refresh=1&' : ''}_ts=\${Date.now()}\`, { cache: 'no-store' });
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
        ? \`Stored file: <strong>\${escapeHtml(rec.file_name)}</strong>\${rec.warning ? \` — <span class="text-amber-700 font-semibold">\${escapeHtml(rec.warning)}</span>\` : ' (upload a new file to replace)'}\`
        : 'No .doc / .docx file attached.';
      document.getElementById('defQuotModeBadgeV2280').textContent = \`Mode: View & Edit (\${rec.sub_cob_code || rec.cob_code} • v\${rec.version_no || 1})\`;
      const reloadBtn = document.getElementById('btnReloadOriginalDocV2282');
      if (reloadBtn) {
        reloadBtn.classList.toggle('hidden', !rec.file_path);
        reloadBtn.onclick = () => openDefaultQuotationIntoEditor(rec.id, true);
      }
      document.getElementById('dqDocumentCanvasV2282')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('dqDocumentEditorV2280')?.focus();
    } catch (err) {
      showToast(\`[\${err.code || 'ERROR'}] \${err.message}\`, 'error');
    }
  };

  document.querySelectorAll('.btn-view-dq').forEach((btn) => {
    btn.onclick = () => openDefaultQuotationIntoEditor(btn.dataset.viewDq);
  });

  document.querySelectorAll('.btn-open-dq-file').forEach((btn) => {
    btn.onclick = () => openDefaultQuotationIntoEditor(btn.dataset.openDqFile);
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

// Replace renderMasterDefaultQuotationView (and any prior extractWordingFromEditorHtmlV2283)
const prevHelperIdx = work.indexOf('function extractWordingFromEditorHtmlV2283(');
const replaceStart = prevHelperIdx !== -1 && prevHelperIdx < startIdx ? prevHelperIdx : startIdx;
work = work.slice(0, replaceStart) + newFn + '\n' + work.slice(endIdx);

// Translate Tab Word sync toast to English
work = work.replace(
  "showToast('Tab Word diperbarui otomatis dari Master Default Quotation.');",
  "showToast('Tab Word automatically updated from Master Default Quotation.');"
);

const backupPath = `${appJsPath}.bak_v2283`;
fs.writeFileSync(backupPath, origApp, 'utf8');
fs.writeFileSync(appJsPath, nl === '\r\n' ? work.replace(/\n/g, '\r\n') : work, 'utf8');
console.log(`[SUCCESS] Patched ${appJsPath} (v2.28.3). Backup saved at ${backupPath}`);
