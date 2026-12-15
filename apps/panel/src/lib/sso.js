const CORE_API = (import.meta.env.VITE_CORE_API_URL || 'http://localhost:6030/api').replace(/\/+$/, '');
const CLIENT_ID = import.meta.env.VITE_CORE_OIDC_CLIENT_ID || 'service-panel';
const REDIRECT_URI = import.meta.env.VITE_CORE_OIDC_REDIRECT_URI || 'http://localhost:3000/workspace/services/sso/callback';
const MEMBER_LOGIN_URL = import.meta.env.VITE_CORE_MEMBER_LOGIN_URL || 'http://localhost:3000/member-login';
const STORAGE = { verifier:'dehaat.service.sso.verifier', state:'dehaat.service.sso.state' };
function base64Url(bytes) { let binary=''; for(const byte of bytes) binary+=String.fromCharCode(byte); return btoa(binary).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/g,''); }
function randomValue(size=48) { const bytes=new Uint8Array(size); crypto.getRandomValues(bytes); return base64Url(bytes); }
async function postJson(path,body) {
  const response=await fetch(CORE_API+path,{method:'POST',headers:{'Content-Type':'application/json',Accept:'application/json'},body:JSON.stringify(body),cache:'no-store'});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok){const message=payload?.message??'ورود یکپارچه ناموفق بود.';throw new Error(Array.isArray(message)?message.join('، '):String(message));}
  return payload;
}
export async function startCoreMemberLogin() {
  if(!globalThis.crypto?.subtle) throw new Error('مرورگر از Web Crypto پشتیبانی نمی‌کند؛ اتصال امن HTTPS لازم است.');
  const verifier=randomValue(64);
  const challenge=base64Url(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(verifier))));
  const state=randomValue(24);
  sessionStorage.setItem(STORAGE.verifier,verifier);sessionStorage.setItem(STORAGE.state,state);
  const url=new URL(MEMBER_LOGIN_URL);
  url.searchParams.set('clientId',CLIENT_ID);url.searchParams.set('redirectUri',REDIRECT_URI);
  url.searchParams.set('codeChallenge',challenge);url.searchParams.set('state',state);
  url.searchParams.set('scope','openid profile organizations capabilities');
  window.location.assign(url.toString());
}
// React StrictMode intentionally replays effects in development. Keep one in-flight
// token exchange per authorization code so the one-time code is never redeemed twice.
const completionByCode = new Map();

export function completeCoreMemberLogin() {
  const query=new URLSearchParams(window.location.search);
  const code=query.get('code'),state=query.get('state');
  const verifier=sessionStorage.getItem(STORAGE.verifier),expected=sessionStorage.getItem(STORAGE.state);
  if(!code||!state||!verifier||!expected||state!==expected) {
    return Promise.reject(new Error('پاسخ ورود مرکزی معتبر نیست یا نشست مرورگر تغییر کرده است.'));
  }

  const existing=completionByCode.get(code);
  if(existing) return existing;

  const completion=(async()=>{
    const token=await postJson('/identity/token',{code,clientId:CLIENT_ID,redirectUri:REDIRECT_URI,codeVerifier:verifier});
    if(!token.accessToken) throw new Error('توکن دسترسی از هسته دهات دریافت نشد.');
    sessionStorage.removeItem(STORAGE.verifier);
    sessionStorage.removeItem(STORAGE.state);
    return token.accessToken;
  })();

  completionByCode.set(code,completion);
  return completion;
}
