/**
 * IIBMS v2.29.1 — Master Default Quotation Routes (Option A: PDF Viewer + Accurate Extraction)
 * - Supports both `pdf-parse` v1 (function) and v2 (`PDFParse` class) + pure-Node fallback
 * - Filters repeating PDF headers/footers across pages (PT Sinergi Adi Utama, OJK, OFFICE, address)
 * - Handles split-line labels & colons accurately for the 5 Reference Wording fields
 * - Preserves user's manual edits to the 5 Reference Wording fields on Save
 */
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

let pdfParseMod = null;
try {
  pdfParseMod = require('pdf-parse');
} catch {
  pdfParseMod = null;
}

function resolveDbPool() {
  const candidates = [
    '../../config/db',
    '../../config/database',
    '../../database/db',
    '../../database/pool',
    '../../db',
  ];
  for (const rel of candidates) {
    try {
      const mod = require(rel);
      if (mod && typeof mod.query === 'function') return mod;
      if (mod && mod.pool && typeof mod.pool.query === 'function') return mod.pool;
      if (mod && mod.default && typeof mod.default.query === 'function') return mod.default;
    } catch {}
  }
  throw new Error('Could not resolve MySQL pool for master_default_quotations.');
}

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads', 'default_quotations');
let tableEnsured = false;

