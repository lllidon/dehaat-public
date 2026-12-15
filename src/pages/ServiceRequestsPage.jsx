import { useState } from 'react';
import { ClipboardList, MapPin, Plus, Search, Truck } from 'lucide-react';
import { api } from '../lib/api';

const empty = { serviceCode: 'transport', title: '', description: '', sourceReference: '', label: '', provinceCode: '', cityCode: '', address: '', latitude: '', longitude: '', scheduledFrom: '', scheduledTo: '' };
export default function ServiceRequestsPage() {
  const [form,setForm]=useState(empty);
  const [requestId,setRequestId]=useState('');
  const [result,setResult]=useState(null);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const [busy,setBusy]=useState(false);

  async function create(event) {
    event.preventDefault(); setBusy(true); setError(''); setNotice('');
    try {
      const payload = {
        serviceCode: form.serviceCode, title: form.title, description: form.description,
        sourceReference: form.sourceReference, idempotencyKey: crypto.randomUUID(),
        location: { label: form.label, provinceCode: form.provinceCode || undefined, cityCode: form.cityCode || undefined, address: form.address || undefined, latitude: Number(form.latitude), longitude: Number(form.longitude) },
        ...(form.scheduledFrom ? { scheduledFrom: new Date(form.scheduledFrom).toISOString() } : {}),
        ...(form.scheduledTo ? { scheduledTo: new Date(form.scheduledTo).toISOString() } : {}),
      };
      const response = await api.post('/service-requests', payload);
      const request = response.request || response;
      setResult({ ...request, candidateCount: response.candidateCount ?? request.candidateCount });
      setRequestId(String(request._id || request.id || ''));
      setNotice('درخواست خدمت با موفقیت به سامانه سرویس‌دهندگان ارسال شد.');
    } catch(reason) { setError(reason.message || 'ثبت درخواست خدمت ناموفق بود.'); }
    finally { setBusy(false); }
  }
  async function acceptQuote(assignmentId) {
    if (!result?._id && !result?.id) return;
    setBusy(true); setError(''); setNotice('');
    try {
      await api.post('/service-requests/' + encodeURIComponent(result._id || result.id) + '/accept-quote', { assignmentId });
      setNotice('پیشنهاد انتخاب شد و مأموریت به ارائه‌دهنده تخصیص یافت.');
      const refreshed = await api.get('/service-requests/' + encodeURIComponent(result._id || result.id));
      setResult(refreshed);
    } catch(reason) { setError(reason.message || 'انتخاب پیشنهاد ناموفق بود.'); }
    finally { setBusy(false); }
  }
  async function lookup(event) {
    event.preventDefault(); if(!requestId.trim()) return;
    setBusy(true); setError(''); setNotice('');
    try { setResult(await api.get('/service-requests/'+encodeURIComponent(requestId.trim()))); setNotice('وضعیت درخواست دریافت شد.'); }
    catch(reason) { setError(reason.message || 'دریافت وضعیت درخواست ناموفق بود.'); }
    finally { setBusy(false); }
  }
  return <div className="page service-requests-page">
    <div className="page-header"><div><span className="eyebrow">SERVICE INTEGRATION</span><h1>درخواست خدمات</h1><p>برای حمل، بازرسی، برداشت یا سایر خدمات، درخواست را از همین پنل ثبت کنید.</p></div><div className="service-page-icon"><Truck size={24}/></div></div>
    {error&&<div className="alert alert-error">{error}</div>}{notice&&<div className="alert alert-success">{notice}</div>}
    <section className="panel-card"><div className="section-heading"><div><h2>ثبت درخواست جدید</h2><p>درخواست بر اساس نوع خدمت و صلاحیت ارائه‌دهندگان به Service ارسال می‌شود.</p></div><Plus size={18}/></div>
      <form className="form-grid" onSubmit={create}>
        <label>نوع خدمت<input required value={form.serviceCode} onChange={e=>setForm({...form,serviceCode:e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g,'')})} placeholder="transport"/></label>
        <label>عنوان درخواست<input required minLength={2} value={form.title} onChange={e=>setForm({...form,title:e.target.value})}/></label>
        <label>مرجع داخلی (سفارش/فاکتور)<input required value={form.sourceReference} onChange={e=>setForm({...form,sourceReference:e.target.value})}/></label>
        <label>نام محل خدمت<input required value={form.label} onChange={e=>setForm({...form,label:e.target.value})} placeholder="انبار مرکزی / باغ"/></label>
        <label>کد استان<input value={form.provinceCode} onChange={e=>setForm({...form,provinceCode:e.target.value})}/></label>
        <label>کد شهر<input value={form.cityCode} onChange={e=>setForm({...form,cityCode:e.target.value})}/></label>
        <label className="span-2">نشانی<input value={form.address} onChange={e=>setForm({...form,address:e.target.value})}/></label>
        <label>عرض جغرافیایی<input required type="number" step="any" min="-90" max="90" value={form.latitude} onChange={e=>setForm({...form,latitude:e.target.value})}/></label>
        <label>طول جغرافیایی<input required type="number" step="any" min="-180" max="180" value={form.longitude} onChange={e=>setForm({...form,longitude:e.target.value})}/></label>
        <label>زمان شروع<input type="datetime-local" value={form.scheduledFrom} onChange={e=>setForm({...form,scheduledFrom:e.target.value})}/></label>
        <label>زمان پایان<input type="datetime-local" value={form.scheduledTo} onChange={e=>setForm({...form,scheduledTo:e.target.value})}/></label>
        <label className="span-2">شرح نیاز<textarea rows="3" value={form.description} onChange={e=>setForm({...form,description:e.target.value})}/></label>
        <div className="span-2"><button className="button button-primary" disabled={busy}><Plus size={16}/> ارسال درخواست خدمت</button></div>
      </form>
    </section>
    <section className="panel-card"><div className="section-heading"><div><h2>پیگیری درخواست</h2><p>شناسه درخواست ثبت‌شده را وارد کنید.</p></div><Search size={18}/></div>
      <form className="service-lookup" onSubmit={lookup}><input value={requestId} onChange={e=>setRequestId(e.target.value)} placeholder="شناسه درخواست خدمت"/><button className="button button-secondary" disabled={busy}><Search size={15}/> دریافت وضعیت</button></form>
      {result&&<div className="service-result"><div><ClipboardList size={18}/><strong>{result.title || 'درخواست خدمت'}</strong></div><dl><dt>وضعیت</dt><dd>{result.status || '—'}</dd><dt>کد خدمت</dt><dd>{result.serviceCode || '—'}</dd><dt>تعداد ارائه‌دهندگان واجد شرایط</dt><dd>{result.candidateCount ?? '—'}</dd><dt>شناسه درخواست</dt><dd className="ltr">{result._id || result.id || requestId}</dd></dl>
        <div className="service-proposals"><h3>پیشنهادهای ارائه‌دهندگان</h3>{(result.proposals || []).map(proposal=><article className="service-proposal" key={proposal._id}><div><strong>{proposal.providerProfileId?.displayName || 'ارائه‌دهنده خدمات'}</strong><small>{proposal.status === 'quoted' ? 'قیمت ارائه شده' : proposal.status === 'accepted' ? 'پذیرش اولیه؛ در انتظار قیمت' : proposal.status}</small></div><div className="service-proposal-price">{proposal.quotedAmountMinor != null ? `${Number(proposal.quotedAmountMinor).toLocaleString('fa-IR')} ${proposal.quoteCurrencyCode || ''} ${proposal.quoteUnitCode || ''}` : 'بدون قیمت'}</div>{proposal.quoteNote && <p>{proposal.quoteNote}</p>}{proposal.status === 'quoted' && result.status !== 'assigned' && <button className="button button-primary" disabled={busy} onClick={()=>acceptQuote(proposal._id)}>انتخاب این پیشنهاد</button>}{String(result.selectedAssignmentId || '') === String(proposal._id) && <span className="status status-success">انتخاب شده</span>}</article>)}{!(result.proposals || []).length && <p className="empty">هنوز پیشنهادی برای این درخواست ثبت نشده است.</p>}</div>
      </div>}
    </section>
  </div>;
}
