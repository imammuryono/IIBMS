/**
 * IIBMS Monthly Report & Monthly Closed Policy Enhancement v1.90
 *
 * Aturan Revisi:
 * 1. Nama laporan/tabel "Production & Portfolio Summary Report" -> "Monthly Report".
 * 2. Tampilan tabel Monthly Report tidak menampilkan pembanding tahun lalu (YoY)
 *    dan tidak menampilkan % kenaikan/penurunan (PPH 2% & PPN 2.2% tetap utuh).
 * 3. Nama tabel "Closed Policy Portfolio" -> "Monthly Closed Policy" dengan
 *    perapian kolom INSURED agar tidak menumpuk.
 * 4. Paging pada tabel Monthly Closed Policy dibatasi 10 nomor per halaman
 *    (reset ke halaman 1 saat filter berubah).
 * 5. Feature preservation: tidak mengubah perhitungan maupun modul lain.
 */
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) {
    module.exports = api;
  }
  if (root && typeof root === 'object') {
    root.IIBMSMonthlyReport = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const MONTHLY_REPORT_TITLE = 'Monthly Report';
  const MONTHLY_CLOSED_POLICY_TITLE = 'Monthly Closed Policy';
  const MONTHLY_CLOSED_POLICY_PAGE_SIZE = 10;

  const INSURED_COLUMN_STYLE = {
    className: 'min-w-[220px] max-w-[300px] whitespace-normal break-words leading-snug align-top',
    minWidth: '220px',
    maxWidth: '300px',
    whiteSpace: 'normal',
    wordBreak: 'break-word',
    lineHeight: '1.35',
    verticalAlign: 'top',
  };

  function isYoYOrGrowthHeader(headerText) {
    const text = String(headerText || '').trim();
    if (!text) return false;
    // Preserve tax rate columns such as "PPH 2%" and "PPN 2.2%"
    if (/^(pph|ppn|vat|wht)\b/i.test(text)) return false;
    return (
      /last\s*year|prev(ious)?\s*year|prior\s*year|tahun\s*lalu|\byoy\b|vs\.?\s*\d{4}/i.test(text) ||
      /growth|variance|kenaikan|penurunan|%\s*(change|diff|growth|var|yoy|inc|dec)|(change|diff|growth|var|yoy|inc|dec)\s*%/i.test(text) ||
      /^[+-]?\s*%\s*$/i.test(text)
    );
  }

  function stripYoYComparisonColumns(columns = []) {
    const list = Array.isArray(columns) ? columns : [];
    return list.filter((col) => {
      const label = typeof col === 'string' ? col : (col?.label || col?.header || col?.title || '');
      return !isYoYOrGrowthHeader(label);
    });
  }

  function paginateMonthlyClosedPolicy(rows = [], page = 1, pageSize = MONTHLY_CLOSED_POLICY_PAGE_SIZE) {
    const list = Array.isArray(rows) ? rows : [];
    const safePageSize = Math.max(1, Number(pageSize) || MONTHLY_CLOSED_POLICY_PAGE_SIZE);
    const totalItems = list.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / safePageSize));
    const currentPage = Math.min(Math.max(1, Number(page) || 1), totalPages);
    const startIndex = (currentPage - 1) * safePageSize;
    const endIndex = Math.min(startIndex + safePageSize, totalItems);
    const pageRows = list.slice(startIndex, endIndex);
    const numberedRows = pageRows.map((item, idx) => ({
      ...(item && typeof item === 'object' ? item : { value: item }),
      _rowNo: startIndex + idx + 1,
    }));

    return {
      rows: pageRows,
      numberedRows,
      page: currentPage,
      pageSize: safePageSize,
      totalItems,
      totalPages,
      startIndex,
      endIndex,
      displayFrom: totalItems === 0 ? 0 : startIndex + 1,
      displayTo: endIndex,
    };
  }

  function replaceHeadingTextPreservingIcon(el, oldPattern, newText) {
    if (!el) return false;
    const fullText = (el.textContent || '').trim();
    if (!oldPattern.test(fullText)) return false;

    const icon = el.querySelector('i, svg');
    if (icon) {
      const iconClone = icon.cloneNode(true);
      el.innerHTML = '';
      el.appendChild(iconClone);
      el.appendChild(document.createTextNode(' ' + newText));
    } else {
      el.textContent = newText;
    }
    return true;
  }

  function cleanMonthlyReportTable(table) {
    if (!table) return;
    const headerCells = Array.from(table.querySelectorAll('thead th'));
    if (!headerCells.length) return;

    const removeIndices = [];
    headerCells.forEach((th, idx) => {
      if (isYoYOrGrowthHeader(th.textContent)) {
        removeIndices.push(idx);
      }
    });

    if (removeIndices.length) {
      const removeSet = new Set(removeIndices);
      table.querySelectorAll('tr').forEach((tr) => {
        const cells = Array.from(tr.children);
        cells.forEach((cell, idx) => {
          if (removeSet.has(idx)) {
            cell.style.display = 'none';
            cell.setAttribute('data-yoy-hidden', '1');
          }
        });
      });
    }

    // Hide standalone YoY / % growth badges inside Monthly Report cells if rendered inline
    table.querySelectorAll('tbody td').forEach((td) => {
      td.querySelectorAll('span, div, small').forEach((node) => {
        const txt = (node.textContent || '').trim();
        if (
          /^(vs\.?\s*\d{4}|last\s*year|prev\s*year|yoy)/i.test(txt) ||
          /^[+-]\s*\d+(\.\d+)?\s*%$/i.test(txt)
        ) {
          node.style.display = 'none';
        }
      });
    });
  }

  function formatInsuredColumn(table) {
    if (!table) return;
    const headers = Array.from(table.querySelectorAll('thead th'));
    if (!headers.length) return;

    const insuredIdx = headers.findIndex((th) => /\binsured\b/i.test(th.textContent || ''));
    if (insuredIdx === -1) return;

    const applyStyle = (cell) => {
      cell.style.minWidth = INSURED_COLUMN_STYLE.minWidth;
      cell.style.maxWidth = INSURED_COLUMN_STYLE.maxWidth;
      cell.style.whiteSpace = INSURED_COLUMN_STYLE.whiteSpace;
      cell.style.wordBreak = INSURED_COLUMN_STYLE.wordBreak;
      cell.style.lineHeight = INSURED_COLUMN_STYLE.lineHeight;
      cell.style.verticalAlign = INSURED_COLUMN_STYLE.verticalAlign;
      cell.style.overflowWrap = 'anywhere';
    };

    applyStyle(headers[insuredIdx]);
    table.querySelectorAll('tbody tr').forEach((tr) => {
      const cells = Array.from(tr.children);
      if (cells.length <= 1) return; // skip empty-state colspan row
      cells.forEach((cell, idx) => {
        if (idx === insuredIdx) {
          applyStyle(cell);
        } else {
          cell.style.verticalAlign = 'top';
        }
      });
    });
  }

  function applyClosedPolicyPagination(table) {
    if (!table) return;
    const tbody = table.querySelector('tbody');
    if (!tbody) return;

    const allRows = Array.from(tbody.querySelectorAll('tr')).filter((tr) => {
      if (tr.children.length === 1 && tr.children[0].hasAttribute('colspan')) return false;
      return true;
    });

    const container = table.closest('.table-responsive, .overflow-x-auto') || table.parentElement;
    if (!container || !container.parentElement) return;

    const sig = `${allRows.length}|${allRows.map((r) => (r.textContent || '').slice(0, 32)).join('~')}`;
    const prevSig = table.dataset.mcpSig || '';
    let currentPage = Number(table.dataset.mcpPage || '1') || 1;
    if (prevSig !== sig) {
      currentPage = 1;
      table.dataset.mcpSig = sig;
    }

    const totalItems = allRows.length;
    const totalPages = Math.max(1, Math.ceil(totalItems / MONTHLY_CLOSED_POLICY_PAGE_SIZE));
    currentPage = Math.min(Math.max(1, currentPage), totalPages);
    table.dataset.mcpPage = String(currentPage);

    const startIndex = (currentPage - 1) * MONTHLY_CLOSED_POLICY_PAGE_SIZE;
    const endIndex = Math.min(startIndex + MONTHLY_CLOSED_POLICY_PAGE_SIZE, totalItems);

    const headers = Array.from(table.querySelectorAll('thead th'));
    const noColIdx = headers.findIndex((th) => /^(no\.?|#)$/i.test((th.textContent || '').trim()));

    allRows.forEach((tr, idx) => {
      const visible = idx >= startIndex && idx < endIndex;
      tr.style.display = visible ? '' : 'none';
      if (noColIdx !== -1 && tr.children[noColIdx]) {
        tr.children[noColIdx].textContent = String(idx + 1);
      }
    });

    let pager = container.parentElement.querySelector('[data-mcp-pager="1"]');
    if (!pager) {
      pager = document.createElement('div');
      pager.setAttribute('data-mcp-pager', '1');
      pager.className = 'px-4 py-3 border-t bg-slate-50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600';
      container.insertAdjacentElement('afterend', pager);
    }

    const displayFrom = totalItems === 0 ? 0 : startIndex + 1;
    const displayTo = endIndex;
    pager.innerHTML = `
      <div>Showing <span class="font-semibold text-slate-800">${displayFrom}–${displayTo}</span> of <span class="font-semibold text-slate-800">${totalItems}</span> closed policies (10 per page)</div>
      <div class="flex items-center gap-2">
        <button type="button" data-mcp-prev="1" ${currentPage <= 1 ? 'disabled' : ''} class="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold">Prev</button>
        <span class="font-mono font-semibold text-slate-700">Page ${currentPage} of ${totalPages}</span>
        <button type="button" data-mcp-next="1" ${currentPage >= totalPages ? 'disabled' : ''} class="px-3 py-1.5 rounded border border-slate-300 bg-white hover:bg-slate-100 disabled:opacity-40 font-semibold">Next</button>
      </div>
    `;

    const prevBtn = pager.querySelector('[data-mcp-prev="1"]');
    const nextBtn = pager.querySelector('[data-mcp-next="1"]');
    if (prevBtn) {
      prevBtn.onclick = () => {
        if (currentPage > 1) {
          table.dataset.mcpPage = String(currentPage - 1);
          applyClosedPolicyPagination(table);
        }
      };
    }
    if (nextBtn) {
      nextBtn.onclick = () => {
        if (currentPage < totalPages) {
          table.dataset.mcpPage = String(currentPage + 1);
          applyClosedPolicyPagination(table);
        }
      };
    }
  }

  function applyMonthlyReportEnhancements() {
    if (typeof document === 'undefined') return false;
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, h4'));
    let touched = false;

    for (const h of headings) {
      if (replaceHeadingTextPreservingIcon(h, /Production\s*&\s*Portfolio\s*Summary\s*Report/i, MONTHLY_REPORT_TITLE)) {
        touched = true;
      }
      if (replaceHeadingTextPreservingIcon(h, /Closed\s*Policy\s*Portfolio/i, MONTHLY_CLOSED_POLICY_TITLE)) {
        touched = true;
      }
    }

    const tables = Array.from(document.querySelectorAll('table'));
    for (const table of tables) {
      const headersText = Array.from(table.querySelectorAll('thead th'))
        .map((th) => (th.textContent || '').trim().toUpperCase());

      if (headersText.includes('MONTH') && headersText.includes('PREMIUM')) {
        cleanMonthlyReportTable(table);
        touched = true;
      }

      const card = table.closest('.bg-white, section, div');
      const cardHeading = card ? card.querySelector('h2, h3, h4') : null;
      const isClosedPolicyTable =
        (cardHeading && /Monthly\s*Closed\s*Policy|Closed\s*Policy\s*Portfolio/i.test(cardHeading.textContent || '')) ||
        (headersText.some((t) => /\bINSURED\b/.test(t)) && headersText.some((t) => /POLICY\s*NO/i.test(t)));

      if (isClosedPolicyTable) {
        formatInsuredColumn(table);
        applyClosedPolicyPagination(table);
        touched = true;
      }
    }

    return touched;
  }

  if (typeof window !== 'undefined' && typeof MutationObserver !== 'undefined') {
    let scheduled = false;
    const scheduleRun = () => {
      if (scheduled) return;
      scheduled = true;
      setTimeout(() => {
        scheduled = false;
        applyMonthlyReportEnhancements();
      }, 40);
    };

    const initObserver = () => {
      applyMonthlyReportEnhancements();
      const obs = new MutationObserver(scheduleRun);
      if (document.body) {
        obs.observe(document.body, { childList: true, subtree: true });
      }
    };

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', initObserver);
    } else {
      initObserver();
    }
  }

  return {
    MONTHLY_REPORT_TITLE,
    MONTHLY_CLOSED_POLICY_TITLE,
    MONTHLY_CLOSED_POLICY_PAGE_SIZE,
    INSURED_COLUMN_STYLE,
    isYoYOrGrowthHeader,
    stripYoYComparisonColumns,
    paginateMonthlyClosedPolicy,
    applyMonthlyReportEnhancements,
  };
});
