'use client';

import { useEffect, useState, type FormEvent } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useStoreCart } from '@/components/store-cart-provider';
import { useWeeklyBasket } from '@/components/weekly-basket-provider';
import {
  ArrowLeft, CheckCircle2, Eye, EyeOff, KeyRound, LoaderCircle, LockKeyhole,
  Mail, Phone, ShieldCheck, UserRound, UserRoundPlus, XCircle,
} from 'lucide-react';

const API_BASE = (process.env.NEXT_PUBLIC_CORE_API_URL || 'http://localhost:3124/api').replace(/\/+$/, '');
const REMEMBERED_PHONE_KEY = 'dehaat-customer-phone';

type Mode = 'login' | 'register';
type LoginMethod = 'password' | 'otp';

function englishDigits(value: string) {
  return value
    .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
    .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)));
}

function messageFrom(data: any, fallback: string) {
  if (Array.isArray(data?.message)) return data.message.join('، ');
  if (typeof data?.message === 'string') return data.message;
  return fallback;
}

function getSafeReturnTo() {
  try {
    const candidate = new URLSearchParams(window.location.search).get('returnTo');
    if (candidate && candidate.startsWith('/') && !candidate.startsWith('//') && !candidate.includes('\\')) {
      return candidate;
    }
  } catch {
    // Fall back to the customer account when no safe local return path exists.
  }
  return '/account';
}

