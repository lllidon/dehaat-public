const API_BASE = (import.meta.env.VITE_SERVICE_API_URL || 'http://localhost:5030/api').replace(/\/+$/, '');
const CORE_API_BASE = (import.meta.env.VITE_CORE_API_URL || 'http://localhost:6030/api').replace(/\/+$/, '');

export class ApiError extends Error {
  constructor(message, status, payload = null, path = '') {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
    this.path = path;
  }
}

async function requestJson(url, path, init, fallback) {
  const response = await fetch(url, { ...init, cache: 'no-store' });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.message ?? fallback;
    throw new ApiError(Array.isArray(message) ? message.join('، ') : String(message), response.status, payload, path);
  }
  return payload;
}

export async function api(path, { token, method = 'GET', body } = {}) {
  return requestJson(API_BASE + path, path, {
    method,
    headers: {
      Accept: 'application/json',
      ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: 'Bearer ' + token } : {}),
    },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  }, 'ارتباط با سامانه خدمات ناموفق بود.');
}

export async function coreApi(path, token, { method = 'GET', body, file } = {}) {
  return requestJson(CORE_API_BASE + path, path, {
    method,
    headers: { Accept: 'application/json', Authorization: 'Bearer ' + token, ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(file ? { body: file } : body !== undefined ? { body: JSON.stringify(body) } : {}),
  }, 'دریافت اطلاعات عضویت ناموفق بود.');
}
