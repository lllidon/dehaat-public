import { startCoreMemberLogin } from './sso';
const API_BASE = (import.meta.env.VITE_SERVICE_API_URL || 'http://localhost:5030/api').replace(/\/+$/, '');
export async function api(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(API_BASE + path, {
    method,
    headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}), cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401 && token) { await startCoreMemberLogin(); throw new Error('در حال تمدید نشست مرکزی...'); }
  if (!response.ok) { const message = payload?.message ?? 'ارتباط با سامانه خدمات ناموفق بود.'; throw new Error(Array.isArray(message) ? message.join('، ') : String(message)); }
  return payload;
}

const CORE_API_BASE = (import.meta.env.VITE_CORE_API_URL || 'http://localhost:6030/api').replace(/\/+$/, '');
export async function coreApi(path, token) {
  const response = await fetch(CORE_API_BASE + path, { headers: { Accept: 'application/json', Authorization: 'Bearer ' + token }, cache: 'no-store' });
  const payload = await response.json().catch(() => ({}));
  if (response.status === 401) { await startCoreMemberLogin(); throw new Error('در حال تمدید نشست مرکزی...'); }
  if (!response.ok) { const message = payload?.message ?? 'دریافت اطلاعات عضویت ناموفق بود.'; throw new Error(Array.isArray(message) ? message.join('، ') : String(message)); }
  return payload;
}
