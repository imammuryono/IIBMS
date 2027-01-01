/**
 * IIBMS Document Signature & Anti-Forgery Security Engine (v2.16)
 * - Generates tamper-evident HMAC-SHA256 security codes bound to each document:
 *   Quotation Slip (QS), Placing Slip (PS), Endorsement (EN), Debit Note (DN), Credit Note (CN).
 * - Embeds Signer Identity (Muryono / CIIB) + Document Binding + Hidden `Sec. Code: SAU-...`
 *   directly INSIDE the generated ISO/IEC 18004 QR Code SVG data URL so the security code is
 *   not visibly printed on the page and is revealed only when scanned.
 * - Zero external npm dependencies.
 */
const crypto = require('node:crypto');

const SIGNER_IDENTITY_HEADER = [
  'Muryono',
  'Level 7/66222-2412-7-0001734-2024',
  'CIIB/12020-0846',
].join('\n');

const DOC_TYPE_MAP = {
  QUOTATION_SLIP: { code: 'QS', label: 'QUOTATION SLIP' },
  INSURER_QUOTATION: { code: 'QS', label: 'QUOTATION SLIP' },
  CLIENT_QUOTATION: { code: 'QS', label: 'QUOTATION SLIP' },
  QS: { code: 'QS', label: 'QUOTATION SLIP' },
  PLACING_SLIP: { code: 'PS', label: 'PLACING SLIP' },
  INSURER_PLACING: { code: 'PS', label: 'PLACING SLIP' },
  PS: { code: 'PS', label: 'PLACING SLIP' },
  ENDORSEMENT: { code: 'EN', label: 'ENDORSEMENT' },
  EN: { code: 'EN', label: 'ENDORSEMENT' },
  DEBIT_NOTE: { code: 'DN', label: 'DEBIT NOTE' },
  DN: { code: 'DN', label: 'DEBIT NOTE' },
  CREDIT_NOTE: { code: 'CN', label: 'CREDIT NOTE' },
  CN: { code: 'CN', label: 'CREDIT NOTE' },
};

function getSigningSecret() {
  return String(
    process.env.DOC_SIGN_SECRET
    || process.env.JWT_SECRET
    || 'IIBMS-SAU-ENTERPRISE-DOC-SIGN-KEY-V216'
  );
}

function normalizeDocMeta(params = {}) {
  const rawType = String(params.doc_type || params.note_type || 'QS').trim().toUpperCase();
  const mapped = DOC_TYPE_MAP[rawType] || { code: 'QS', label: 'QUOTATION SLIP' };
  const docNo = String(params.doc_no || params.note_number || params.reg_no || '-').trim();
  const policyNo = String(params.policy_no || '-').trim();
  const partyName = String(params.party_name || params.client_name || params.insurer_name || '-').trim().slice(0, 48);
  const currency = String(params.currency_code || 'IDR').trim().toUpperCase();
  const amountNum = Number(params.total_amount ?? params.gross_premium ?? 0);
  const amountStr = Number.isFinite(amountNum) ? amountNum.toFixed(2) : '0.00';
  const yearMatch = String(params.doc_year || params.closing_year || new Date().getFullYear()).match(/\d{4}/);
  const docYear = yearMatch ? yearMatch[0] : String(new Date().getFullYear());
  const versionNo = String(params.version_no || 1);
  return {
    typeCode: mapped.code,
    typeLabel: mapped.label,
    docNo,
    policyNo,
    partyName,
    currency,
    amountStr,
    docYear,
    versionNo,
  };
}

function generateDocumentSecurityCode(params = {}) {
  const m = normalizeDocMeta(params);
  const canonical = [
    m.typeCode,
    m.docNo.toUpperCase(),
    m.policyNo.toUpperCase(),
    m.partyName.toUpperCase(),
    m.currency,
    m.amountStr,
    m.docYear,
    m.versionNo,
  ].join('|');

  const digest = crypto
    .createHmac('sha256', getSigningSecret())
    .update(canonical, 'utf8')
    .digest('hex')
    .toUpperCase();

  return `SAU-${m.typeCode}-${m.docYear}-${digest.slice(0, 4)}-${digest.slice(4, 8)}-${digest.slice(8, 12)}`;
}

function verifyDocumentSignature(params = {}, providedCode = '') {
  const expected = generateDocumentSecurityCode(params);
  const candidate = String(providedCode || '').trim().toUpperCase();
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(candidate, 'utf8');
  if (a.length !== b.length) return { valid: false, expected_prefix: expected.slice(0, 12) };
  return {
    valid: crypto.timingSafeEqual(a, b),
    doc_type: normalizeDocMeta(params).typeCode,
  };
}

