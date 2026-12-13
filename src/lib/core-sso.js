const CORE_API = (import.meta.env.VITE_CORE_API_URL || 'http://localhost:3124/api').replace(/\\/$/, '');
const CLIENT_ID = import.meta.env.VITE_CORE_OIDC_CLIENT_ID || 'business-panel';
const REDIRECT_URI = import.meta.env.VITE_CORE_OIDC_REDIRECT_URI || 'http://localhost:5173/sso/callback';

function base64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\\+/g, '-').replace(/\\//g, '_').replace(/=+$/g, '');
}

function randomValue(size = 48) {
  const bytes = new Uint8Array(size);
  crypto.getRandomValues(bytes);
  return base64Url(bytes);
}

async function postJson(path, body) {
  const response = await fetch(CORE_API + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.message ?? 'ورود یکپارچه به هسته دهات ناموفق بود.';
    throw new Error(Array.isArray(message) ? message.join('، ') : String(message));
  }
  return payload;
}

export async function authenticateCoreMember({ identifier, password }) {
  if (!globalThis.crypto?.subtle) throw new Error('مرورگر از Web Crypto پشتیبانی نمی‌کند؛ اتصال امن HTTPS لازم است.');
  const verifier = randomValue(64);
  const challengeBytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64Url(new Uint8Array(challengeBytes));
  const state = randomValue(24);
  const redirectUri = REDIRECT_URI;

  const authorization = await postJson('/identity/member/login', {
    identifier, password, clientId: CLIENT_ID, redirectUri, codeChallenge: challenge, state,
    scope: 'openid profile organizations capabilities',
  });
  if (!authorization.code || authorization.state !== state) throw new Error('پاسخ احراز هویت مرکزی معتبر نیست.');

  const token = await postJson('/identity/token', {
    code: authorization.code, clientId: CLIENT_ID, redirectUri, codeVerifier: verifier,
  });
  if (!token.accessToken) throw new Error('توکن دسترسی از هسته دهات دریافت نشد.');
  return token.accessToken;
}
