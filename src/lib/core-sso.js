const CORE_API = (import.meta.env.VITE_CORE_API_URL || 'http://localhost:6030/api').replace(/\/+$/, '');
const CLIENT_ID = import.meta.env.VITE_CORE_OIDC_CLIENT_ID || 'business-panel';
// An explicit redirect URI takes precedence. This is required when the panel
// is opened directly on :4035 while the central login page remains on Website :3000.
// If unset, derive the callback from the current origin (Website proxy or direct panel).
const PANEL_BASE_PATH = new URL(import.meta.env.BASE_URL, window.location.origin).pathname.replace(/\/$/, '');
const DEFAULT_REDIRECT_URI = new URL(PANEL_BASE_PATH + '/sso/callback', window.location.origin).toString();
const REDIRECT_URI = import.meta.env.VITE_CORE_OIDC_REDIRECT_URI?.trim() || DEFAULT_REDIRECT_URI;
const MEMBER_LOGIN_URL = import.meta.env.VITE_CORE_MEMBER_LOGIN_URL || 'http://localhost:3000/member-login';
const STORAGE = { verifier: 'dehaat.sso.verifier', state: 'dehaat.sso.state', organization: 'dehaat.sso.organization' };
let loginRedirectStarted = false;
if (typeof window !== 'undefined') window.addEventListener('pageshow', () => { loginRedirectStarted = false; });
function base64Url(bytes) { let binary=''; for(const byte of bytes) binary+=String.fromCharCode(byte); return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,''); }
function randomValue(size=48) { const bytes=new Uint8Array(size); crypto.getRandomValues(bytes); return base64Url(bytes); }
async function postJson(path,body) {
  const response=await fetch(CORE_API+path,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),cache:'no-store'});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok){const message=payload?.message??'ورود یکپارچه به هسته دهات ناموفق بود.';throw new Error(Array.isArray(message)?message.join('، '):String(message));}
  return payload;
}
export async function startCoreMemberLogin(organizationCode) {
  // A deep-link auto-start and a manual click can race on the same page.
  // Keep the first PKCE verifier/state pair authoritative until navigation returns.
  if (loginRedirectStarted) return;
  loginRedirectStarted = true;
  try {
    if(!globalThis.crypto?.subtle) throw new Error('مرورگر از Web Crypto پشتیبانی نمی‌کند؛ اتصال امن HTTPS لازم است.');
    const verifier=randomValue(64);
    const challenge=base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
    const state=randomValue(24);
    sessionStorage.setItem(STORAGE.verifier,verifier);
    sessionStorage.setItem(STORAGE.state,state);
    sessionStorage.setItem(STORAGE.organization,organizationCode.trim().toLowerCase());
    const url=new URL(MEMBER_LOGIN_URL);
    url.searchParams.set('clientId',CLIENT_ID);
    url.searchParams.set('redirectUri',REDIRECT_URI);
    url.searchParams.set('codeChallenge',challenge);
    url.searchParams.set('state',state);
    url.searchParams.set('scope','openid profile organizations capabilities');
    window.location.assign(url.toString());
  } catch (error) {
    loginRedirectStarted = false;
    throw error;
  }
}
export async function completeCoreMemberLogin() {
  const query=new URLSearchParams(window.location.search);
  const code=query.get('code');
  const state=query.get('state');
  const verifier=sessionStorage.getItem(STORAGE.verifier);
  const expectedState=sessionStorage.getItem(STORAGE.state);
  const organizationCode=sessionStorage.getItem(STORAGE.organization)||'';
  if(!code||!state||!verifier||!expectedState||state!==expectedState) throw new Error('پاسخ ورود مرکزی معتبر نیست یا نشست مرورگر تغییر کرده است.');
  const token=await postJson('/identity/token',{code,clientId:CLIENT_ID,redirectUri:REDIRECT_URI,codeVerifier:verifier});
  sessionStorage.removeItem(STORAGE.verifier);sessionStorage.removeItem(STORAGE.state);sessionStorage.removeItem(STORAGE.organization);
  if(!token.accessToken) throw new Error('توکن دسترسی از هسته دهات دریافت نشد.');
  return {memberAccessToken:token.accessToken,organizationCode};
}