async function ensureDefaultQuotationTable(pool) {
  if (tableEnsured) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS master_default_quotations (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      company_id BIGINT UNSIGNED NOT NULL DEFAULT 1,
      lob_id BIGINT UNSIGNED NOT NULL,
      sub_lob_id BIGINT UNSIGNED NOT NULL,
      file_name VARCHAR(255) NULL,
      file_mime VARCHAR(150) NULL,
      file_path VARCHAR(500) NULL,
      document_html LONGTEXT NULL,
      territorial_limit TEXT NULL,
      extended_coverage LONGTEXT NULL,
      additional_clauses LONGTEXT NULL,
      exclude_perils LONGTEXT NULL,
      deductible LONGTEXT NULL,
      version_no INT NOT NULL DEFAULT 1,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_by BIGINT UNSIGNED NULL,
      updated_by BIGINT UNSIGNED NULL,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_mdq_company_lob_sub (company_id, lob_id, sub_lob_id),
      KEY idx_mdq_lob_sub (lob_id, sub_lob_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
  `);
  tableEnsured = true;
}

function unescapePdfLiteral(str) {
  return String(str || '')
    .replace(/\\n/g, '\n')
    .replace(/\\r/g, '\r')
    .replace(/\\t/g, ' ')
    .replace(/\\\(/g, '(')
    .replace(/\\\)/g, ')')
    .replace(/\\\\/g, '\\')
    .replace(/\\([0-7]{1,3})/g, (_, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function extractTextFromPdfContentStream(contentStr) {
  const lines = [];
  const btRegex = /BT([\s\S]*?)ET/g;
  let btMatch;
  while ((btMatch = btRegex.exec(contentStr)) !== null) {
    const block = btMatch[1];
    let currentLine = '';
    const opRegex = /\(((?:\\.|[^\\()])*)\)\s*Tj|\[((?:\\.|[^\[\]])*)\]\s*TJ|\bT\*|\bTd\b|\bTD\b/g;
    let opMatch;
    while ((opMatch = opRegex.exec(block)) !== null) {
      const full = opMatch[0];
      if (opMatch[1] !== undefined) {
        currentLine += unescapePdfLiteral(opMatch[1]);
      } else if (opMatch[2] !== undefined) {
        const inner = opMatch[2];
        const strRegex = /\(((?:\\.|[^\\()])*)\)/g;
        let sm;
        while ((sm = strRegex.exec(inner)) !== null) {
          currentLine += unescapePdfLiteral(sm[1]);
        }
      } else if (full === 'T*' || full === 'Td' || full === 'TD') {
        if (currentLine.trim()) lines.push(currentLine.trim());
        currentLine = '';
      }
    }
    if (currentLine.trim()) lines.push(currentLine.trim());
  }
  return lines;
}

function extractPdfTextFallback(buf) {
  if (!Buffer.isBuffer(buf)) return [];
  const latin = buf.toString('latin1');
  const allLines = [];
  let pos = 0;
  while (pos < latin.length) {
    const streamIdx = latin.indexOf('stream', pos);
    if (streamIdx === -1) break;
    let dataStart = streamIdx + 6;
    if (latin[dataStart] === '\r' && latin[dataStart + 1] === '\n') dataStart += 2;
    else if (latin[dataStart] === '\n' || latin[dataStart] === '\r') dataStart += 1;
    const endIdx = latin.indexOf('endstream', dataStart);
    if (endIdx === -1) break;
    const rawSlice = buf.slice(dataStart, endIdx);
    const dictBefore = latin.slice(Math.max(0, streamIdx - 300), streamIdx);
    let decodedStr = '';
    if (/\/FlateDecode\b/.test(dictBefore)) {
      try {
        decodedStr = zlib.inflateSync(rawSlice).toString('latin1');
      } catch {
        try {
          decodedStr = zlib.inflateRawSync(rawSlice).toString('latin1');
        } catch {
          decodedStr = '';
        }
      }
    } else if (!/\/DCTDecode|\/JPXDecode|\/JBIG2Decode/.test(dictBefore)) {
      decodedStr = rawSlice.toString('latin1');
    }
    if (decodedStr && decodedStr.includes('BT') && decodedStr.includes('ET')) {
      const extracted = extractTextFromPdfContentStream(decodedStr);
      for (const line of extracted) {
        if (line && /[A-Za-z0-9]/.test(line)) allLines.push(line);
      }
    }
    pos = endIdx + 9;
  }
  return allLines;
}

function extractWordingFromLines(linesInput) {
  const result = {
    territorial_limit: '',
    extended_coverage: '',
    additional_clauses: '',
    exclude_perils: '',
    deductible: '',
  };
  const rawLines = Array.isArray(linesInput) ? linesInput : String(linesInput || '').split(/\r?\n/);
  const flatLines = [];
  for (const item of rawLines) {
    String(item || '').split(/\r?\n/).forEach((sub) => {
      const t = sub.replace(/\s+/g, ' ').trim();
      if (t) flatLines.push(t);
    });
  }

  const TARGET_MATCHERS = [
    { key: 'territorial_limit', re: /^territorial\s*limit\b\s*:?\s*(.*)$/i },
    { key: 'extended_coverage', re: /^extended\s*coverage\b\s*:?\s*(.*)$/i },
    { key: 'deductible', re: /^(?:deductible|own\s*risk)\b\s*:?\s*(.*)$/i },
    { key: 'additional_clauses', re: /^(?:additional\s*clauses?|clauses?)\b\s*:?\s*(.*)$/i },
    { key: 'exclude_perils', re: /^(?:exclude\s*perils?|exclusions?)\b\s*:?\s*(.*)$/i },
  ];

  // Repeating header/footer lines that must be ignored WITHOUT breaking the active multi-page section
  const IGNORE_HEADER_FOOTER = [
    /^:+$/,
    /^sinergi\b.*utama$/i,
    /^pt\.?\s*sinergi\s+adi\s+utama\b/i,
    /^insurance\s+brokers?\s*&?\s*consultants?/i,
    /^\(?izin\s+ojk\b/i,
    /^tanggal\s*:\s*18\s+april\s+2012/i,
    /^office\s*:?$/i,
    /^graha\s+as\b/i,
    /^jl\.?\s*prof\.?\s*dr\.?\s*soepomo/i,
    /^jakarta\s+selatan/i,
    /^telp\.?\s*\(?021\)?/i,
    /^page\s+\d+\s*(?:of\s+\d+)?$/i,
  ];

  const STOP_HEADINGS = [
    /^type\s+of\s+insurance\b/i,
    /^insured\s+name\b/i,
    /^the\s+insured\b/i,
    /^address\b/i,
    /^period\s+of\s+insurance\b/i,
    /^insured\s+interest\b/i,
    /^coverage\b/i,
    /^premium\s+rate\b/i,
    /^premium\s+calculation\b/i,
    /^security\b/i,
    /^brokerage\b/i,
    /^discount\b/i,
    /^confirmed\s+and\s+accepted\s+by\b/i,
    /^signed\s+for\s+and\s+on\s+behalf\s+of\b/i,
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
    if (IGNORE_HEADER_FOOTER.some((re) => re.test(rawLine))) {
      continue;
    }
    let matchedTarget = false;
    for (const tm of TARGET_MATCHERS) {
      const m = rawLine.match(tm.re);
      if (m) {
        activeKey = tm.key;
        const remainder = String(m[1] || '').replace(/^:\s*/, '').trim();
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
      const cleaned = rawLine.replace(/^:\s*/, '').trim();
      if (cleaned) buffers[activeKey].push(cleaned);
    }
  }

  for (const k of Object.keys(result)) {
    // Merge standalone item numbers like "1." with the next line if split by PDF layout
    const merged = [];
    const arr = buffers[k];
    for (let i = 0; i < arr.length; i += 1) {
      if (/^\d+\.$/.test(arr[i]) && i + 1 < arr.length) {
        merged.push(`${arr[i]} ${arr[i + 1]}`);
        i += 1;
      } else {
        merged.push(arr[i]);
      }
    }
    result[k] = merged.join('\n').trim();
  }
  return result;
}

async function extractPdfTextBestEffort(buf) {
  let lines = [];
  let engine = 'builtin_pdf';

  if (pdfParseMod) {
    try {
      if (typeof pdfParseMod === 'function') {
        // pdf-parse v1.x
        const parsed = await pdfParseMod(buf);
        if (parsed && parsed.text) {
          lines = String(parsed.text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          engine = 'pdf-parse-v1';
        }
      } else if (typeof pdfParseMod.PDFParse === 'function') {
        // pdf-parse v2.x
        const parser = new pdfParseMod.PDFParse({ data: buf });
        const parsed = await parser.getText();
        if (typeof parser.destroy === 'function') await parser.destroy();
        if (parsed && parsed.text) {
          lines = String(parsed.text).split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
          engine = 'pdf-parse-v2';
        }
      }
    } catch {
      lines = [];
    }
  }

  if (lines.length === 0) {
    lines = extractPdfTextFallback(buf);
    engine = 'builtin_pdf';
  }
  const wording = extractWordingFromLines(lines);
  const hasAnyWording = Object.values(wording).some((v) => String(v || '').trim() !== '');
  const warning = lines.length === 0
    ? 'No extractable text was detected on server. Client-side PDF extraction will be used if available, or you can enter Reference Wording manually.'
    : (!hasAnyWording
      ? 'PDF uploaded. None of the 5 standard wording headings were auto-detected. You can edit the Reference Wording fields manually below.'
      : '');
  return { wording, warning, engine, extractedLinesCount: lines.length };
}

async function saveUploadedPdfFile(fileName, fileBase64) {
  if (!fileName || !fileBase64) return null;
  const ext = path.extname(String(fileName)).toLowerCase();
  if (ext !== '.pdf') {
    const err = new Error('Master Quotation file must be in .pdf format.');
    err.status = 400;
    err.code = 'ERR_INVALID_FILE_TYPE';
    throw err;
  }
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
  const safeBase = path.basename(String(fileName)).replace(/[^a-zA-Z0-9._-]/g, '_');
  const storedName = `${Date.now()}_${safeBase}`;
  const fullPath = path.join(UPLOAD_DIR, storedName);
  const cleanB64 = String(fileBase64).replace(/^data:[^;]+;base64,/, '');
  const buf = Buffer.from(cleanB64, 'base64');
  if (buf.length < 4 || buf.slice(0, 4).toString('latin1') !== '%PDF') {
    const err = new Error('Uploaded file is not a valid PDF document.');
    err.status = 400;
    err.code = 'ERR_INVALID_PDF';
    throw err;
  }
  fs.writeFileSync(fullPath, buf);
  const parsed = await extractPdfTextBestEffort(buf);
  return {
    file_name: safeBase,
    file_mime: 'application/pdf',
    file_path: path.relative(process.cwd(), fullPath),
    parsed,
  };
}

function registerDefaultQuotationRoutes(router) {
  const pool = resolveDbPool();

  router.get('/default-quotations', async (req, res) => {
    try {
      await ensureDefaultQuotationTable(pool);
      const search = String(req.query.search || '').trim();
      const params = [];
      let where = 'WHERE 1=1';
      if (search) {
        where += ' AND (l.name LIKE ? OR l.code LIKE ? OR sl.name LIKE ? OR sl.code LIKE ? OR dq.file_name LIKE ?)';
        const like = `%${search}%`;
        params.push(like, like, like, like, like);
      }
      const [rows] = await pool.query(
        `SELECT dq.*, l.code AS cob_code, l.name AS cob_name, l.insurance_type,
                sl.code AS sub_cob_code, sl.name AS sub_cob_name
         FROM master_default_quotations dq
         LEFT JOIN lines_of_business l ON l.id = dq.lob_id
         LEFT JOIN sub_lines_of_business sl ON sl.id = dq.sub_lob_id
         ${where}
         ORDER BY dq.updated_at DESC, dq.id DESC`,
        params
      );
      res.json({ success: true, data: rows });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, code: err.code || 'ERR_DB', message: err.message });
    }
  });

  router.get('/default-quotations/by-cob', async (req, res) => {
    try {
      await ensureDefaultQuotationTable(pool);
      const cobId = Number(req.query.cob_id || 0);
      const subCobId = Number(req.query.sub_cob_id || 0);
      if (!cobId || !subCobId) {
        return res.json({ success: true, data: null });
      }
      const [rows] = await pool.query(
        `SELECT dq.*, l.code AS cob_code, l.name AS cob_name,
                sl.code AS sub_cob_code, sl.name AS sub_cob_name
         FROM master_default_quotations dq
         LEFT JOIN lines_of_business l ON l.id = dq.lob_id
         LEFT JOIN sub_lines_of_business sl ON sl.id = dq.sub_lob_id
         WHERE dq.lob_id = ? AND dq.sub_lob_id = ? AND dq.is_active = 1
         ORDER BY dq.version_no DESC, dq.id DESC
         LIMIT 1`,
        [cobId, subCobId]
      );
      res.json({ success: true, data: rows[0] || null });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, code: err.code || 'ERR_DB', message: err.message });
    }
  });

  router.post('/default-quotations/preview-upload', async (req, res) => {
    try {
      const { file_name, file_base64 } = req.body || {};
      if (!file_name || !file_base64) {
        return res.status(400).json({ success: false, code: 'ERR_VALIDATION', message: 'A .pdf file is required.' });
      }
      const ext = path.extname(String(file_name)).toLowerCase();
      if (ext !== '.pdf') {
        return res.status(400).json({ success: false, code: 'ERR_INVALID_FILE_TYPE', message: 'Master Quotation file must be in .pdf format.' });
      }
      const cleanB64 = String(file_base64).replace(/^data:[^;]+;base64,/, '');
      const buf = Buffer.from(cleanB64, 'base64');
      const parsed = await extractPdfTextBestEffort(buf);
      res.json({
        success: true,
        data: {
          ...parsed.wording,
          warning: parsed.warning || '',
          engine: parsed.engine,
        },
      });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, code: err.code || 'ERR_PARSE', message: err.message });
    }
  });

  router.get('/default-quotations/:id/content', async (req, res) => {
    try {
      await ensureDefaultQuotationTable(pool);
      const forceExtract = String(req.query.refresh || '') === '1';
      const [rows] = await pool.query(
        `SELECT dq.*, l.code AS cob_code, l.name AS cob_name, l.insurance_type,
                sl.code AS sub_cob_code, sl.name AS sub_cob_name
         FROM master_default_quotations dq
         LEFT JOIN lines_of_business l ON l.id = dq.lob_id
         LEFT JOIN sub_lines_of_business sl ON sl.id = dq.sub_lob_id
         WHERE dq.id = ? LIMIT 1`,
        [req.params.id]
      );
      const rec = rows[0];
      if (!rec) return res.status(404).json({ success: false, code: 'ERR_NOT_FOUND', message: 'Master Default Quotation not found.' });

      let warning = '';
      let wording = {
        territorial_limit: rec.territorial_limit ?? '',
        extended_coverage: rec.extended_coverage ?? '',
        additional_clauses: rec.additional_clauses ?? '',
        exclude_perils: rec.exclude_perils ?? '',
        deductible: rec.deductible ?? '',
      };

      const isPdf = /\.pdf$/i.test(String(rec.file_name || rec.file_path || ''));
      if (forceExtract && isPdf && rec.file_path) {
        const absPath = path.resolve(process.cwd(), rec.file_path);
        if (fs.existsSync(absPath)) {
          const buf = fs.readFileSync(absPath);
          const parsed = await extractPdfTextBestEffort(buf);
          wording = parsed.wording;
          warning = parsed.warning || '';
        }
      }

      res.json({
        success: true,
        data: {
          ...rec,
          ...wording,
          is_pdf: isPdf,
          warning,
        },
      });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, code: err.code || 'ERR_CONTENT', message: err.message });
    }
  });

  router.get('/default-quotations/:id/download', async (req, res) => {
    try {
      await ensureDefaultQuotationTable(pool);
      const [rows] = await pool.query('SELECT * FROM master_default_quotations WHERE id = ?', [req.params.id]);
      const rec = rows[0];
      if (!rec || !rec.file_path) {
        return res.status(404).json({ success: false, code: 'ERR_NOT_FOUND', message: 'Master Quotation file not found.' });
      }
      const absPath = path.resolve(process.cwd(), rec.file_path);
      if (!fs.existsSync(absPath)) {
        return res.status(404).json({ success: false, code: 'ERR_FILE_MISSING', message: 'Physical file not found on server.' });
      }
      if (String(req.query.inline || '') === '1' && /\.pdf$/i.test(rec.file_name || absPath)) {
        res.setHeader('Content-Type', 'application/pdf');
        res.setHeader('Content-Disposition', `inline; filename="${rec.file_name || 'master_quotation.pdf'}"`);
        return fs.createReadStream(absPath).pipe(res);
      }
      res.download(absPath, rec.file_name || 'master_quotation.pdf');
    } catch (err) {
      res.status(500).json({ success: false, code: 'ERR_DOWNLOAD', message: err.message });
    }
  });

  router.post('/default-quotations', async (req, res) => {
    try {
      await ensureDefaultQuotationTable(pool);
      const b = req.body || {};
      const lobId = Number(b.lob_id || b.cob_id || 0);
      const subLobId = Number(b.sub_lob_id || b.sub_cob_id || 0);
      if (!lobId || !subLobId) {
        return res.status(400).json({ success: false, code: 'ERR_VALIDATION', message: 'COB and Sub COB are required.' });
      }
      const savedFile = b.file_base64 ? await saveUploadedPdfFile(b.file_name, b.file_base64) : null;
      const fallbackWording = savedFile?.parsed?.wording || {
        territorial_limit: '',
        extended_coverage: '',
        additional_clauses: '',
        exclude_perils: '',
        deductible: '',
      };
      const wording = {
        territorial_limit: b.territorial_limit !== undefined ? String(b.territorial_limit) : fallbackWording.territorial_limit,
        extended_coverage: b.extended_coverage !== undefined ? String(b.extended_coverage) : fallbackWording.extended_coverage,
        additional_clauses: b.additional_clauses !== undefined ? String(b.additional_clauses) : fallbackWording.additional_clauses,
        exclude_perils: b.exclude_perils !== undefined ? String(b.exclude_perils) : fallbackWording.exclude_perils,
        deductible: b.deductible !== undefined ? String(b.deductible) : fallbackWording.deductible,
      };
      const warning = savedFile?.parsed?.warning || '';
      const userId = req.user?.id || null;

      const [existing] = await pool.query(
        'SELECT id, version_no, file_name, file_mime, file_path FROM master_default_quotations WHERE lob_id = ? AND sub_lob_id = ? LIMIT 1',
        [lobId, subLobId]
      );
      if (existing.length > 0) {
        const cur = existing[0];
        const nextVer = Number(cur.version_no || 1) + 1;
        await pool.query(
          `UPDATE master_default_quotations
           SET file_name = ?, file_mime = ?, file_path = ?,
               territorial_limit = ?, extended_coverage = ?, additional_clauses = ?,
               exclude_perils = ?, deductible = ?, version_no = ?, is_active = 1, updated_by = ?
           WHERE id = ?`,
          [
            savedFile ? savedFile.file_name : cur.file_name,
            savedFile ? savedFile.file_mime : cur.file_mime,
            savedFile ? savedFile.file_path : cur.file_path,
            wording.territorial_limit,
            wording.extended_coverage,
            wording.additional_clauses,
            wording.exclude_perils,
            wording.deductible,
            nextVer,
            userId,
            cur.id,
          ]
        );
        const [updated] = await pool.query('SELECT * FROM master_default_quotations WHERE id = ?', [cur.id]);
        return res.json({ success: true, data: { ...updated[0], warning } });
      }
      const [result] = await pool.query(
        `INSERT INTO master_default_quotations
          (company_id, lob_id, sub_lob_id, file_name, file_mime, file_path, document_html,
           territorial_limit, extended_coverage, additional_clauses, exclude_perils, deductible,
           version_no, is_active, created_by, updated_by)
         VALUES (1, ?, ?, ?, ?, ?, '', ?, ?, ?, ?, ?, 1, 1, ?, ?)`,
        [
          lobId,
          subLobId,
          savedFile ? savedFile.file_name : (b.file_name || null),
          savedFile ? savedFile.file_mime : null,
          savedFile ? savedFile.file_path : null,
          wording.territorial_limit,
          wording.extended_coverage,
          wording.additional_clauses,
          wording.exclude_perils,
          wording.deductible,
          userId,
          userId,
        ]
      );
      const [created] = await pool.query('SELECT * FROM master_default_quotations WHERE id = ?', [result.insertId]);
      res.status(201).json({ success: true, data: { ...created[0], warning } });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, code: err.code || 'ERR_SAVE', message: err.message });
    }
  });

  router.put('/default-quotations/:id', async (req, res) => {
    try {
      await ensureDefaultQuotationTable(pool);
      const [rows] = await pool.query('SELECT * FROM master_default_quotations WHERE id = ?', [req.params.id]);
      const cur = rows[0];
      if (!cur) return res.status(404).json({ success: false, code: 'ERR_NOT_FOUND', message: 'Master Default Quotation not found.' });
      const b = req.body || {};
      const savedFile = b.file_base64 ? await saveUploadedPdfFile(b.file_name, b.file_base64) : null;
      const wording = {
        territorial_limit: b.territorial_limit !== undefined ? String(b.territorial_limit) : (cur.territorial_limit ?? ''),
        extended_coverage: b.extended_coverage !== undefined ? String(b.extended_coverage) : (cur.extended_coverage ?? ''),
        additional_clauses: b.additional_clauses !== undefined ? String(b.additional_clauses) : (cur.additional_clauses ?? ''),
        exclude_perils: b.exclude_perils !== undefined ? String(b.exclude_perils) : (cur.exclude_perils ?? ''),
        deductible: b.deductible !== undefined ? String(b.deductible) : (cur.deductible ?? ''),
      };
      const warning = savedFile?.parsed?.warning || '';
      const nextVer = Number(cur.version_no || 1) + 1;

      await pool.query(
        `UPDATE master_default_quotations
         SET file_name = ?, file_mime = ?, file_path = ?,
             territorial_limit = ?, extended_coverage = ?, additional_clauses = ?,
             exclude_perils = ?, deductible = ?, version_no = ?, updated_by = ?
         WHERE id = ?`,
        [
          savedFile ? savedFile.file_name : cur.file_name,
          savedFile ? savedFile.file_mime : cur.file_mime,
          savedFile ? savedFile.file_path : cur.file_path,
          wording.territorial_limit,
          wording.extended_coverage,
          wording.additional_clauses,
          wording.exclude_perils,
          wording.deductible,
          nextVer,
          req.user?.id || null,
          cur.id,
        ]
      );
      const [updated] = await pool.query('SELECT * FROM master_default_quotations WHERE id = ?', [cur.id]);
      res.json({ success: true, data: { ...updated[0], warning } });
    } catch (err) {
      res.status(err.status || 500).json({ success: false, code: err.code || 'ERR_UPDATE', message: err.message });
    }
  });

  router.patch('/default-quotations/:id/soft-delete', async (req, res) => {
    try {
      await ensureDefaultQuotationTable(pool);
      await pool.query('UPDATE master_default_quotations SET is_active = 0, updated_by = ? WHERE id = ?', [req.user?.id || null, req.params.id]);
      res.json({ success: true, message: 'Master Default Quotation deactivated.' });
    } catch (err) {
      res.status(500).json({ success: false, code: 'ERR_DELETE', message: err.message });
    }
  });

  router.patch('/default-quotations/:id/restore', async (req, res) => {
    try {
      await ensureDefaultQuotationTable(pool);
      await pool.query('UPDATE master_default_quotations SET is_active = 1, updated_by = ? WHERE id = ?', [req.user?.id || null, req.params.id]);
      res.json({ success: true, message: 'Master Default Quotation restored.' });
    } catch (err) {
      res.status(500).json({ success: false, code: 'ERR_RESTORE', message: err.message });
    }
  });
}

module.exports = {
  registerDefaultQuotationRoutes,
  extractPdfTextBestEffort,
  extractWordingFromLines,
};
