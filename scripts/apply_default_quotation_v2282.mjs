/**
 * IIBMS v2.28.2 — Frontend Patcher for Document View & Editor (Word-like A4 Canvas + 650px Scroll + Reload Original)
 * Updates ONLY the Document View & Editor block inside renderMasterDefaultQuotationView in frontend/js/app.js.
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

const oldEditorBlock = `        <div class="border border-slate-200 rounded-lg overflow-hidden">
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
        </div>`;

const newEditorBlock = `        <div class="border border-slate-300 rounded-xl overflow-hidden shadow-sm">
          <div class="px-4 py-2.5 bg-slate-100 border-b border-slate-300 flex flex-wrap items-center justify-between gap-2">
            <span class="font-bold text-slate-800"><i class="fas fa-file-word mr-1.5 text-blue-700"></i>Document View &amp; Editor (Format Dokumen Word)</span>
            <div class="flex flex-wrap items-center gap-1.5">
              <button type="button" id="btnReloadOriginalDocV2282" class="hidden px-2.5 py-1 bg-amber-50 text-amber-800 border border-amber-300 rounded text-[11px] font-semibold hover:bg-amber-100" title="Render ulang tampilan dokumen langsung dari file asli .docx/.doc">
                <i class="fas fa-sync-alt mr-1"></i>Muat Ulang dari File Asli (.docx)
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
        </div>`;

if (work.includes(oldEditorBlock)) {
  work = work.replace(oldEditorBlock, newEditorBlock);
  console.log('[OK] Upgraded Document View & Editor to A4 Word-like canvas (650px internal scroll) with alignment/indent toolbar.');
} else if (work.includes('id="dqDocumentCanvasV2282"')) {
  console.log('[OK] Document View & Editor A4 canvas already applied.');
} else {
  console.error('[ERROR] Could not locate oldEditorBlock in frontend/js/app.js');
  process.exit(1);
}

// Wire openDefaultQuotationIntoEditor to support refresh=1 and toggle #btnReloadOriginalDocV2282
const oldOpenFn = `  const openDefaultQuotationIntoEditor = async (dqId) => {
    try {
      const res = await apiRequest(\`/master/default-quotations/\${dqId}/content?_ts=\${Date.now()}\`, { cache: 'no-store' });`;

const newOpenFn = `  const openDefaultQuotationIntoEditor = async (dqId, forceRefresh = false) => {
    try {
      const res = await apiRequest(\`/master/default-quotations/\${dqId}/content?\${forceRefresh ? 'refresh=1&' : ''}_ts=\${Date.now()}\`, { cache: 'no-store' });`;

if (work.includes(oldOpenFn)) {
  work = work.replace(oldOpenFn, newOpenFn);
  console.log('[OK] Updated openDefaultQuotationIntoEditor to support forceRefresh.');
}

const oldFocusLine = `      document.getElementById('dqDocumentEditorV2280').scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('dqDocumentEditorV2280').focus();`;

const newFocusLine = `      const reloadBtn = document.getElementById('btnReloadOriginalDocV2282');
      if (reloadBtn) {
        reloadBtn.classList.toggle('hidden', !rec.file_path);
        reloadBtn.onclick = () => openDefaultQuotationIntoEditor(rec.id, true);
      }
      document.getElementById('dqDocumentCanvasV2282')?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      document.getElementById('dqDocumentEditorV2280')?.focus();`;

if (work.includes(oldFocusLine)) {
  work = work.replace(oldFocusLine, newFocusLine);
  console.log('[OK] Wired #btnReloadOriginalDocV2282 to re-render from original stored file.');
}

const oldResetLine = `    document.getElementById('dqDocumentEditorV2280').innerHTML = '';`;
const newResetLine = `    document.getElementById('dqDocumentEditorV2280').innerHTML = '';
    document.getElementById('btnReloadOriginalDocV2282')?.classList.add('hidden');`;

if (work.includes(oldResetLine) && !work.includes("document.getElementById('btnReloadOriginalDocV2282')?.classList.add('hidden');")) {
  work = work.replace(oldResetLine, newResetLine);
}

const backupPath = `${appJsPath}.bak_v2282`;
fs.writeFileSync(backupPath, origApp, 'utf8');
fs.writeFileSync(appJsPath, nl === '\r\n' ? work.replace(/\n/g, '\r\n') : work, 'utf8');
console.log(`[SUCCESS] Patched ${appJsPath} (v2.28.2). Backup saved at ${backupPath}`);