// ==================== PURE-JS ISO/IEC 18004 QR CODE ENCODER ====================
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) GF_EXP[i] = GF_EXP[i - 255];
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Array(ecCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ res.shift();
    res.push(0);
    if (factor !== 0) {
      for (let i = 0; i < ecCount; i += 1) {
        res[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return res;
}

const QR_VERSIONS_L = [
  null,
  { v: 1, dataCap: 19, ecPerBlock: 7, blocks: [[1, 19]], align: [] },
  { v: 2, dataCap: 34, ecPerBlock: 10, blocks: [[1, 34]], align: [6, 18] },
  { v: 3, dataCap: 55, ecPerBlock: 15, blocks: [[1, 55]], align: [6, 22] },
  { v: 4, dataCap: 80, ecPerBlock: 20, blocks: [[1, 80]], align: [6, 26] },
  { v: 5, dataCap: 108, ecPerBlock: 26, blocks: [[1, 108]], align: [6, 30] },
  { v: 6, dataCap: 136, ecPerBlock: 18, blocks: [[2, 68]], align: [6, 34] },
  { v: 7, dataCap: 156, ecPerBlock: 20, blocks: [[2, 78]], align: [6, 22, 38] },
  { v: 8, dataCap: 194, ecPerBlock: 24, blocks: [[2, 97]], align: [6, 24, 42] },
  { v: 9, dataCap: 232, ecPerBlock: 30, blocks: [[2, 116]], align: [6, 26, 46] },
  { v: 10, dataCap: 274, ecPerBlock: 18, blocks: [[2, 68], [2, 69]], align: [6, 28, 50] },
  { v: 11, dataCap: 324, ecPerBlock: 20, blocks: [[4, 81]], align: [6, 30, 54] },
  { v: 12, dataCap: 370, ecPerBlock: 24, blocks: [[2, 92], [2, 93]], align: [6, 32, 58] },
];

const VERSION_INFO_BITS = {
  7: 0x07c94,
  8: 0x085bc,
  9: 0x09a99,
  10: 0x0a4d3,
  11: 0x0bbf6,
  12: 0x0c762,
};

const FORMAT_INFO_L = [0x77c4, 0x72f3, 0x7daa, 0x789d, 0x662f, 0x6318, 0x6c41, 0x6976];

function encodeQrMatrix(text) {
  const bytes = Buffer.from(String(text || ''), 'utf8');
  let spec = null;
  for (let v = 1; v < QR_VERSIONS_L.length; v += 1) {
    const s = QR_VERSIONS_L[v];
    const lenBits = v <= 9 ? 8 : 16;
    if (4 + lenBits + bytes.length * 8 <= s.dataCap * 8) {
      spec = s;
      break;
    }
  }
  if (!spec) {
    throw new Error('QR payload exceeds supported version 12 capacity');
  }

  const bits = [];
  const pushBits = (val, len) => {
    for (let i = len - 1; i >= 0; i -= 1) bits.push((val >>> i) & 1);
  };
  pushBits(0b0100, 4);
  pushBits(bytes.length, spec.v <= 9 ? 8 : 16);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = spec.dataCap * 8;
  const termLen = Math.min(4, maxBits - bits.length);
  for (let i = 0; i < termLen; i += 1) bits.push(0);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords = [];
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j += 1) val = (val << 1) | bits[i + j];
    dataCodewords.push(val);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCodewords.length < spec.dataCap) {
    dataCodewords.push(padBytes[padIdx % 2]);
    padIdx += 1;
  }

  const dataBlocks = [];
  const ecBlocks = [];
  let offset = 0;
  for (const [count, size] of spec.blocks) {
    for (let b = 0; b < count; b += 1) {
      const blk = dataCodewords.slice(offset, offset + size);
      offset += size;
      dataBlocks.push(blk);
      ecBlocks.push(rsRemainder(blk, spec.ecPerBlock));
    }
  }

  const finalCodewords = [];
  const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) finalCodewords.push(blk[i]);
    }
  }
  for (let i = 0; i < spec.ecPerBlock; i += 1) {
    for (const blk of ecBlocks) finalCodewords.push(blk[i]);
  }

  const size = 17 + spec.v * 4;
  const modules = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
  const isFunc = Array.from({ length: size }, () => new Uint8Array(size));

  const setFunc = (r, c, dark) => {
    if (r >= 0 && r < size && c >= 0 && c < size) {
      modules[r][c] = dark ? 1 : 0;
      isFunc[r][c] = 1;
    }
  };

  const drawFinder = (r0, c0) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = r0 + dr;
        const c = c0 + dc;
        if (r < 0 || r >= size || c < 0 || c >= size) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inOuter && (
          dr === 0 || dr === 6 || dc === 0 || dc === 6
          || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4)
        );
        setFunc(r, c, dark);
      }
    }
  };
  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  for (let i = 8; i < size - 8; i += 1) {
    setFunc(6, i, i % 2 === 0);
    setFunc(i, 6, i % 2 === 0);
  }

  for (const r0 of spec.align) {
    for (const c0 of spec.align) {
      if ((r0 === 6 && c0 === 6) || (r0 === 6 && c0 === size - 7) || (r0 === size - 7 && c0 === 6)) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          setFunc(r0 + dr, c0 + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
        }
      }
    }
  }

  setFunc(size - 8, 8, true);

  for (let i = 0; i <= 8; i += 1) {
    if (i !== 6) {
      setFunc(8, i, false);
      setFunc(i, 8, false);
    }
  }
  for (let i = 0; i < 8; i += 1) {
    setFunc(8, size - 1 - i, false);
    if (i < 7) setFunc(size - 1 - i, 8, false);
  }

  if (spec.v >= 7 && VERSION_INFO_BITS[spec.v]) {
    const vBits = VERSION_INFO_BITS[spec.v];
    for (let i = 0; i < 18; i += 1) {
      const bit = Boolean((vBits >>> i) & 1);
      const a = Math.floor(i / 3);
      const b = size - 11 + (i % 3);
      setFunc(a, b, bit);
      setFunc(b, a, bit);
    }
  }

  const allBits = [];
  for (const cw of finalCodewords) {
    for (let i = 7; i >= 0; i -= 1) allBits.push((cw >>> i) & 1);
  }
  let bitIdx = 0;
  let upward = true;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let vert = 0; vert < size; vert += 1) {
      const r = upward ? (size - 1 - vert) : vert;
      for (let j = 0; j < 2; j += 1) {
        const c = right - j;
        if (!isFunc[r][c]) {
          modules[r][c] = bitIdx < allBits.length ? allBits[bitIdx] : 0;
          bitIdx += 1;
        }
      }
    }
    upward = !upward;
  }

  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (!isFunc[r][c] && ((r + c) % 2 === 0)) {
        modules[r][c] ^= 1;
      }
    }
  }

  const fmt = FORMAT_INFO_L[0];
  for (let i = 0; i <= 5; i += 1) setFunc(8, i, Boolean((fmt >>> (14 - i)) & 1));
  setFunc(8, 7, Boolean((fmt >>> 8) & 1));
  setFunc(8, 8, Boolean((fmt >>> 7) & 1));
  setFunc(7, 8, Boolean((fmt >>> 6) & 1));
  for (let i = 9; i < 15; i += 1) setFunc(14 - i, 8, Boolean((fmt >>> (14 - i)) & 1));

  for (let i = 0; i < 8; i += 1) setFunc(8, size - 1 - i, Boolean((fmt >>> i) & 1));
  for (let i = 0; i < 7; i += 1) setFunc(size - 1 - i, 8, Boolean((fmt >>> (14 - i)) & 1));

  return { size, modules };
}

