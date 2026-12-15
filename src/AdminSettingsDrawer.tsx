import {Building2,ImagePlus,KeyRound,LockKeyhole,Shield,ShieldCheck,Users,X,ChevronLeft,Settings2,ClipboardCheck} from 'lucide-react';
import type {Language} from './i18n';
import type {Tab} from './AdminManagement';
type AdminSettingsRoute = Tab | 'homepage';
export default function AdminSettingsDrawer({open,onClose,onNavigate,language,user}:{open:boolean;onClose:()=>void;onNavigate:(tab:AdminSettingsRoute)=>void;language:Language;user:{username?:string;email?:string;roles:string[];access:string[]}}){
 if(!open||!user.roles.includes('platform_admin'))return null;
 const fa=language==='fa';const t=(f:string,e:string)=>fa?f:e;
 const links:{tab:AdminSettingsRoute;title:string;description:string;Icon:any}[]=[
  {tab:'homepage',title:t('مدیریت اسلایدر صفحه اصلی','Homepage slider management'),description:t('تنظیم سه اسلاید، تصویر، متن و لینک دکمه‌ها','Edit three slides, images, text and button links'),Icon:ImagePlus},
  {tab:'users',title:t('کاربران پنل','Panel users'),description:t('حساب‌ها، پروفایل‌ها و وضعیت فعالیت','Accounts, profiles and account status'),Icon:Users},
  {tab:'roles',title:t('نقش‌ها و محدوده‌ها','Roles & scopes'),description:t('تعریف نقش و سیاست تأیید و محدوده','Role definitions, approval and scope policies'),Icon:Shield},
  {tab:'permissions',title:t('مجوزهای دسترسی','Permissions'),description:t('ثبت مجوزهای اتمی و اتصال به نقش‌ها','Atomic permissions and role mappings'),Icon:KeyRound},
  {tab:'assignments',title:t('تخصیص نقش مشتریان','Customer role assignments'),description:t('مدیریت نقش‌های دارای محدوده مشخص','Manage scoped customer roles'),Icon:Building2},
  {tab:'requests',title:t('درخواست‌های دسترسی','Access requests'),description:t('بررسی و تصمیم‌گیری درخواست‌های ارتقا','Review access upgrade requests'),Icon:ClipboardCheck}
 ];
 return <div className="admin-settings-back" onMouseDown={e=>{if(e.target===e.currentTarget)onClose()}}><aside className="admin-settings-drawer" dir={fa?'rtl':'ltr'}><header><div className="admin-settings-title"><span><Settings2 size={20}/></span><div><small>{t('تنظیمات سطح مدیریت کل','Platform-level administration')}</small><h2>{t('مرکز مدیریت کل','Platform control center')}</h2></div></div><button onClick={onClose} aria-label={t('بستن','Close')}><X size={19}/></button></header><div className="admin-settings-identity"><i><ShieldCheck size={20}/></i><div><b>{t('دسترسی مدیریت کل فعال است','Platform administrator access')}</b><small>{user.username||user.email||'platform_admin'}</small></div><span>{t('مجاز','Authorized')}</span></div><h3>{t('مدیریت محتوای وب‌سایت، هویت و دسترسی','Website content, identity & access')}</h3><div className="admin-settings-links">{links.map(x=><button key={x.tab} onClick={()=>{onNavigate(x.tab);onClose()}}><x.Icon size={19}/><span><b>{x.title}</b><small>{x.description}</small></span><ChevronLeft size={16}/></button>)}</div><section className="admin-settings-security"><LockKeyhole size={18}/><div><b>{t('کنترل امنیتی در هسته مرکزی','Core-enforced security')}</b><p>{t('نمایش این منو فقط با نقش platform_admin فعال است. مجوز هر عملیات نیز در سمت Core بررسی می‌شود؛ رابط کاربری به‌تنهایی مرز امنیتی محسوب نمی‌شود.','This menu is shown only to platform_admin. Core independently authorizes every operation; the UI is not a security boundary.')}</p></div></section><footer><span>{t('نقش فعال','Active role')}</span><code>platform_admin</code></footer></aside></div>;
}
