import { useEffect, useState, type ChangeEvent } from 'react';
import { AlertCircle, Check, Eye, ImagePlus, LoaderCircle, RefreshCw, Save, ShieldCheck, Trash2, UploadCloud } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

type SlideKey = 'products' | 'weekly-basket' | 'partnership';
type HomepageSlide = {
  key: SlideKey;
  title: string;
  highlight: string;
  description: string;
  imageUrl: string;
  primaryButtonText: string;
  primaryButtonUrl: string;
  secondaryButtonText: string;
  secondaryButtonUrl: string;
  enabled: boolean;
  sortOrder: number;
};
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const CORE_MEDIA_BASE = (import.meta.env.VITE_CORE_MEDIA_BASE_URL || '').replace(/\/+$/, '');
const DEFAULT_SLIDES: HomepageSlide[] = [
  { key: 'products', title: 'دهات، بازار آنلاین', highlight: 'محصولات کشاورزی و سوپرمارکتی', description: 'خرید آسان و سریع محصولات تازه، مواد غذایی و کالاهای موردنیاز خانه؛ با دسترسی به تولیدکنندگان و کسب‌وکارهای معتبر در یک مسیر یکپارچه.', imageUrl: '', primaryButtonText: 'خرید و مشاهده محصولات', primaryButtonUrl: '/products', secondaryButtonText: 'مشاهده دسته‌بندی‌ها', secondaryButtonUrl: '/products', enabled: true, sortOrder: 1 },
  { key: 'weekly-basket', title: 'خرید هوشمند و منظم', highlight: 'سبد خرید هفتگی دهات', description: 'مایحتاج تازه و روزمره خانه را برنامه‌ریزی کنید و خریدهای هفتگی خود را ساده‌تر، منظم‌تر و یکپارچه‌تر انجام دهید.', imageUrl: '', primaryButtonText: 'ساخت سبد هفتگی', primaryButtonUrl: '/weekly-basket', secondaryButtonText: 'مشاهده محصولات', secondaryButtonUrl: '/products', enabled: true, sortOrder: 2 },
  { key: 'partnership', title: 'همراه ما در مسیر رشد', highlight: 'به خانواده دهات بپیوندید', description: 'تولیدکنندگان، کسب‌وکارها و سرویس‌دهندگان می‌توانند با حضور در اکوسیستم دهات، فعالیت خود را توسعه دهند و به بازار گسترده‌تری متصل شوند.', imageUrl: '', primaryButtonText: 'شروع همکاری', primaryButtonUrl: '/account', secondaryButtonText: 'آشنایی با خدمات', secondaryButtonUrl: '/services', enabled: true, sortOrder: 3 },
];
const SLIDE_LABELS: Record<SlideKey, { title: string; subtitle: string }> = {
  products: { title: 'بازار محصولات', subtitle: 'اسلاید اول · خرید و مشاهده محصولات' },
  'weekly-basket': { title: 'سبد خرید هفتگی', subtitle: 'اسلاید دوم · خرید برنامه‌ریزی‌شده' },
  partnership: { title: 'همکاری با دهات', subtitle: 'اسلاید سوم · جذب همکاران' },
};
async function readJson(response: Response) {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join('، ') : payload?.message || payload?.error || 'ارتباط با هسته مرکزی ناموفق بود.';
    throw new Error(String(message));
  }
  return payload;
}
function imagePreviewUrl(value: string) {
  if (!value) return '';
  if (/^https?:\/\//i.test(value)) return value;
  if (value.startsWith('/upload/')) {
    const base = CORE_MEDIA_BASE || (/^https?:\/\//i.test(API_BASE) ? API_BASE.replace(/\/api$/i, '') : '');
    return base + value;
  }
  return value;
}
export default function HomepageSliderManagement({ session, language }: { session: AuthSession; language: Language }) {
  const fa = language === 'fa';
  const t = (f: string, e: string) => fa ? f : e;
  const [slides, setSlides] = useState<HomepageSlide[]>(DEFAULT_SLIDES);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = async () => {
    setLoading(true); setError(''); setNotice('');
    try {
      const response = await fetch(API_BASE + '/panel/site-content/homepage', {
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + session.accessToken },
        cache: 'no-store',
      });
      const payload = await readJson(response);
      const values = Array.isArray(payload.slides) ? payload.slides : [];
      setSlides(DEFAULT_SLIDES.map(defaultSlide => ({ ...defaultSlide, ...(values.find((item: HomepageSlide) => item.key === defaultSlide.key) || {}) })));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('دریافت تنظیمات اسلایدر انجام نشد.','Could not load slider settings.'));
    } finally { setLoading(false); }
  };
  useEffect(() => { void load(); }, [session.accessToken]);

  const update = (index: number, patch: Partial<HomepageSlide>) => {
    setSlides(current => current.map((slide, i) => i === index ? { ...slide, ...patch } : slide));
  };
  const upload = async (index: number, event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError(t('فقط PNG، JPG و WEBP قابل بارگذاری هستند.','Only PNG, JPG and WEBP images are supported.'));
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setError(t('حجم تصویر حداکثر ۵ مگابایت است.','Maximum image size is 5 MB.'));
      return;
    }
    setUploading(index); setError(''); setNotice('');
    try {
      const form = new FormData();
      form.append('file', file);
      const response = await fetch(API_BASE + '/panel/media/homepage', {
        method: 'POST',
        headers: { Accept: 'application/json', Authorization: 'Bearer ' + session.accessToken },
        body: form,
      });
      const payload = await readJson(response);
      if (!payload.publicUrl) throw new Error(t('نشانی عمومی تصویر از هسته دریافت نشد.','The core did not return a public image URL.'));
      update(index, { imageUrl: payload.publicUrl });
      setNotice(t('تصویر با موفقیت بارگذاری شد؛ برای انتشار تغییرات، ذخیره اسلایدر را بزنید.','Image uploaded. Save the slider to publish your changes.'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('بارگذاری تصویر ناموفق بود.','Image upload failed.'));
    } finally { setUploading(null); }
  };
  const save = async () => {
    setSaving(true); setError(''); setNotice('');
    try {
      const response = await fetch(API_BASE + '/panel/site-content/homepage', {
        method: 'PUT',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + session.accessToken },
        body: JSON.stringify({ slides }),
      });
      const payload = await readJson(response);
      const values = Array.isArray(payload.slides) ? payload.slides : slides;
      setSlides(DEFAULT_SLIDES.map(defaultSlide => ({ ...defaultSlide, ...(values.find((item: HomepageSlide) => item.key === defaultSlide.key) || {}) })));
      setNotice(t('تنظیمات سه اسلاید با موفقیت ذخیره شد.','All three slides were saved successfully.'));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : t('ذخیره تنظیمات انجام نشد.','Could not save slider settings.'));
    } finally { setSaving(false); }
  };

  if (!session.user.roles?.includes('platform_admin')) {
    return <div className="content"><section className="card iam-denied"><ShieldCheck size={32}/><h2>{t('دسترسی غیرمجاز','Access denied')}</h2><p>{t('مدیریت محتوای صفحه اصلی فقط برای مدیریت کل فعال است.','Homepage content is restricted to platform administrators.')}</p></section></div>;
  }

  return <div className="content homepage-editor" dir={fa ? 'rtl' : 'ltr'}>
    <div className="crumb">{t('خانه ‹ تنظیمات مدیریت کل ‹','Home ‹ Platform settings ‹')} <b>{t('محتوای صفحه اصلی','Homepage content')}</b></div>
    <div className="page-title">
      <div><small>{t('مدیریت محتوای وب‌سایت','Website content management')}</small><h1>{t('اسلایدر صفحه اصلی','Homepage slider')}</h1><p>{t('متن‌ها، تصاویر شفاف و لینک دکمه‌های سه اسلاید اصلی وب‌سایت را مدیریت کنید.','Manage the text, transparent images and button links for the three homepage slides.')}</p></div>
      <span className="homepage-admin-status"><ShieldCheck size={15}/>{t('دسترسی مدیریت کل','Platform admin')}</span>
    </div>
    <div className="homepage-editor-toolbar">
      <div><b>{t('سه اسلاید قابل تنظیم','Three configurable slides')}</b><small>{t('تصویر PNG شفاف پیشنهاد می‌شود؛ حداکثر حجم ۵ مگابایت.','Transparent PNG recommended; maximum 5 MB.')}</small></div>
      <div className="homepage-editor-actions">
        <button className="outline" type="button" onClick={()=>void load()} disabled={loading||saving}><RefreshCw size={15}/>{t('بارگذاری مجدد','Reload')}</button>
        <button className="primary" type="button" onClick={()=>void save()} disabled={saving||loading||uploading!==null}><Save size={15}/>{saving?t('در حال ذخیره...','Saving...'):t('ذخیره و انتشار','Save and publish')}</button>
      </div>
    </div>
    {error&&<div className="homepage-editor-alert error"><AlertCircle size={16}/>{error}</div>}
    {notice&&<div className="homepage-editor-alert success"><Check size={16}/>{notice}</div>}
    {loading?<div className="homepage-editor-loading"><LoaderCircle className="spin" size={24}/>{t('در حال دریافت تنظیمات اسلایدر...','Loading slider settings...')}</div>:<div className="homepage-slide-editor-list">
      {slides.map((slide,index)=>{
        const preview=imagePreviewUrl(slide.imageUrl);
        const label=SLIDE_LABELS[slide.key];
        return <section className="homepage-slide-editor card" key={slide.key}>
          <header className="homepage-slide-editor-head">
            <div className="homepage-slide-number">{String(index+1).padStart(2,'0')}</div>
            <div><small>{label.subtitle}</small><h2>{label.title}</h2></div>
            <label className="homepage-enabled"><input type="checkbox" checked={slide.enabled} onChange={e=>update(index,{enabled:e.target.checked})}/><span>{slide.enabled?t('فعال','Enabled'):t('غیرفعال','Disabled')}</span></label>
          </header>
          <div className="homepage-slide-editor-grid">
            <div className="homepage-slide-fields">
              <label>{t('متن اصلی','Main text')}<input maxLength={140} value={slide.title} onChange={e=>update(index,{title:e.target.value})}/></label>
              <label>{t('متن دوم / عنوان برجسته','Secondary text / Highlight')}<input maxLength={180} value={slide.highlight} onChange={e=>update(index,{highlight:e.target.value})}/></label>
              <label className="homepage-description-field">{t('زیرمتن','Subtitle')}<textarea rows={3} maxLength={1200} value={slide.description} onChange={e=>update(index,{description:e.target.value})}/></label>
              <div className="homepage-button-fields">
                <div className="homepage-button-field"><b>{t('دکمه اول','First button')}</b><label>{t('عنوان دکمه','Button label')}<input maxLength={70} value={slide.primaryButtonText} onChange={e=>update(index,{primaryButtonText:e.target.value})}/></label><label>{t('لینک دکمه','Button URL')}<input dir="ltr" value={slide.primaryButtonUrl} onChange={e=>update(index,{primaryButtonUrl:e.target.value})} placeholder="/products"/></label></div>
                <div className="homepage-button-field"><b>{t('دکمه دوم','Second button')}</b><label>{t('عنوان دکمه','Button label')}<input maxLength={70} value={slide.secondaryButtonText} onChange={e=>update(index,{secondaryButtonText:e.target.value})}/></label><label>{t('لینک دکمه','Button URL')}<input dir="ltr" value={slide.secondaryButtonUrl} onChange={e=>update(index,{secondaryButtonUrl:e.target.value})} placeholder="/services"/></label></div>
              </div>
            </div>
            <aside className="homepage-image-editor">
              <div className="homepage-image-preview">
                {preview?<img src={preview} alt={t('پیش‌نمایش تصویر اسلاید','Slide image preview')}/>:<div><ImagePlus size={32}/><b>{t('تصویر اسلاید','Slide image')}</b><small>{t('تصویر شفاف خود را بارگذاری کنید.','Upload your transparent image.')}</small></div>}
              </div>
              <label className="homepage-upload-button">
                {uploading===index?<LoaderCircle className="spin" size={16}/>:<UploadCloud size={16}/>}
                {uploading===index?t('در حال بارگذاری...','Uploading...'):t('بارگذاری تصویر PNG / JPG / WEBP','Upload PNG / JPG / WEBP')}
                <input type="file" accept="image/png,image/jpeg,image/webp" disabled={uploading!==null} onChange={e=>void upload(index,e)}/>
              </label>
              <label className="homepage-image-url">{t('یا نشانی تصویر','Or image URL')}<input dir="ltr" value={slide.imageUrl} onChange={e=>update(index,{imageUrl:e.target.value})} placeholder="/upload/homepage/..."/></label>
              {slide.imageUrl&&<button type="button" className="homepage-remove-image" onClick={()=>update(index,{imageUrl:''})}><Trash2 size={13}/>{t('حذف تصویر از اسلاید','Remove image from slide')}</button>}
              <small className="homepage-transparency-note"><Eye size={13}/>{t('پس‌زمینه تصویر شفاف حفظ می‌شود.','Image transparency is preserved.')}</small>
            </aside>
          </div>
        </section>;
      })}
    </div>}
    <div className="homepage-editor-bottom"><ShieldCheck size={15}/>{t('تغییرات پس از ذخیره، از طریق API عمومی هسته در وب‌سایت نمایش داده می‌شوند.','Saved changes are published through the core public API.')}</div>
  </div>;
}
