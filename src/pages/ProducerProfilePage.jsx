import { useCallback, useEffect, useState } from 'react';
import { BadgeCheck, MapPin, Plus, RefreshCw, Save, Send, Trash2 } from 'lucide-react';
import { api } from '../lib/api';
import { useAuth } from '../context/AuthContext';

const emptySite = { name: '', provinceCode: '', cityCode: '', address: '', latitude: '', longitude: '', areaHectares: '' };
const emptyCertification = { title: '', issuer: '', certificateNumber: '', expiresAt: '', storageKey: '' };
const emptyProfile = { producerKind: 'farm', productCategoryCodes: '', productionMethods: '', description: '', annualCapacity: '', capacityUnitCode: '' };
const statusLabel = { draft: 'پیش‌نویس', pending_review: 'در انتظار بررسی', approved: 'تأییدشده', rejected: 'نیازمند اصلاح', suspended: 'تعلیق‌شده' };

export default function ProducerProfilePage() {
  const { business } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(emptyProfile);
  const [sites, setSites] = useState([{ ...emptySite }]);
  const [certifications, setCertifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const result = await api.get('/producer-profile');
      setProfile(result || null);
      if (result) {
        setForm({
          producerKind: result.producerKind || 'farm',
          productCategoryCodes: (result.productCategoryCodes || []).join(', '),
          productionMethods: (result.productionMethods || []).join(', '),
          description: result.description || '',
          annualCapacity: result.annualCapacity ?? '',
          capacityUnitCode: result.capacityUnitCode || '',
        });
        setSites(result.sites?.length ? result.sites.map(site => ({
          name: site.name || '', provinceCode: site.provinceCode || '', cityCode: site.cityCode || '',
          address: site.address || '', latitude: site.latitude ?? '', longitude: site.longitude ?? '', areaHectares: site.areaHectares ?? '',
        })) : [{ ...emptySite }]);
        setCertifications((result.certifications || []).map(item => ({ ...emptyCertification, ...item, expiresAt: item.expiresAt ? String(item.expiresAt).slice(0, 10) : '' })));
      }
    } catch (reason) { setError(reason.message || 'دریافت پروفایل ناموفق بود.'); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  function updateSite(index, key, value) { setSites(rows => rows.map((row, i) => i === index ? { ...row, [key]: value } : row)); }
  function updateCertification(index, key, value) { setCertifications(rows => rows.map((row, i) => i === index ? { ...row, [key]: value } : row)); }

  async function save(event) {
    event.preventDefault(); setSaving(true); setError(''); setNotice('');
    try {
      const payload = {
        producerKind: form.producerKind,
        productCategoryCodes: form.productCategoryCodes.split(',').map(x => x.trim()).filter(Boolean),
        productionMethods: form.productionMethods.split(',').map(x => x.trim()).filter(Boolean),
        description: form.description,
        ...(form.annualCapacity !== '' ? { annualCapacity: Number(form.annualCapacity) } : {}),
        ...(form.capacityUnitCode ? { capacityUnitCode: form.capacityUnitCode } : {}),
        sites: sites.filter(site => site.name.trim()).map(site => ({
          name: site.name.trim(), ...(site.provinceCode ? { provinceCode: site.provinceCode } : {}),
          ...(site.cityCode ? { cityCode: site.cityCode } : {}), ...(site.address ? { address: site.address } : {}),
          ...(site.latitude !== '' ? { latitude: Number(site.latitude) } : {}),
          ...(site.longitude !== '' ? { longitude: Number(site.longitude) } : {}),
          ...(site.areaHectares !== '' ? { areaHectares: Number(site.areaHectares) } : {}),
        })),
        certifications: certifications.filter(item => item.title.trim()).map(item => ({
          title: item.title.trim(), ...(item.issuer ? { issuer: item.issuer } : {}),
          ...(item.certificateNumber ? { certificateNumber: item.certificateNumber } : {}),
          ...(item.expiresAt ? { expiresAt: new Date(item.expiresAt).toISOString() } : {}),
          ...(item.storageKey ? { storageKey: item.storageKey } : {}),
        })),
      };
      const result = await api.put('/producer-profile', payload);
      setProfile(result); setNotice('پروفایل تولیدکننده ذخیره شد.');
    } catch (reason) { setError(reason.message || 'ذخیره پروفایل ناموفق بود.'); }
    finally { setSaving(false); }
  }

  async function submit() {
    setSaving(true); setError(''); setNotice('');
    try { const result = await api.post('/producer-profile/submit', {}); setProfile(result); setNotice('پروفایل برای بررسی و تأیید ارسال شد.'); }
    catch (reason) { setError(reason.message || 'ارسال پروفایل ناموفق بود.'); }
    finally { setSaving(false); }
  }

  const editable = !profile || ['draft', 'rejected'].includes(profile.status);
  return <div className="page producer-profile-page">
    <div className="page-header"><div><span className="eyebrow">PRODUCER PROFILE</span><h1>پروفایل تولیدکننده</h1><p>مشخصات تولید، محصولات، ظرفیت و محل‌های فعالیت سازمان را ثبت و مدیریت کنید.</p></div><div className="header-actions"><span className={'profile-status '+(profile?.status || 'draft')}>{statusLabel[profile?.status] || 'پیش‌نویس'}</span><button className="button button-secondary" onClick={load} disabled={loading}><RefreshCw size={15}/> بروزرسانی</button></div></div>
    {error && <div className="alert alert-error">{error}</div>}{notice && <div className="alert alert-success">{notice}</div>}
    <section className="panel-card producer-intro"><div className="producer-icon"><BadgeCheck size={23}/></div><div><strong>{business?.name || 'سازمان تولیدکننده'}</strong><p>پروفایل در هسته مرکزی دهات نگهداری می‌شود. تأیید این پروفایل مستقل از حسابداری، موجودی و قیمت‌های داخلی کسب‌وکار است.</p></div></section>
    {loading ? <div className="loading-state">در حال دریافت اطلاعات...</div> : <form onSubmit={save}>
      <section className="panel-card">
        <div className="section-heading"><div><h2>اطلاعات پایه تولید</h2><p>نوع فعالیت و گروه محصولات اصلی سازمان</p></div></div>
        <div className="form-grid">
          <label>نوع تولیدکننده<select disabled={!editable} value={form.producerKind} onChange={e=>setForm({...form,producerKind:e.target.value})}><option value="farm">کشاورزی</option><option value="orchard">باغداری</option><option value="livestock">دامداری</option><option value="poultry">طیور</option><option value="aquaculture">آبزی‌پروری</option><option value="greenhouse">گلخانه</option><option value="processing">فرآوری</option><option value="cooperative">تعاونی تولید</option><option value="other">سایر</option></select></label>
          <label>ظرفیت سالانه<input disabled={!editable} type="number" min="0" value={form.annualCapacity} onChange={e=>setForm({...form,annualCapacity:e.target.value})} placeholder="مثلاً 250"/></label>
          <label>واحد ظرفیت<input disabled={!editable} value={form.capacityUnitCode} onChange={e=>setForm({...form,capacityUnitCode:e.target.value.toLowerCase()})} placeholder="ton, kg, piece"/></label>
          <label className="span-2">کد دسته‌بندی محصولات<input disabled={!editable} value={form.productCategoryCodes} onChange={e=>setForm({...form,productCategoryCodes:e.target.value})} placeholder="fruit, citrus, rice"/></label>
          <label className="span-2">روش‌های تولید<input disabled={!editable} value={form.productionMethods} onChange={e=>setForm({...form,productionMethods:e.target.value})} placeholder="ارگانیک، گلخانه‌ای، کشت قراردادی"/></label>
          <label className="span-2">معرفی و توضیحات<textarea disabled={!editable} rows="4" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
        </div>
      </section>
      <section className="panel-card">
        <div className="section-heading"><div><h2>محل‌های تولید و فعالیت</h2><p>برای هر مزرعه، باغ، دامداری یا واحد فرآوری یک موقعیت جدا ثبت کنید.</p></div>{editable&&<button type="button" className="button button-secondary" onClick={()=>setSites(rows=>[...rows,{...emptySite}])}><Plus size={15}/> افزودن محل</button>}</div>
        <div className="producer-sites">{sites.map((site,index)=><article className="producer-site" key={index}><div className="site-heading"><b><MapPin size={16}/> محل تولید {index+1}</b>{editable&&sites.length>1&&<button type="button" className="icon-button danger" onClick={()=>setSites(rows=>rows.filter((_,i)=>i!==index))}><Trash2 size={15}/></button>}</div>
          <div className="form-grid">
            <label>نام محل<input disabled={!editable} required value={site.name} onChange={e=>updateSite(index,'name',e.target.value)} placeholder="باغ مرکبات شمال"/></label>
            <label>کد استان<input disabled={!editable} value={site.provinceCode} onChange={e=>updateSite(index,'provinceCode',e.target.value)}/></label>
            <label>کد شهر<input disabled={!editable} value={site.cityCode} onChange={e=>updateSite(index,'cityCode',e.target.value)}/></label>
            <label>مساحت (هکتار)<input disabled={!editable} type="number" min="0" value={site.areaHectares} onChange={e=>updateSite(index,'areaHectares',e.target.value)}/></label>
            <label className="span-2">نشانی<input disabled={!editable} value={site.address} onChange={e=>updateSite(index,'address',e.target.value)}/></label>
            <label>عرض جغرافیایی<input disabled={!editable} type="number" step="any" min="-90" max="90" value={site.latitude} onChange={e=>updateSite(index,'latitude',e.target.value)}/></label>
            <label>طول جغرافیایی<input disabled={!editable} type="number" step="any" min="-180" max="180" value={site.longitude} onChange={e=>updateSite(index,'longitude',e.target.value)}/></label>
          </div>
        </article>)}</div>
      </section>
      <section className="panel-card">
        <div className="section-heading"><div><h2>گواهی‌ها و مجوزها</h2><p>گواهی‌های کیفیت، استاندارد و مجوزهای تولید</p></div>{editable&&<button type="button" className="button button-secondary" onClick={()=>setCertifications(rows=>[...rows,{...emptyCertification}])}><Plus size={15}/> افزودن گواهی</button>}</div>
        {certifications.map((item,index)=><div className="form-grid certification-row" key={index}>
          <label>عنوان گواهی<input disabled={!editable} value={item.title} onChange={e=>updateCertification(index,'title',e.target.value)}/></label>
          <label>صادرکننده<input disabled={!editable} value={item.issuer} onChange={e=>updateCertification(index,'issuer',e.target.value)}/></label>
          <label>شماره گواهی<input disabled={!editable} value={item.certificateNumber} onChange={e=>updateCertification(index,'certificateNumber',e.target.value)}/></label>
          <label>تاریخ انقضا<input disabled={!editable} type="date" value={item.expiresAt} onChange={e=>updateCertification(index,'expiresAt',e.target.value)}/></label>
          <label className="span-2">کلید فایل مدرک<input disabled={!editable} value={item.storageKey} onChange={e=>updateCertification(index,'storageKey',e.target.value)} placeholder="private-storage-key"/></label>
          {editable&&<button type="button" className="icon-button danger" onClick={()=>setCertifications(rows=>rows.filter((_,i)=>i!==index))}><Trash2 size={15}/></button>}
        </div>)}
        {!certifications.length&&<p className="empty-state">گواهی یا مجوزی ثبت نشده است.</p>}
      </section>
      <div className="producer-form-actions">
        {editable&&<button className="button button-primary" disabled={saving}><Save size={16}/> ذخیره پیش‌نویس</button>}
        {profile?.status==='draft'&&<button type="button" className="button button-secondary" disabled={saving} onClick={submit}><Send size={16}/> ارسال برای بررسی</button>}
        {profile?.status==='rejected'&&<button type="button" className="button button-secondary" disabled={saving} onClick={submit}><Send size={16}/> ارسال مجدد</button>}
        {profile?.reviewNote&&<p className="review-note">یادداشت بررسی: {profile.reviewNote}</p>}
      </div>
    </form>}
  </div>;
}
