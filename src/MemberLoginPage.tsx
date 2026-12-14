import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Leaf, LockKeyhole, ShieldCheck, UserRound } from 'lucide-react';

const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:3124/api').replace(/\/+$/, '');
type Params = { clientId: string; redirectUri: string; codeChallenge: string; state: string; scope: string };

async function api(path: string, body?: unknown) {
  const response = await fetch(API_BASE + path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { Accept: 'application/json', ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    credentials: 'include',
    cache: 'no-store',
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.message ?? 'احراز هویت مرکزی ناموفق بود.';
    throw new Error(Array.isArray(message) ? message.join('، ') : String(message));
  }
  return payload;
}

export default function MemberLoginPage() {
  const params = useMemo<Params>(() => {
    const query = new URLSearchParams(window.location.search);
    // Accept both OIDC-standard snake_case parameters and the legacy camelCase
    // parameters emitted by existing Business/Service panel builds.
    return {
      clientId: query.get('client_id') || query.get('clientId') || '',
      redirectUri: query.get('redirect_uri') || query.get('redirectUri') || '',
      codeChallenge: query.get('code_challenge') || query.get('codeChallenge') || '',
      state: query.get('state') || '',
      scope: query.get('scope') || 'openid profile organizations capabilities',
    };
  }, []);

  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [checking, setChecking] = useState(true);
  const [member, setMember] = useState<{ name?: string } | null>(null);
  const valid = Boolean(params.clientId && params.redirectUri && params.codeChallenge && params.state);

  function continueAuthorization() {
    setError('');
    try {
      // VITE_API_BASE_URL is commonly configured as the relative path "/api".
      // URL() requires an absolute URL or an explicit base for relative paths.
      const url = new URL(API_BASE + '/identity/member/authorize', window.location.origin);
      url.searchParams.set('clientId', params.clientId);
      url.searchParams.set('redirectUri', params.redirectUri);
      url.searchParams.set('codeChallenge', params.codeChallenge);
      url.searchParams.set('state', params.state);
      url.searchParams.set('scope', params.scope);
      window.location.assign(url.toString());
    } catch (reason) {
      setChecking(false);
      setError(reason instanceof Error ? reason.message : 'ادامه ورود یکپارچه ناموفق بود.');
    }
  }

  useEffect(() => {
    let active = true;
    if (!valid) {
      setError('درخواست ورود یکپارچه ناقص است یا پارامترهای امنیتی آن معتبر نیستند.');
      setChecking(false);
      return;
    }
    api('/identity/member/session')
      .then(data => {
        if (active) {
          setMember(data);
          continueAuthorization();
        }
      })
      .catch(reason => {
        if (active) {
          setChecking(false);
          setError(reason instanceof Error ? reason.message : 'بررسی نشست مرکزی ناموفق بود.');
        }
      });
    return () => { active = false; };
  }, [valid]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      const data = await api('/identity/member/session', { identifier: identifier.trim(), password });
      setMember(data.member);
      continueAuthorization();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ورود انجام نشد.');
    } finally {
      setBusy(false);
    }
  }

  async function switchAccount() {
    try {
      await api('/identity/member/logout', {});
      setMember(null);
      setPassword('');
      setError('');
      setChecking(false);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'خروج از حساب مرکزی انجام نشد.');
    }
  }

  if (checking) return <main className="member-login-screen"><section className="member-login-card"><div className="member-login-brand"><Leaf/><b>دهات</b></div><div className="member-login-loading"><span className="member-login-spinner"/> در حال بررسی نشست مرکزی...</div></section></main>;

  return <main className="member-login-screen"><section className="member-login-card">
    <div className="member-login-brand"><span><Leaf size={22}/></span><b>دهات</b></div>
    <span className="member-login-eyebrow">CENTRAL MEMBER IDENTITY</span>
    <h1>ورود یکپارچه اعضای دهات</h1>
    <p>با یک حساب مرکزی به فضای کاری کسب‌وکار و سامانه خدمات دسترسی داشته باشید.</p>
    {!valid && <div className="member-login-error">{error}</div>}
    {member && valid ? <>
      <div className="member-login-existing"><ShieldCheck size={18}/><span>شما با حساب {member.name || 'عضو دهات'} وارد شده‌اید.</span></div>
      {error && <div className="member-login-error" role="alert">{error}</div>}
      <button type="button" className="member-login-primary" onClick={continueAuthorization}>ادامه به سامانه مقصد</button>
      <button type="button" className="member-login-link" onClick={switchAccount}>ورود با حساب دیگر</button>
    </> : <form onSubmit={submit}>
      <label>ایمیل، شماره همراه یا نام کاربری<div className="member-login-input"><UserRound size={17}/><input required minLength={3} value={identifier} onChange={e => setIdentifier(e.target.value)} autoComplete="username"/></div></label>
      <label>رمز عبور<div className="member-login-input"><LockKeyhole size={17}/><input type="password" required value={password} onChange={e => setPassword(e.target.value)} autoComplete="current-password"/></div></label>
      {error && <div className="member-login-error" role="alert">{error}</div>}
      <button className="member-login-primary" disabled={busy || !valid}>{busy ? 'در حال بررسی...' : 'ورود امن و ادامه'}</button>
    </form>}
    <small className="member-login-footer">پس از ورود، به سامانه‌ای که درخواست دسترسی داده است بازگردانده می‌شوید. رمز عبور در آن سامانه ذخیره نمی‌شود.</small>
  </section></main>;
}
