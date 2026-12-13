import { useState } from 'react';
import { ArrowLeft, Leaf, LockKeyhole, UserRound } from 'lucide-react';
import { authenticateMember } from '../lib/sso';
export default function Login({ onLogin }) {
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError('');
    try { await onLogin(await authenticateMember(identifier.trim(), password)); }
    catch (reason) { setError(reason.message || 'ورود انجام نشد.'); }
    finally { setBusy(false); }
  }
  return <main className="login-page"><section className="login-card">
    <div className="brand"><span className="brand-icon"><Leaf size={22}/></span><div><strong>دهات</strong><small>فضای کاری ارائه‌دهندگان خدمات</small></div></div>
    <span className="eyebrow">SERVICE WORKSPACE</span><h1>ورود به سامانه خدمات</h1>
    <p className="muted">با همان حساب مرکزی دهات وارد شوید. حساب جداگانه‌ای برای سرویس لازم نیست.</p>
    <form onSubmit={submit}>
      <label>ایمیل، شماره همراه یا نام کاربری<span className="input-wrap"><UserRound size={17}/><input value={identifier} onChange={event => setIdentifier(event.target.value)} autoComplete="username" required minLength={3}/></span></label>
      <label>رمز عبور<span className="input-wrap"><LockKeyhole size={17}/><input type="password" value={password} onChange={event => setPassword(event.target.value)} autoComplete="current-password" required/></span></label>
      {error && <div className="alert">{error}</div>}
      <button className="primary full" disabled={busy}>{busy ? 'در حال ورود...' : 'ورود امن'} <ArrowLeft size={17}/></button>
    </form>
    <div className="login-foot">احراز هویت و مجوزها توسط هسته مرکزی دهات بررسی می‌شود.</div>
  </section></main>;
}
