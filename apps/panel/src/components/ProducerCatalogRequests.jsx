import { useCallback, useEffect, useState } from 'react';
import { coreApi } from '../lib/api';

const emptyCategory = { parentId: '', name: '', code: '', slug: '' };
const emptyProduct = { categoryId: '', name: '', slug: '', baseUnitCode: '', description: '', imageUrl: '', gallery: [] };
const statuses = { pending_review: 'در انتظار بررسی', approved: 'تأیید شده', rejected: 'رد شده' };
const slugOf = value => value.trim().toLowerCase().replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^-+|-+$/g, '');
export default function ProducerCatalogRequests({ token, organizationId, onChanged }) {
  const [open, setOpen] = useState(false);
  const [categories, setCategories] = useState([]);
  const [reference, setReference] = useState({ units: [], definitions: [] });
  const [rows, setRows] = useState([]);
  const [category, setCategory] = useState(emptyCategory);
  const [product, setProduct] = useState(emptyProduct);
  const [values, setValues] = useState({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const base = '/identity/member/producer-catalog/' + encodeURIComponent(organizationId);
  const load = useCallback(async () => {
    const [cats, refs, requests] = await Promise.all([
      coreApi(base + '/categories', token), coreApi(base + '/reference', token), coreApi(base + '/product-requests', token),
    ]);
    setCategories(cats); setReference(refs); setRows(requests);
  }, [base, token]);
  useEffect(() => { if (open) load().catch(e => setError(e.message)); }, [open, load]);
  const chosen = categories.find(c => String(c._id) === product.categoryId);
  const definitions = reference.definitions.filter(d => String(d.categoryId) === String(chosen?.parentId));
  async function action(fn, message) {
    setBusy(true); setError(''); setNotice('');
    try { await fn(); await load(); setNotice(message); }
    catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  function createCategory(e) {
    e.preventDefault();
    void action(async () => {
      await coreApi(base + '/categories', token, { method: 'POST', body: { ...category, name: category.name.trim(), slug: category.slug || slugOf(category.name), code: category.code.trim().toUpperCase() } });
      setCategory(emptyCategory);
      await onChanged?.();
    }, 'زیر دسته ثبت شد.');
  }
  function uploadFiles(files, main) {
    if (!files.length) return;
    void action(async () => {
      const urls = [];
      for (const file of Array.from(files).slice(0, main ? 1 : 5)) {
        const data = new FormData(); data.append('file', file);
        const uploaded = await coreApi(base + '/images', token, { method: 'POST', file: data });
        if (!uploaded.publicUrl) throw new Error('مسیر تصویر دریافت نشد.');
        urls.push(uploaded.publicUrl);
      }
      setProduct(p => main ? { ...p, imageUrl: urls[0] } : { ...p, gallery: [...p.gallery, ...urls].slice(0, 20) });
    }, 'تصویر بارگذاری شد.');
  }
  function submit(e) {
    e.preventDefault();
    void action(async () => {
      if (!product.imageUrl) throw new Error('تصویر اصلی محصول را بارگذاری کنید.');
      const attributes = definitions.flatMap(d => {
        const value = values[d.key];
        if (value === undefined || value === '' || (Array.isArray(value) && !value.length)) {
          if (d.required) throw new Error('مشخصه ' + d.label + ' الزامی است.');
          return [];
        }
        return [{ key: d.key, label: d.label, value: Array.isArray(value) ? JSON.stringify(value) : String(value), valueType: d.type, ...(d.unitCode ? { unitCode: d.unitCode } : {}) }];
      });
      await coreApi(base + '/product-requests', token, { method: 'POST', body: { ...product, name: product.name.trim(), slug: product.slug || slugOf(product.name), attributes } });
      setProduct(emptyProduct); setValues({});
    }, 'درخواست ثبت شد؛ پس از بررسی Core نتیجه را در همین بخش ببینید.');
  }
  return <section className="panel producer-offers-panel">
    <div className="section-title"><div><h2>تعریف دسته و درخواست محصول جدید</h2><p>کاتالوگ مرجع پس از تأیید مدیر قابل عرضه است.</p></div><button type="button" className="secondary" onClick={() => setOpen(v => !v)}>{open ? 'بستن' : 'باز کردن'}</button></div>
    {open && <>
      {error && <div className="alert" role="alert">{error}</div>}{notice && <div className="notice" role="status">{notice}</div>}
      <button type="button" className="secondary" disabled={busy} onClick={() => void action(async () => { await onChanged?.(); }, 'اطلاعات به‌روز شد.')}>بروزرسانی وضعیت و کاتالوگ</button>
      <form className="producer-movement-form" onSubmit={createCategory}>
        <h3>زیر دسته جدید</h3>
        <label>دسته ریشه مجاز<select required value={category.parentId} onChange={e => setCategory(p => ({ ...p, parentId: e.target.value }))}><option value="">انتخاب کنید</option>{categories.filter(c => c.level === 1).map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
        <label>نام<input required maxLength="160" value={category.name} onChange={e => setCategory(p => ({ ...p, name: e.target.value }))}/></label>
        <label>کد انگلیسی یکتا<input required maxLength="40" pattern="[A-Za-z0-9][A-Za-z0-9_-]*" value={category.code} onChange={e => setCategory(p => ({ ...p, code: e.target.value }))}/></label>
        <label>نامک اختیاری<input maxLength="180" value={category.slug} placeholder={slugOf(category.name)} onChange={e => setCategory(p => ({ ...p, slug: e.target.value }))}/></label>
        <button className="primary" disabled={busy}>ثبت زیر دسته</button>
      </form>
      <form className="producer-movement-form" onSubmit={submit}>
        <h3>درخواست محصول</h3>
        <label>زیر دسته مجاز<select required value={product.categoryId} onChange={e => { setProduct(p => ({ ...p, categoryId: e.target.value })); setValues({}); }}><option value="">انتخاب کنید</option>{categories.filter(c => c.level === 2).map(c => <option key={c._id} value={c._id}>{c.name}</option>)}</select></label>
        <label>نام محصول<input required maxLength="160" value={product.name} onChange={e => setProduct(p => ({ ...p, name: e.target.value }))}/></label>
        <label>نامک اختیاری<input maxLength="180" value={product.slug} placeholder={slugOf(product.name)} onChange={e => setProduct(p => ({ ...p, slug: e.target.value }))}/></label>
        <label>واحد پایه<select required value={product.baseUnitCode} onChange={e => setProduct(p => ({ ...p, baseUnitCode: e.target.value }))}><option value="">انتخاب کنید</option>{reference.units.map(u => <option key={u.code} value={u.code}>{u.nameFa} ({u.code})</option>)}</select></label>
        <label>توضیحات<textarea maxLength="20000" value={product.description} onChange={e => setProduct(p => ({ ...p, description: e.target.value }))}/></label>
        {definitions.map(d => <label key={d.key}>{d.label}{d.unitCode ? ' (' + d.unitCode + ')' : ''}
          {['select','boolean','multiselect'].includes(d.type) ? <select multiple={d.type === 'multiselect'} required={d.required} value={values[d.key] ?? (d.type === 'multiselect' ? [] : '')} onChange={e => setValues(p => ({ ...p, [d.key]: d.type === 'multiselect' ? Array.from(e.target.selectedOptions, o => o.value) : e.target.value }))}>{d.type !== 'multiselect' && <option value="">انتخاب کنید</option>}{(d.type === 'boolean' ? ['true','false'] : d.options || []).map(o => <option key={o} value={o}>{o === 'true' ? 'بله' : o === 'false' ? 'خیر' : o}</option>)}</select> : <input required={d.required} type={['range','number'].includes(d.type) ? 'number' : 'text'} step="any" maxLength="500" min={d.validation?.min} max={d.validation?.max} value={values[d.key] ?? ''} onChange={e => setValues(p => ({ ...p, [d.key]: e.target.value }))}/>}
        </label>)}
        <label>تصویر اصلی (حداکثر ۵ مگابایت)<input type="file" accept="image/jpeg,image/png,image/webp" disabled={busy} onChange={e => { uploadFiles(e.target.files, true); e.target.value = ''; }}/>{product.imageUrl && <small>تصویر ثبت شد</small>}</label>
        <label>گالری تصاویر<input type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={busy || product.gallery.length >= 20} onChange={e => { uploadFiles(e.target.files, false); e.target.value = ''; }}/>{product.gallery.length} تصویر</label>
        <button className="primary" disabled={busy || !product.imageUrl}>ارسال درخواست برای Core</button>
      </form>
      <h3>سوابق درخواست‌ها</h3>
      {!rows.length && <p>درخواستی ثبت نشده است.</p>}
      {rows.map(row => <article key={row._id} className="producer-workflow-note"><b>{row.proposal?.name}</b> · {row.publicationPending ? 'تأیید شده؛ در انتظار انتشار' : statuses[row.status] || row.status}<p>{row.reviewNote}</p>{row.status === 'approved' && !row.publicationPending && <small>محصول تأیید شده است؛ کاتالوگ را بروزرسانی و عرضه را تعریف کنید.</small>}</article>)}
    </>}
  </section>;
}
