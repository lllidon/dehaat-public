const API_BASE = (import.meta.env.VITE_SERVICE_API_URL || 'http://localhost:3103/api').replace(/\/+$/, '');
export async function api(path, { token, method = 'GET', body } = {}) {
  const response = await fetch(API_BASE + path, {
    method,
    headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}), ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}), cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) { const message = payload?.message ?? 'ارتباط با سامانه خدمات ناموفق بود.'; throw new Error(Array.isArray(message) ? message.join('، ') : String(message)); }
  return payload;
}
