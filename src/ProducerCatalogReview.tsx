import { useCallback, useEffect, useState } from 'react';
type RequestRow = { _id: string; organizationId: string; subjectId: string; categoryId: string; status: string; proposal: { name: string; slug: string; baseUnitCode: string; description?: string; imageUrl?: string; gallery?: string[]; attributes?: {key:string;label:string;value:string}[] }; productId?: string; publicationPending?: boolean; reviewNote?: string; createdAt?: string };
type Product = { _id: string; name: string; sku: string; slug: string; isPublished: boolean };
type Props = { token:string; api:(path:string,token:string,init?:RequestInit)=>Promise<any>; mediaUrl:(value?:string)=>string; onChanged:()=>void };
const labels:Record<string,string> = {pending_review:'در انتظار بررسی',approved:'تأیید شده',rejected:'رد شده'};
export default function ProducerCatalogReview({token,api,mediaUrl,onChanged}:Props) {
  const [status,setStatus]=useState('pending_review');
  const [rows,setRows]=useState<RequestRow[]>([]);
  const [selected,setSelected]=useState<RequestRow|null>(null);
  const [products,setProducts]=useState<Product[]>([]);
  const [productId,setProductId]=useState('');
  const [search,setSearch]=useState('');
  const [note,setNote]=useState('');
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState('');
  const [notice,setNotice]=useState('');
  const load=useCallback(async()=>{const data=await api('/panel/producer-catalog-requests?status='+status,token);setRows(Array.isArray(data)?data:[]);},[api,token,status]);
  useEffect(()=>{setSelected(null);setRows([]);load().catch(e=>setError(e.message));},[load]);
  const lookup=async(row:RequestRow,term:string)=>{
    const p=new URLSearchParams({categoryId:row.categoryId,kind:'master',limit:'100'});
    if(term.trim())p.set('search',term.trim());
    const result=await api('/panel/catalog/products?'+p.toString(),token);
    setProducts(Array.isArray(result?.items)?result.items:[]);
  };
  async function open(row:RequestRow) {
    setSelected(row);setProductId(row.productId||'');setSearch(row.proposal.name);setNote(row.publicationPending ? row.reviewNote || '' : '');setProducts([]);setError('');setNotice('');setBusy(true);
    try{await lookup(row,row.proposal.name);}catch(e:any){setError(e.message);}finally{setBusy(false);}
  }
  async function createDraft() {
    if(!selected)return;
    setBusy(true);setError('');
    try {
      const product=await api('/panel/catalog/products',token,{method:'POST',body:JSON.stringify(selected.proposal)});
      if(!product?._id)throw new Error('شناسه محصول دریافت نشد.');
      setProductId(product._id);setProducts(p=>[product,...p.filter(x=>x._id!==product._id)]);setNotice('پیش‌نویس محصول ثبت شد. مشخصات را بررسی و سپس تأیید کنید.');onChanged();
    }catch(e:any){setError(e.message);}finally{setBusy(false);}
  }
  async function review(decision:'approved'|'rejected') {
    if(!selected||!note.trim())return;
    setBusy(true);setError('');setNotice('');
    try {
      await api('/panel/producer-catalog-requests/'+selected._id+'/review',token,{method:'POST',body:JSON.stringify({decision,note:note.trim(),...(decision==='approved'?{productId}:{})})});
      setNotice(decision==='approved'?'درخواست تأیید شد و محصول برای عرضه در کاتالوگ فعال است.':'درخواست رد شد.');
      setSelected(null);await load();onChanged();
    }catch(e:any){setError(e.message);}finally{setBusy(false);}
  }
  return <section className="card iam-panel" dir="rtl">
    <div className="iam-toolbar"><div><b>درخواست محصول تولیدکنندگان</b><small>بررسی مشخصات و تصاویر، ایجاد پیش‌نویس یا انتخاب محصول مرجع معادل، تأیید و انتشار</small></div><select value={status} disabled={busy} onChange={e=>setStatus(e.target.value)}>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select><button disabled={busy} onClick={()=>load().catch(e=>setError(e.message))}>بروزرسانی</button></div>
    {error&&<div role="alert" className="iam-alert error">{error}</div>}{notice&&<div role="status" className="iam-alert success">{notice}</div>}
    <div className="iam-table-wrap"><table className="iam-table"><thead><tr><th>محصول</th><th>سازمان</th><th>تاریخ</th><th>وضعیت</th><th>عملیات</th></tr></thead><tbody>{rows.map(row=><tr key={row._id}><td>{row.proposal.name}</td><td><code>{row.organizationId}</code></td><td>{row.createdAt?new Date(row.createdAt).toLocaleDateString('fa-IR'):'—'}</td><td>{row.publicationPending?'تأیید شده؛ انتشار معلق':labels[row.status]}</td><td><button disabled={busy} onClick={()=>void open(row)}>مشاهده</button></td></tr>)}{!rows.length&&<tr><td colSpan={5}>درخواستی وجود ندارد.</td></tr>}</tbody></table></div>
    {selected&&<section className="card" style={{padding:16,margin:12}}>
      <h3>{selected.proposal.name}</h3><p>دسته: <code>{selected.categoryId}</code> · واحد: {selected.proposal.baseUnitCode}</p>
      <p style={{whiteSpace:'pre-wrap'}}>{selected.proposal.description}</p>
      <div style={{display:'flex',gap:8,flexWrap:'wrap'}}>{[selected.proposal.imageUrl,...(selected.proposal.gallery||[])].filter((x):x is string=>Boolean(x)&&/^\/upload\/product\/[a-f0-9-]+\.(jpg|png|webp)$/i.test(x!)).map((url,i)=><img key={i} src={mediaUrl(url)} alt="تصویر محصول پیشنهادی" style={{width:100,height:100,objectFit:'contain'}}/>)}</div>
      <dl>{selected.proposal.attributes?.map(a=><div key={a.key}><dt>{a.label}</dt><dd>{a.value}</dd></div>)}</dl>
      {selected.status==='pending_review'?<>
        <div className="iam-toolbar-actions"><input value={search} onChange={e=>setSearch(e.target.value)} placeholder="نام یا SKU محصول مرجع"/><button disabled={busy} onClick={()=>{setBusy(true);lookup(selected,search).catch(e=>setError(e.message)).finally(()=>setBusy(false));}}>جستجو</button><button disabled={busy} onClick={()=>void createDraft()}>ایجاد پیش‌نویس از درخواست</button></div>
        <label>محصول مرجع<select value={productId} onChange={e=>setProductId(e.target.value)} disabled={busy}><option value="">انتخاب کنید</option>{products.map(p=><option key={p._id} value={p._id}>{p.name} ({p.sku}) {p.isPublished?'منتشر شده':'پیش‌نویس'}</option>)}</select></label>
        <p>در صورت نیاز به اصلاح پیش‌نویس، از تب محصولات کاتالوگ استفاده کنید و دوباره به این درخواست برگردید.</p>
        <label>توضیح بررسی<textarea value={note} maxLength={1000} onChange={e=>setNote(e.target.value)}/></label>
        <div className="iam-toolbar-actions"><button className="primary" disabled={busy||!note.trim()||!productId} onClick={()=>void review('approved')}>تأیید و انتشار محصول</button><button disabled={busy||!note.trim()} onClick={()=>void review('rejected')}>رد درخواست</button></div>
      </>:<><p>نتیجه بررسی: {selected.reviewNote} {selected.productId&&<code>{selected.productId}</code>}</p>{selected.publicationPending&&<div role="alert"><p>تأیید ثبت شده اما انتشار هنوز کامل نشده است.</p><button disabled={busy||!productId||!note.trim()} onClick={()=>void review('approved')}>تلاش مجدد انتشار</button></div>}</>}
      <button disabled={busy} onClick={()=>setSelected(null)}>بستن</button>
    </section>}
  </section>;
}
