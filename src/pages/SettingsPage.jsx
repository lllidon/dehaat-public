import { useEffect, useState } from 'react';
import { Building2, Save, KeyRound, Moon, Sun } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import PageHeader from '../components/PageHeader';
import FormField from '../components/FormField';
import { ErrorBanner, SuccessBanner } from '../components/Feedback';

export default function SettingsPage() {
  const navigate = useNavigate();
  const { logout, can } = useAuth();
  const { theme, setTheme } = useTheme();
  const yearCode = new Intl.DateTimeFormat('en-US-u-ca-persian-nu-latn', { year:'2-digit', timeZone:'Asia/Tehran' }).formatToParts(new Date()).find(part=>part.type==='year')?.value || 'YY';
  const [businessName,setBusinessName] = useState('');
  const [storeCode,setStoreCode] = useState('');
  const [loading,setLoading] = useState(true);
  const [saving,setSaving] = useState(false);
  const [passwordForm,setPasswordForm] = useState({currentPassword:'',newPassword:'',confirmPassword:''});
  const [passwordSaving,setPasswordSaving] = useState(false);
  const [error,setError] = useState('');
  const [success,setSuccess] = useState('');

  useEffect(() => {
    let active = true;
    if (!can('users.manage')) { setLoading(false); return () => { active = false; }; }
    api.get('/business-profile')
      .then(profile => {
        if (!active) return;
        setBusinessName(profile.businessName || '');
        setStoreCode(profile.storeCode || '');
      })
      .catch(err => { if (active) setError(err.message); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [can]);

  async function saveProfile(event) {
    event.preventDefault();
    setSaving(true);setError('');setSuccess('');
    try {
      const result = await api.patch('/business-profile',{storeCode:storeCode.trim().toUpperCase()});
      setStoreCode(result.storeCode || '');
      setBusinessName(result.businessName || businessName);
      setSuccess('کد اختصاری فروشگاه ذخیره شد و برای شماره فاکتورهای جدید استفاده می‌شود.');
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function changePassword(event) {
    event.preventDefault();
    setError('');setSuccess('');
    if (passwordForm.newPassword.length < 12) {
      setError('رمز عبور جدید باید حداقل ۱۲ کاراکتر باشد.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      setError('تکرار رمز عبور با رمز جدید مطابقت ندارد.');
      return;
    }
    setPasswordSaving(true);
    try {
      await api.post('/auth/change-password',{
        currentPassword:passwordForm.currentPassword,
        newPassword:passwordForm.newPassword,
      });
      setSuccess('رمز عبور تغییر کرد. برای ورود مجدد به صفحه ورود منتقل می‌شوید.');
      await logout();
      navigate('/login',{replace:true});
    } catch (err) {
      setError(err.message || 'تغییر رمز عبور ناموفق بود.');
    } finally {
      setPasswordSaving(false);
    }
  }

  return <>
    <PageHeader eyebrow="مدیریت کسب‌وکار" title="تنظیمات کسب‌وکار" description="مشخصات پایه، امنیت حساب و ترجیحات نمایش پنل را مدیریت کنید."/>
    <SuccessBanner>{success}</SuccessBanner><ErrorBanner>{error}</ErrorBanner>
    <div className="settings-grid">
      {can('users.manage')&&<section className="settings-panel">
        <div className="settings-panel-heading">
          <span className="settings-panel-icon"><Building2 size={20}/></span>
          <div><strong>شناسه و شماره‌گذاری فروشگاه</strong><small>{businessName || 'کسب‌وکار'}</small></div>
        </div>
        {loading ? <div className="table-message">در حال دریافت تنظیمات...</div> : <form className="settings-form" onSubmit={saveProfile}>
          <FormField label="کد اختصاری فروشگاه" name="storeCode" value={storeCode} onChange={setStoreCode} placeholder="مثلاً DEK" required hint="۲ تا ۶ حرف یا رقم لاتین؛ فقط برای شماره فاکتورهای جدید استفاده می‌شود."/>
          <div className="settings-number-preview">
            <span>نمونه ساختار شماره فاکتور</span>
            <strong dir="ltr">{(storeCode.trim().toUpperCase() || 'DEK')}{yearCode}000001</strong>
            <small>کد فروشگاه + سال شمسی دو رقمی + شمارنده شش‌رقمی</small>
          </div>
          <div className="settings-form-actions"><button className="button button-primary" disabled={saving || !storeCode.trim()}><Save size={16}/>{saving?'در حال ذخیره...':'ذخیره تنظیمات'}</button></div>
        </form>}
      </section>}
      <section className="settings-panel">
        <div className="settings-panel-heading"><span className="settings-panel-icon"><KeyRound size={20}/></span><div><strong>امنیت حساب</strong><small>تغییر رمز عبور کاربر جاری</small></div></div>
        <form className="settings-form" onSubmit={changePassword}>
          <FormField label="رمز عبور فعلی" name="currentPassword" type="password" value={passwordForm.currentPassword} onChange={v=>setPasswordForm(f=>({...f,currentPassword:v}))} required/>
          <FormField label="رمز عبور جدید" name="newPassword" type="password" value={passwordForm.newPassword} onChange={v=>setPasswordForm(f=>({...f,newPassword:v}))} hint="حداقل ۱۲ کاراکتر" required/>
          <FormField label="تکرار رمز جدید" name="confirmPassword" type="password" value={passwordForm.confirmPassword} onChange={v=>setPasswordForm(f=>({...f,confirmPassword:v}))} required/>
          <div className="settings-form-actions"><button className="button button-primary" disabled={passwordSaving}>{passwordSaving?'در حال تغییر...':'تغییر رمز عبور'}</button></div>
        </form>
      </section>
      <section className="settings-panel appearance-panel">
        <div className="settings-panel-heading"><span className="settings-panel-icon">{theme==='dark'?<Moon size={20}/>:<Sun size={20}/>}</span><div><strong>ظاهر پنل</strong><small>ترجیح نمایش روی همین مرورگر ذخیره می‌شود.</small></div></div>
        <div className="appearance-options">
          <button type="button" className={theme==='light'?'appearance-option selected':'appearance-option'} onClick={()=>setTheme('light')}><Sun size={18}/><span>تم روشن</span></button>
          <button type="button" className={theme==='dark'?'appearance-option selected':'appearance-option'} onClick={()=>setTheme('dark')}><Moon size={18}/><span>تم تیره</span></button>
        </div>
      </section>
    </div>
  </>;
}
