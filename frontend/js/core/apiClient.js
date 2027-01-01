const API_BASE = (
  window.location.hostname === 'localhost' ||
  window.location.hostname === '127.0.0.1' ||
  window.location.hostname === 'iibms.onrender.com'
)
  ? '/api/v1'
  : 'https://iibms.onrender.com/api/v1';

export function getToken() {
  return localStorage.getItem('iibms_access_token');
}

export function getCurrentUser() {
  try {
    return JSON.parse(localStorage.getItem('iibms_user') || 'null');
  } catch {
    return null;
  }
}

export function setSession(data) {
  localStorage.setItem('iibms_access_token', data.access_token);
  localStorage.setItem('iibms_user', JSON.stringify(data.user));
}

export function clearSession() {
  localStorage.removeItem('iibms_access_token');
  localStorage.removeItem('iibms_user');
}

export async function apiRequest(endpoint, options = {}) {
  const token = getToken();
  const headers = { ...(options.headers || {}) };
  if (!(options.body instanceof FormData)) {
    headers['Content-Type'] = 'application/json';
  }
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers,
  });

  const payload = await response.json();
  if (!response.ok || !payload.success) {
    if (response.status === 401 && endpoint !== '/auth/login') {
      clearSession();
      window.location.reload();
    }
    const errMsg = payload?.error?.message || 'Terjadi kesalahan saat memproses permintaan.';
    const errCode = payload?.error?.code || 'ERR_UNKNOWN';
    const err = new Error(errMsg);
    err.code = errCode;
    throw err;
  }
  return payload;
}

export function formatCurrency(amount, currency = 'IDR') {
  const num = Number(amount || 0);
  return `${currency} ${num.toLocaleString('id-ID', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function escapeHtml(str) {
  if (str === null || str === undefined) return '';
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}