function generateQrSvgDataUrl(text) {
  const { size, modules } = encodeQrMatrix(text);
  const quiet = 2;
  const full = size + quiet * 2;
  let pathD = '';
  for (let r = 0; r < size; r += 1) {
    for (let c = 0; c < size; c += 1) {
      if (modules[r][c] === 1) {
        pathD += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${full} ${full}" shape-rendering="crispEdges"><rect width="${full}" height="${full}" fill="#ffffff"/><path d="${pathD}" fill="#000000"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, 'utf8').toString('base64')}`;
}

function buildDocumentSignatureBundle(params = {}) {
  const meta = normalizeDocMeta(params);
  const securityCode = generateDocumentSecurityCode(params);
  const qrPayload = [
    SIGNER_IDENTITY_HEADER,
    '---',
    `Doc: ${meta.typeLabel}`,
    `No: ${meta.docNo}`,
    `Policy: ${meta.policyNo}`,
    `Party: ${meta.partyName}`,
    `Amount: ${meta.currency} ${meta.amountStr}`,
    `Sec. Code: ${securityCode}`,
  ].join('\n');

  const qrDataUrl = generateQrSvgDataUrl(qrPayload);
  return {
    doc_type: meta.typeCode,
    security_code: securityCode,
    qr_payload: qrPayload,
    qr_data_url: qrDataUrl,
  };
}

module.exports = {
  SIGNER_IDENTITY_HEADER,
  generateDocumentSecurityCode,
  verifyDocumentSignature,
  encodeQrMatrix,
  generateQrSvgDataUrl,
  buildDocumentSignatureBundle,
};
