/**
 * IIBMS v2.28.4 — Frontend Patcher (Option B: docx-preview Exact Word Preview + Mammoth Editable Mode)
 * Adds a 1-click toggle inside Document View & Editor:
 *   - Edit Mode (Mammoth HTML, editable + real-time Auto-Synchronize to 5 read-only Reference Wording fields)
 *   - Exact Word Preview (docx-preview library rendering the exact .docx layout)
 * Safely updates ONLY the Document View & Editor block inside renderMasterDefaultQuotationView in frontend/js/app.js.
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

const oldCanvasBlock = `          <div id="dqDocumentCanvasV2282" class="bg-slate-200/80 p-5 h-[650px] overflow-y-auto">
            <div id="dqDocumentEditorV2280" contenteditable="true" class="mx-auto max-w-[820px] min-h-[600px] bg-white shadow-md border border-slate-200 px-12 py-10 text-[13.5px] leading-relaxed text-slate-900 focus:outline-none" style="font-family:'Times New Roman',Georgia,serif;"></div>
          </div>`;

const newCanvasBlock = `          <div id="dqDocumentCanvasV2282" class="bg-slate-200/80 p-5 h-[650px] overflow-y-auto">
            <div id="dqDocumentEditorV2280" contenteditable="true" class="mx-auto max-w-[820px] min-h-[600px] bg-white shadow-md border border-slate-200 px-12 py-10 text-[13.5px] leading-relaxed text-slate-900 focus:outline-none" style="font-family:'Times New Roman',Georgia,serif;"></div>
            <div id="dqDocxPreviewPaneV2284" class="hidden mx-auto max-w-[860px] min-h-[600px] bg-white shadow-md border border-slate-200 p-4 overflow-x-auto"></div>
          </div>`;

const oldHeaderButtons = `              <button type="button" id="btnReloadOriginalDocV2282" class="hidden px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-300 rounded text-[11px] font-semibold hover:bg-amber-100" title="Re-render document view directly from the original stored .docx/.doc file">
                <i class="fas fa-sync-alt mr-1"></i>Reload from Original File (.docx)
              </button>`;

const newHeaderButtons = `              <div class="inline-flex rounded border border-slate-300 overflow-hidden text-[11px] font-semibold">
                <button type="button" id="btnDqModeEditV2284" class="px-2.5 py-1 bg-blue-700 text-white" title="Editable Word canvas with real-time Auto-Synchronize">Edit Mode</button>
                <button type="button" id="btnDqModeExactV2284" class="px-2.5 py-1 bg-white text-slate-700 hover:bg-slate-50" title="Render exact Microsoft Word layout using docx-preview">Exact Word Preview</button>
              </div>
              <button type="button" id="btnReloadOriginalDocV2282" class="hidden px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-300 rounded text-[11px] font-semibold hover:bg-amber-100" title="Re-render document view directly from the original stored .docx/.doc file">
                <i class="fas fa-sync-alt mr-1"></i>Reload from Original File (.docx)
              </button>`;

if (work.includes(oldCanvasBlock)) {
  work = work.replace(oldCanvasBlock, newCanvasBlock);
  console.log('[OK] Added #dqDocxPreviewPaneV2284 inside Document View & Editor.');
}
if (work.includes(oldHeaderButtons)) {
  work = work.replace(oldHeaderButtons, newHeaderButtons);
  console.log('[OK] Added Edit Mode / Exact Word Preview toggle buttons.');
}

const helperAnchor = `  let syncTimer = null;
  document.getElementById('dqDocumentEditorV2280')?.addEventListener('input', () => {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncReferenceWordingFromEditor, 200);
  });`;

const helperReplacement = `  let syncTimer = null;
  document.getElementById('dqDocumentEditorV2280')?.addEventListener('input', () => {
    clearTimeout(syncTimer);
    syncTimer = setTimeout(syncReferenceWordingFromEditor, 200);
  });

  const ensureDocxPreviewLibV2284 = async () => {
    if (window.docx && typeof window.docx.renderAsync === 'function') return window.docx;
    const loadScript = (src) => new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.onload = resolve;
      s.onerror = reject;
      document.head.appendChild(s);
    });
    if (!window.JSZip) {
      await loadScript('https://cdn.jsdelivr.net/npm/jszip@3.10.1/dist/jszip.min.js');
    }
    if (!window.docx) {
      await loadScript('https://cdn.jsdelivr.net/npm/docx-preview@0.3.3/dist/docx-preview.min.js');
    }
    return window.docx;
  };

  const setDqEditorModeV2284 = async (mode) => {
    const editPane = document.getElementById('dqDocumentEditorV2280');
    const exactPane = document.getElementById('dqDocxPreviewPaneV2284');
    const btnEdit = document.getElementById('btnDqModeEditV2284');
    const btnExact = document.getElementById('btnDqModeExactV2284');
    if (!editPane || !exactPane) return;

    if (mode === 'exact') {
      editPane.classList.add('hidden');
      exactPane.classList.remove('hidden');
      if (btnEdit) btnEdit.className = 'px-2.5 py-1 bg-white text-slate-700 hover:bg-slate-50';
      if (btnExact) btnExact.className = 'px-2.5 py-1 bg-blue-700 text-white';

      exactPane.innerHTML = '<div class="p-6 text-center text-xs text-slate-500"><i class="fas fa-spinner fa-spin mr-1.5"></i>Rendering exact Word layout (.docx)...</div>';
      try {
        let arrayBuf = null;
        if (uploadedFilePayload?.file_base64 && /\.docx$/i.test(uploadedFilePayload.file_name || '')) {
          const b64 = String(uploadedFilePayload.file_base64).replace(/^data:[^;]+;base64,/, '');
          const bin = atob(b64);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) bytes[i] = bin.charCodeAt(i);
          arrayBuf = bytes.buffer;
        } else {
          const activeId = document.getElementById('dqIdV2280')?.value;
          if (activeId) {
            const resp = await fetch(\`/api/master/default-quotations/\${activeId}/download?_ts=\${Date.now()}\`, {
              headers: getToken() ? { Authorization: \`Bearer \${getToken()}\` } : {},
            });
            if (resp.ok) arrayBuf = await resp.arrayBuffer();
          }
        }
        if (!arrayBuf) {
          exactPane.innerHTML = '<div class="p-6 text-center text-xs text-slate-500">No .docx file available to preview. Please upload or select a .docx Master Quotation first.</div>';
          return;
        }
        const docxLib = await ensureDocxPreviewLibV2284();
        exactPane.innerHTML = '';
        await docxLib.renderAsync(arrayBuf, exactPane, null, { inWrapper: false, ignoreWidth: false, breakPages: true });
      } catch (err) {
        exactPane.innerHTML = \`<div class="p-6 text-center text-xs text-amber-800 bg-amber-50 rounded">Exact Word Preview could not be loaded (\${escapeHtml(err.message || 'network/format issue')}). Switch back to Edit Mode to view and edit the document.</div>\`;
      }
    } else {
      exactPane.classList.add('hidden');
      editPane.classList.remove('hidden');
      if (btnEdit) btnEdit.className = 'px-2.5 py-1 bg-blue-700 text-white';
      if (btnExact) btnExact.className = 'px-2.5 py-1 bg-white text-slate-700 hover:bg-slate-50';
    }
  };

  document.getElementById('btnDqModeEditV2284')?.addEventListener('click', () => setDqEditorModeV2284('edit'));
  document.getElementById('btnDqModeExactV2284')?.addEventListener('click', () => setDqEditorModeV2284('exact'));`;

if (work.includes(helperAnchor) && !work.includes('ensureDocxPreviewLibV2284')) {
  work = work.replace(helperAnchor, helperReplacement);
  console.log('[OK] Wired docx-preview Exact Word Preview renderer toggle.');
}

const backupPath = `${appJsPath}.bak_v2284`;
fs.writeFileSync(backupPath, origApp, 'utf8');
fs.writeFileSync(appJsPath, nl === '\r\n' ? work.replace(/\n/g, '\r\n') : work, 'utf8');
console.log(`[SUCCESS] Patched ${appJsPath} (v2.28.4). Backup saved at ${backupPath}`);
