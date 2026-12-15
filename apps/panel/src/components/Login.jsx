import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Leaf, ShieldCheck } from 'lucide-react';
import { startCoreMemberLogin } from '../lib/sso';

export default function Login({ onLogin, autoStart = true }) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const autoStarted = useRef(false);

  useEffect(() => {
    if (!autoStart || autoStarted.current) return undefined;
    autoStarted.current = true;
    let active = true;
    startCoreMemberLogin().catch(reason => {
      if (active) setError(reason.message || 'شروع ورود مرکزی ناموفق بود.');
    });
    return () => { active = false; };
  }, [autoStart]);

  async function submit() {
    setBusy(true);setError('');
    try { await startCoreMemberLogin(); }
    catch(reason) { setError(reason.message || 'شروع ورود مرکزی ناموفق بود.'); setBusy(false); }
  }

  return <main className="login-page"><section className="login-card">
    <div className="brand"><span className="brand-icon"><Leaf size={22}/></span><div><strong>دهات</strong><small>فضای کاری ارائه‌دهندگان خدمات</small></div></div>
    <span className="eyebrow">SERVICE WORKSPACE</span><h1>ورود به سامانه خدمات</h1>
    <p className="muted">با همان حساب مرکزی دهات وارد شوید. اگر در Business یا سامانه دیگری وارد شده باشید، بدون ورود مجدد ادامه می‌دهید.</p>
    <div className="login-hint"><ShieldCheck size={18}/><span>احراز هویت در صفحه مرکزی انجام می‌شود و این سامانه فقط توکن اختصاصی خودش را دریافت می‌کند.</span></div>
    {error&&<div className="alert">{error}</div>}
    <button className="primary full" disabled={busy} onClick={submit}>{busy?'در حال انتقال به احراز هویت مرکزی...':'ورود امن با حساب دهات'} <ArrowLeft size={17}/></button>
    <div className="login-foot">یک حساب مرکزی برای Business و Service؛ مجوزها در هر سامانه جداگانه بررسی می‌شوند.</div>
  </section></main>;
}