export default function CustomerAuth() {
  const router = useRouter();
  const { syncWithAccount } = useStoreCart();
  const { refreshSession } = useWeeklyBasket();
  const [mode, setMode] = useState<Mode>('login');
  const [method, setMethod] = useState<LoginMethod>('password');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [phone, setPhone] = useState('');
  const [rememberPhone, setRememberPhone] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [code, setCode] = useState('');
  const [otpRequested, setOtpRequested] = useState(false);
  const [otpAutoFilled, setOtpAutoFilled] = useState(false);
  const [resendAfter, setResendAfter] = useState(0);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    try {
      const rememberedPhone = window.localStorage.getItem(REMEMBERED_PHONE_KEY);
      if (rememberedPhone) {
        setPhone(rememberedPhone);
        setRememberPhone(true);
      }
    } catch {
      // The login form remains usable when browser storage is unavailable.
    }
  }, []);

  useEffect(() => {
    let alive = true;
    fetch(API_BASE + '/customer/auth/me', { credentials: 'include', cache: 'no-store' })
      .then(response => {
        if (alive && response.ok) router.replace(getSafeReturnTo());
      })
      .catch(() => undefined)
      .finally(() => { if (alive) setCheckingSession(false); });
    return () => { alive = false; };
  }, [router]);

  useEffect(() => {
    if (resendAfter <= 0) return;
    const timer = window.setTimeout(() => setResendAfter(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [resendAfter]);

  const resetOtp = () => {
    setOtpRequested(false);
    setOtpAutoFilled(false);
    setCode('');
    setResendAfter(0);
  };

  const changeMode = (next: Mode) => {
    setMode(next);
    setMethod('password');
    setError('');
    setNotice('');
    setPassword('');
    setConfirmPassword('');
    resetOtp();
  };

  const changePhone = (value: string) => {
    setPhone(value);
    resetOtp();
    setError('');
    setNotice('');
  };

  const requestOtp = async (purpose: 'register' | 'login') => {
    const mobile = englishDigits(phone).replace(/[\s().-]/g, '');
    if (!/^09\d{9}$/.test(mobile)) {
      setError('شماره موبایل را به‌صورت ۱۱ رقمی و با ۰۹ وارد کنید.');
      return;
    }
    if (purpose === 'register') {
      if (firstName.trim().length < 2 || lastName.trim().length < 2) {
        setError('نام و نام خانوادگی را کامل وارد کنید.');
        return;
      }
      if (password.length < 12) {
        setError('رمز عبور باید حداقل ۱۲ کاراکتر باشد.');
        return;
      }
      if (password !== confirmPassword) {
        setError('رمز عبور و تکرار آن یکسان نیستند.');
        return;
      }
    }

    setLoading(true);
    setError('');
    setNotice('');
    try {
      const response = await fetch(API_BASE + '/customer/auth/otp/request', {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ phone: mobile, purpose }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(data, 'ارسال کد تأیید انجام نشد.'));
      setOtpRequested(true);
      setCode(typeof data.debugCode === 'string' ? data.debugCode : '');
      setOtpAutoFilled(typeof data.debugCode === 'string');
      setResendAfter(Number(data.resendAfter ?? 60));
      setNotice(data.debugCode
        ? 'کد آزمایشی با موفقیت ارسال و به‌صورت خودکار در فیلد تأیید وارد شد.'
        : 'کد تأیید ارسال شد. پیامک را بررسی کنید.');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ارتباط با سامانه برقرار نشد.');
    } finally {
      setLoading(false);
    }
  };

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    setNotice('');

    const mobile = englishDigits(phone).replace(/[\s().-]/g, '');
    if (!/^09\d{9}$/.test(mobile)) {
      setError('شماره موبایل معتبر نیست.');
      return;
    }

    let endpoint = '';
    let payload: Record<string, string> = { phone: mobile };
    if (mode === 'register') {
      if (!otpRequested) {
        setError('ابتدا کد تأیید شماره موبایل را دریافت کنید.');
        return;
      }
      if (firstName.trim().length < 2 || lastName.trim().length < 2) {
        setError('نام و نام خانوادگی را کامل وارد کنید.');
        return;
      }
      if (password.length < 12 || password !== confirmPassword) {
        setError('رمز عبور باید حداقل ۱۲ کاراکتر باشد و با تکرار آن مطابقت داشته باشد.');
        return;
      }
      if (!/^\d{6}$/.test(englishDigits(code))) {
        setError('کد تأیید شش‌رقمی را وارد کنید.');
        return;
      }
      endpoint = '/customer/auth/register';
      payload = {
        firstName: firstName.trim(), lastName: lastName.trim(), phone: mobile,
        email: email.trim(), password, code: englishDigits(code),
      };
      if (!payload.email) delete payload.email;
    } else if (method === 'password') {
      if (!password) {
        setError('رمز عبور را وارد کنید.');
        return;
      }
      endpoint = '/customer/auth/login/password';
      payload.password = password;
    } else {
      if (!otpRequested) {
        setError('ابتدا کد یک‌بارمصرف را دریافت کنید.');
        return;
      }
      if (!/^\d{6}$/.test(englishDigits(code))) {
        setError('کد تأیید شش‌رقمی را وارد کنید.');
        return;
      }
      endpoint = '/customer/auth/login/otp';
      payload.code = englishDigits(code);
    }

    setLoading(true);
    try {
      const response = await fetch(API_BASE + endpoint, {
        method: 'POST',
        credentials: 'include',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(messageFrom(data, 'ورود یا ثبت‌نام انجام نشد.'));
      if (mode === 'login') {
        try {
          if (rememberPhone) window.localStorage.setItem(REMEMBERED_PHONE_KEY, mobile);
          else window.localStorage.removeItem(REMEMBERED_PHONE_KEY);
        } catch {
          // Remembering the phone is optional and must not block login.
        }
      }
      // A valid authentication response establishes the customer session.
      // Cart migration and the weekly basket are secondary; neither may turn a
      // successful login into a visible authentication error.
      await Promise.allSettled([syncWithAccount(), refreshSession()]);
      router.replace(getSafeReturnTo());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ارتباط با سامانه برقرار نشد.');
    } finally {
      setLoading(false);
    }
  };

  if (checkingSession) {
    return <main className="customer-auth-page"><div className="auth-loading"><LoaderCircle className="spin" size={28}/><span>در حال بررسی نشست کاربری...</span></div></main>;
  }

  return (
    <main className="customer-auth-page">
      <div className="auth-orb auth-orb-one"/>
      <div className="auth-orb auth-orb-two"/>
      <Link href="/" className="auth-back"><ArrowLeft size={16}/> بازگشت به وب‌سایت دهات</Link>
      <section className="customer-auth-layout">
        <div className="auth-intro">
          <Link href="/" className="auth-brand">
            <Image src="/images/dehaat-logo.png" alt="دهات" width={76} height={76} priority/>
            <span><b>دهات</b><small>از مزرعه تا سفره‌ی شما</small></span>
          </Link>
          <span className="auth-eyebrow"><ShieldCheck size={15}/> حساب کاربری یکپارچه دهات</span>
          <h1>{mode === 'login' ? 'خوش آمدید' : 'به خانواده دهات بپیوندید'}</h1>
          <p>{mode === 'login'
            ? 'با شماره موبایل خود وارد شوید و به فضای اختصاصی مشتریان دسترسی پیدا کنید.'
            : 'در چند قدم کوتاه حساب مشتری خود را بسازید و از خدمات دهات استفاده کنید.'}</p>
          <div className="auth-benefits">
            <div><CheckCircle2 size={17}/><span>ثبت‌نام آزاد با شماره موبایل</span></div>
            <div><CheckCircle2 size={17}/><span>ورود امن با رمز عبور یا کد یک‌بارمصرف</span></div>
            <div><CheckCircle2 size={17}/><span>پروفایل مشتری در هویت مرکزی دهات</span></div>
          </div>
          <div className="auth-quote"><span>«</span><p>مسیر ساده‌تری برای ارتباط با تولیدکنندگان و بازار محصولات تازه.</p></div>
        </div>

        <div className="customer-auth-card">
          <div className="auth-card-top">
            <div><span className="auth-card-kicker">DEHAAT ACCOUNT</span><h2>{mode === 'login' ? 'ورود به حساب' : 'ایجاد حساب مشتری'}</h2></div>
            <span className="auth-card-icon">{mode === 'login' ? <LockKeyhole size={22}/> : <UserRoundPlus size={22}/>}</span>
          </div>

          <div className="auth-mode-tabs">
            <button type="button" className={mode === 'login' ? 'active' : ''} onClick={() => changeMode('login')}>ورود</button>
            <button type="button" className={mode === 'register' ? 'active' : ''} onClick={() => changeMode('register')}>ثبت‌نام</button>
          </div>

          {mode === 'login' && (
            <div className="auth-method-tabs">
              <button type="button" className={method === 'password' ? 'active' : ''} onClick={() => { setMethod('password'); setError(''); setNotice(''); resetOtp(); }}>
                <KeyRound size={15}/> رمز عبور
              </button>
              <button type="button" className={method === 'otp' ? 'active' : ''} onClick={() => { setMethod('otp'); setError(''); setNotice(''); resetOtp(); }}>
                <ShieldCheck size={15}/> کد یک‌بارمصرف
              </button>
            </div>
          )}

          <form className="customer-auth-form" onSubmit={submit}>
            {mode === 'register' && (
              <div className="auth-field-row">
                <label className="auth-field"><span>نام</span><div><UserRound size={16}/><input value={firstName} onChange={event => setFirstName(event.target.value)} placeholder="نام" autoComplete="given-name" required minLength={2}/></div></label>
                <label className="auth-field"><span>نام خانوادگی</span><div><UserRound size={16}/><input value={lastName} onChange={event => setLastName(event.target.value)} placeholder="نام خانوادگی" autoComplete="family-name" required minLength={2}/></div></label>
              </div>
            )}

            <label className="auth-field">
              <span>شماره موبایل</span>
              <div><Phone size={16}/><input type="tel" inputMode="numeric" dir="ltr" value={phone} onChange={event => changePhone(event.target.value)} placeholder="09123456789" autoComplete="tel" required/></div>
            </label>

            {mode === 'login' && (
              <label className="auth-remember-phone">
                <input type="checkbox" checked={rememberPhone} onChange={event => setRememberPhone(event.target.checked)} />
                <span>مرا به خاطر بسپار</span>
              </label>
            )}

            {mode === 'register' && (
              <>
                <label className="auth-field">
                  <span>ایمیل <small>(اختیاری)</small></span>
                  <div><Mail size={16}/><input type="email" dir="ltr" value={email} onChange={event => setEmail(event.target.value)} placeholder="name@example.com" autoComplete="email"/></div>
                </label>
                <label className="auth-field">
                  <span>رمز عبور <small>(حداقل ۱۲ کاراکتر)</small></span>
                  <div><LockKeyhole size={16}/><input type={showPassword ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="رمز عبور دلخواه" autoComplete="new-password" required minLength={12}/><button type="button" className="password-visibility" onClick={() => setShowPassword(value => !value)} aria-label="نمایش رمز عبور">{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div>
                </label>
                <label className="auth-field">
                  <span>تکرار رمز عبور</span>
                  <div><LockKeyhole size={16}/><input type={showPassword ? 'text' : 'password'} value={confirmPassword} onChange={event => setConfirmPassword(event.target.value)} placeholder="تکرار رمز عبور" autoComplete="new-password" required minLength={12}/></div>
                </label>
              </>
            )}

            {mode === 'login' && method === 'password' && (
              <label className="auth-field">
                <span>رمز عبور</span>
                <div><LockKeyhole size={16}/><input type={showPassword ? 'text' : 'password'} value={password} onChange={event => setPassword(event.target.value)} placeholder="رمز عبور حساب" autoComplete="current-password" required/><button type="button" className="password-visibility" onClick={() => setShowPassword(value => !value)} aria-label="نمایش رمز عبور">{showPassword ? <EyeOff size={16}/> : <Eye size={16}/>}</button></div>
              </label>
            )}

            {mode === 'register' && !otpRequested && (
              <button type="button" className="auth-send-code" onClick={() => requestOtp('register')} disabled={loading}>
                {loading ? <LoaderCircle className="spin" size={17}/> : <ShieldCheck size={17}/>} دریافت کد تأیید شماره موبایل
              </button>
            )}

            {mode === 'login' && method === 'otp' && !otpRequested && (
              <button type="button" className="auth-send-code" onClick={() => requestOtp('login')} disabled={loading}>
                {loading ? <LoaderCircle className="spin" size={17}/> : <ShieldCheck size={17}/>} دریافت کد ورود
              </button>
            )}

            {((mode === 'register' && otpRequested) || (mode === 'login' && method === 'otp' && otpRequested)) && (
              <div className="otp-field-block">
                <label className="auth-field">
                  <span>کد تأیید پیامکی</span>
                  <div><ShieldCheck size={16}/><input value={code} onChange={event => setCode(englishDigits(event.target.value).replace(/\D/g, '').slice(0, 6))} dir="ltr" inputMode="numeric" autoComplete="one-time-code" placeholder="کد شش‌رقمی" maxLength={6} required/></div>
                </label>
                {otpAutoFilled && <span className="otp-dev-note"><CheckCircle2 size={14}/> کد آزمایشی به‌صورت خودکار وارد شد.</span>}
                <button type="button" className="otp-resend" disabled={loading || resendAfter > 0} onClick={() => requestOtp(mode === 'register' ? 'register' : 'login')}>
                  {resendAfter > 0 ? 'ارسال مجدد تا ' + resendAfter + ' ثانیه دیگر' : 'ارسال مجدد کد'}
                </button>
              </div>
            )}

            {error && <div className="auth-alert auth-error"><XCircle size={16}/><span>{error}</span></div>}
            {notice && <div className="auth-alert auth-success"><CheckCircle2 size={16}/><span>{notice}</span></div>}

            <button className="auth-submit" type="submit" disabled={loading || (mode === 'login' && method === 'otp' && !otpRequested)}>
              {loading ? <><LoaderCircle className="spin" size={18}/> در حال پردازش...</> :
                mode === 'register' ? 'تأیید شماره و ساخت حساب' :
                  method === 'password' ? 'ورود به حساب مشتری' : 'تأیید کد و ورود'}
              {!loading && <ArrowLeft size={17}/>}
            </button>
          </form>

          <div className="auth-card-footer">
            {mode === 'login' ? <>حساب کاربری ندارید؟ <button type="button" onClick={() => changeMode('register')}>ایجاد حساب کاربری</button></> :
              <>قبلاً ثبت‌نام کرده‌اید؟ <button type="button" onClick={() => changeMode('login')}>وارد شوید</button></>}
          </div>
        </div>
      </section>
      <div className="auth-copyright">© دهات · بازار آنلاین محصولات کشاورزی و سوپرمارکتی</div>
    </main>
  );
}
