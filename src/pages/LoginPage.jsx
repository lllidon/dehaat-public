import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Leaf, LockKeyhole, Building2, ArrowLeft, ShieldCheck, CheckCircle2, Pencil, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { ErrorBanner } from '../components/Feedback';
import { startCoreMemberLogin } from '../lib/core-sso';

const BUSINESS_STORAGE_KEY = 'business.selectedBusinessIdentifier';
const BUSINESS_ORGANIZATION_CODE_KEY = 'business.selectedOrganizationCode';
const BUSINESS_NAME_STORAGE_KEY = 'business.selectedBusinessName';
const STANDALONE = import.meta.env.VITE_BUSINESS_STANDALONE === 'true';

function readSavedBusinessIdentifier() {
  try {
    return window.localStorage.getItem(BUSINESS_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function readSavedOrganizationCode() {
  try {
    const saved = window.localStorage.getItem(BUSINESS_ORGANIZATION_CODE_KEY);
    if (saved) return saved;
    const legacy = window.localStorage.getItem(BUSINESS_STORAGE_KEY) || '';
    return /^[a-z0-9]{4}$/i.test(legacy) ? legacy : '';
  } catch {
    return '';
  }
}

function readSavedBusinessName() {
  try {
    return window.localStorage.getItem(BUSINESS_NAME_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export default function LoginPage() {
  const navigate = useNavigate();
  const { login, lookupBusiness } = useAuth();
  const [initialBusinessIdentifier] = useState(readSavedBusinessIdentifier);
  const [mode, setMode] = useState(() => (!STANDALONE && readSavedOrganizationCode()) ? 'core' : 'password');
  const [businessIdentifier, setBusinessIdentifier] = useState(initialBusinessIdentifier);
  const [businessLookup, setBusinessLookup] = useState(null);
  const [businessLookupError, setBusinessLookupError] = useState('');
  const [isEditingBusiness, setIsEditingBusiness] = useState(() => !initialBusinessIdentifier);
  const [restoringBusiness, setRestoringBusiness] = useState(Boolean(initialBusinessIdentifier));
  const [lookupLoading, setLookupLoading] = useState(false);
  const [username, setUsername] = useState('');
  const [businessCode, setBusinessCode] = useState(readSavedOrganizationCode);
  const [savedOrganizationCode] = useState(readSavedOrganizationCode);
  const [savedBusinessName] = useState(readSavedBusinessName);
  const [isEditingCoreBusiness, setIsEditingCoreBusiness] = useState(() => !(readSavedOrganizationCode() && readSavedBusinessName()));
  const [password, setPassword] = useState('');
  const [error, setError] = useState(() => { try { const message = window.sessionStorage.getItem('dehaat.sso.error') || ''; window.sessionStorage.removeItem('dehaat.sso.error'); return message; } catch { return ''; } });
  const [submitting, setSubmitting] = useState(false);
  const autoSsoStarted = useRef(false);

  useEffect(() => {
    const organizationCode = new URLSearchParams(window.location.search).get('organizationCode');
    if (!organizationCode || STANDALONE || autoSsoStarted.current) return undefined;
    autoSsoStarted.current = true;
    let active = true;
    startCoreMemberLogin(organizationCode).catch(reason => {
      if (active) setError(reason instanceof Error ? reason.message : 'شروع ورود یکپارچه ناموفق بود.');
    });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (STANDALONE || !initialBusinessIdentifier) return undefined;
    let active = true;

    async function restoreSavedBusiness() {
      setLookupLoading(true);
      setBusinessLookupError('');
      try {
        const result = await lookupBusiness(initialBusinessIdentifier);
        if (!active) return;
        if (!result?.businessId) throw new Error('کسب‌وکار ذخیره‌شده قابل شناسایی نیست.');
        setBusinessLookup({
          identifier: initialBusinessIdentifier,
          businessId: result.businessId,
          name: result.business?.name || 'کسب‌وکار دهات',
        });
        setIsEditingBusiness(false);
      } catch (err) {
        if (!active) return;
        setBusinessLookup(null);
        setBusinessLookupError(err.message || 'بازیابی کسب‌وکار ذخیره‌شده انجام نشد. شناسه را بررسی کنید.');
        setIsEditingBusiness(true);
      } finally {
        if (active) {
          setLookupLoading(false);
          setRestoringBusiness(false);
        }
      }
    }

    restoreSavedBusiness();
    return () => { active = false; };
  }, [initialBusinessIdentifier, lookupBusiness]);

  async function resolveBusiness(identifier) {
    const value = identifier.trim();
    if (!value) throw new Error('شناسه یا نام کسب‌وکار را وارد کنید.');

    setLookupLoading(true);
    setBusinessLookupError('');
    try {
      const result = await lookupBusiness(value);
      if (!result?.businessId) throw new Error('کسب‌وکار قابل شناسایی نیست.');
      const resolved = {
        identifier: value,
        businessId: result.businessId,
        name: result.business?.name || 'کسب‌وکار دهات',
      };

      setBusinessLookup(resolved);
      setBusinessIdentifier(value);
      setIsEditingBusiness(false);
      try {
        window.localStorage.setItem(BUSINESS_STORAGE_KEY, value);
        window.localStorage.setItem(BUSINESS_NAME_STORAGE_KEY, resolved.name);
      } catch {
        // Login remains available when browser storage is disabled.
      }
      return resolved;
    } catch (err) {
      setBusinessLookupError(err.message || 'کسب‌وکار پیدا نشد.');
      throw err;
    } finally {
      setLookupLoading(false);
      setRestoringBusiness(false);
    }
  }

  async function handleLookupBusiness() {
    const value = businessIdentifier.trim();
    if (!value) {
      setBusinessLookupError('شناسه یا نام کسب‌وکار را وارد کنید.');
      return;
    }
    if (businessLookup?.identifier === value) {
      setIsEditingBusiness(false);
      setBusinessLookupError('');
      return;
    }
    try {
      await resolveBusiness(value);
    } catch {
      // The inline validation message is shown below the input.
    }
  }

  function cancelBusinessEdit() {
    if (businessLookup) {
      setBusinessIdentifier(businessLookup.identifier);
      setBusinessLookupError('');
      setIsEditingBusiness(false);
    } else {
      setBusinessIdentifier('');
      setBusinessLookupError('');
    }
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      let selectedBusinessId;
      if (mode === 'password' && !STANDALONE) {
        const value = businessIdentifier.trim();
        const resolved = businessLookup?.identifier === value
          ? businessLookup
          : await resolveBusiness(value);
        if (!resolved?.businessId) throw new Error('ابتدا شناسه یا نام کسب‌وکار را بررسی کنید.');
        selectedBusinessId = resolved.businessId;
        setIsEditingBusiness(false);
      }

      if (mode === 'core' && !businessCode.trim()) throw new Error('کد سازمان یا کسب‌وکار را وارد کنید.');
      await login({ mode, businessId: selectedBusinessId, businessCode, username, password });
      if (mode !== 'core') navigate('/', { replace: true });
    } catch (err) {
      setError(err.message || 'ورود انجام نشد. تنظیمات اتصال را بررسی کنید.');
    } finally {
      setSubmitting(false);
    }
  }

  function changeMode(nextMode) {
    setMode(nextMode);
    setError('');
    setBusinessLookupError('');
  }

  return (
    <div className="login-screen">
      <div className="login-decoration"><div className="decoration-orb orb-one" /><div className="decoration-orb orb-two" /><div className="decoration-grid" /></div>
      <div className="login-panel">
        <div className="login-brand"><div className="brand-mark brand-mark-large"><Leaf size={27} /></div><div><strong>دهات</strong><span>مدیریت هوشمند کسب‌وکار</span></div></div>
        <div className="login-heading"><span className="eyebrow">BUSINESS WORKSPACE</span><h1>به پنل کسب‌وکارت خوش آمدید</h1><p>برای مدیریت فروش، مشتریان و حساب‌ها وارد شوید.</p></div>
        {!STANDALONE && <div className="login-tabs">
          <button type="button" className={mode === 'password' ? 'selected' : ''} onClick={() => changeMode('password')}>حساب داخلی</button>
          <button type="button" className={mode === 'core' ? 'selected' : ''} onClick={() => changeMode('core')}>ورود یکپارچه دهات</button>
        </div>}
        <form className="login-form" onSubmit={handleSubmit}>
          {mode === 'password' && !STANDALONE && (
            <div className="form-field business-selector-field">
              <span>شناسه یا نام کسب‌وکار</span>
              {!isEditingBusiness && businessLookup ? (
                <div className="business-selected-card">
                  <div className="business-selected-icon"><Building2 size={20} /></div>
                  <div className="business-selected-content">
                    <small>کسب‌وکار پیش‌فرض شما</small>
                    <strong>{businessLookup.name}</strong>
                    <span className="business-selected-identifier">شناسه: <bdi>{businessLookup.identifier}</bdi></span>
                    <span className="business-selected-status"><CheckCircle2 size={13} /> شناسایی و ذخیره شده در این مرورگر</span>
                  </div>
                  <button
                    type="button"
                    className="business-edit-button"
                    onClick={() => {
                      setBusinessIdentifier(businessLookup.identifier);
                      setBusinessLookupError('');
                      setIsEditingBusiness(true);
                    }}
                    aria-label="ویرایش کسب‌وکار"
                    title="تغییر کسب‌وکار"
                  >
                    <Pencil size={16} />
                    <span>تغییر</span>
                  </button>
                </div>
              ) : !isEditingBusiness && (restoringBusiness || lookupLoading) ? (
                <div className="business-selected-card business-selected-loading">
                  <span className="spinner" />
                  <span>در حال بازیابی کسب‌وکار ذخیره‌شده...</span>
                </div>
              ) : (
                <>
                  <div className="input-with-icon">
                    <Building2 size={17} />
                    <input
                      value={businessIdentifier}
                      onChange={(event) => {
                        setBusinessIdentifier(event.target.value);
                        setBusinessLookupError('');
                      }}
                      placeholder="کد کسب‌وکار یا نام آن را وارد کنید"
                      autoComplete="organization"
                      required
                      minLength={2}
                      maxLength={160}
                    />
                  </div>
                  <div className="business-selector-actions">
                    <button
                      type="button"
                      className="button button-soft button-small"
                      onClick={handleLookupBusiness}
                      disabled={submitting || lookupLoading || !businessIdentifier.trim()}
                    >
                      <CheckCircle2 size={14} />
                      {lookupLoading ? 'در حال بررسی...' : 'بررسی و ذخیره کسب‌وکار'}
                    </button>
                    {businessLookup && (
                      <button type="button" className="button button-ghost button-small" onClick={cancelBusinessEdit} disabled={lookupLoading}>
                        <X size={14} /> انصراف
                      </button>
                    )}
                  </div>
                  {lookupLoading && <small className="business-lookup-pending">در حال شناسایی کسب‌وکار...</small>}
                  {businessLookupError && !lookupLoading && <small className="business-lookup-error">{businessLookupError}</small>}
                  {businessLookup && businessLookup.identifier !== businessIdentifier.trim() && (
                    <small className="business-current-selection">کسب‌وکار فعلی: {businessLookup.name} · برای جایگزینی، شناسه جدید را بررسی کنید.</small>
                  )}
                </>
              )}
            </div>
          )}
          {mode === 'core' && (
            <>
            {!isEditingCoreBusiness && savedOrganizationCode && savedBusinessName ? (
              <div className="form-field business-selector-field">
                <span>کسب‌وکار انتخاب‌شده</span>
                <div className="business-selected-card">
                  <div className="business-selected-icon"><Building2 size={20} /></div>
                  <div className="business-selected-content">
                    <small>کسب‌وکار پیش‌فرض شما</small>
                    <strong>{savedBusinessName}</strong>
                    <span className="business-selected-identifier">کد سازمان: <bdi>{savedOrganizationCode}</bdi></span>
                    <span className="business-selected-status"><CheckCircle2 size={13} /> ذخیره‌شده در این مرورگر</span>
                  </div>
                  <button type="button" className="business-edit-button" onClick={() => setIsEditingCoreBusiness(true)} aria-label="تغییر کسب‌وکار" title="تغییر کسب‌وکار">
                    <Pencil size={16} /><span>تغییر</span>
                  </button>
                </div>
              </div>
            ) : (
              <label className="form-field">
                <span>کد سازمان یا کسب‌وکار</span>
                <input type="text" value={businessCode} onChange={event => { setBusinessCode(event.target.value.toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40)); setIsEditingCoreBusiness(true); }} placeholder="مثلاً EAGL یا کد سازمان قدیمی" maxLength={40} autoComplete="organization" />
                <small>برای کسب‌وکارهای جدید، کد چهارحرفی انگلیسی وارد کنید؛ کد سازمان‌های قدیمی نیز پذیرفته می‌شود.</small>
              </label>
            )}
            <div className="login-hint"><ShieldCheck size={17} /><span>در صفحه امن هویت مرکزی دهات احراز هویت کنید. اگر قبلاً وارد شده باشید، بدون درخواست مجدد رمز عبور به این پنل بازمی‌گردید.</span></div>
            </>
          )}
          {mode !== 'core' && <label className="form-field">
            <span>نام کاربری</span>
            <input
              type="text"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder={mode === 'core' ? 'ایمیل یا شماره همراه حساب دهات' : 'نام کاربری'}
              autoComplete="username"
              inputMode={mode === 'core' ? 'text' : 'text'}
              required
            />
          </label>}
          {mode !== 'core' && <label className="form-field">
            <span>رمز عبور</span>
            <div className="input-with-icon"><LockKeyhole size={17} /><input type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="رمز عبور" autoComplete="current-password" required /></div>
          </label>}
          <ErrorBanner>{error}</ErrorBanner>
          <button className="button button-primary login-submit" type="submit" disabled={submitting || lookupLoading || (mode === 'password' && !STANDALONE && !isEditingBusiness && !businessLookup)}>
            {submitting ? 'در حال ورود...' : 'ورود به پنل'} <ArrowLeft size={17} />
          </button>
        </form>
        <div className="login-footer"><span>اتصال امن به سامانه دهات</span><span>پنل مدیریت کسب‌وکار دهات</span></div>
      </div>
    </div>
  );
}
