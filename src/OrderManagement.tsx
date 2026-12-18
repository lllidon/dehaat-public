import { useCallback, useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import {
  AlertCircle, ArrowDownLeft, ArrowUpRight, Building2, Check, CheckCircle2,
  Clock, CreditCard, ExternalLink, FileText, History, MapPin, Package,
  Plus, Printer, RefreshCw, Search, User, Wallet, X,
  Eye,
} from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

type Zone={_id:string;name:string;provinceName:string};
type Branch={_id:string;zoneId:string;name:string;code:string};
type OrderRow={order:any;meta:any};
type Payment={_id:string;paymentMethod:string;amountMinor:number;currencyCode:string;transactionReference:string;bankName?:string;payerName?:string;occurredAt:string;evidenceUrl?:string;note?:string;status:'pending'|'approved'|'rejected';reviewNote?:string;reviewedBy?:string;reviewedAt?:string;createdAt:string};
type Detail={order:any;items:any[];meta:any};
type Tab='overview'|'items'|'history'|'finance';
const API_BASE=(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/+$/,'');
const tr=(language:Language,fa:string,en:string)=>language==='fa'?fa:en;
async function request(path:string,token:string,init:RequestInit={}){
  const response=await fetch(API_BASE+path,{...init,headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token,...init.headers}});
  const payload=await response.json().catch(()=>null);
  if(!response.ok)throw new Error(Array.isArray(payload?.message)?payload.message.join('، '):String(payload?.message||payload?.error||'HTTP '+response.status));
  return payload;
}
const date=(value?:string,language:Language='fa')=>value?new Date(value).toLocaleString(language==='fa'?'fa-IR':'en-US'):'—';
const money=(value?:number,currency='')=>typeof value==='number'?value.toLocaleString('fa-IR')+' '+currency:'—';
const orderLabels:Record<string,string>={pending_acceptance:'در انتظار پذیرش',accepted:'پذیرفته‌شده',rejected:'ردشده',preparing:'در حال آماده‌سازی',ready_for_dispatch:'آماده ارسال',in_fulfillment:'در حال تحویل',partially_delivered:'تحویل جزئی',delivered:'تحویل‌شده',cancelled:'لغوشده',return_requested:'درخواست مرجوعی',returned:'مرجوع‌شده',closed:'بسته‌شده'};
const paymentLabels:Record<string,string>={pending:'در انتظار پرداخت',authorized:'تأیید اولیه',partially_paid:'پرداخت جزئی',paid:'پرداخت‌شده',failed:'ناموفق',cancelled:'لغوشده',partially_refunded:'استرداد جزئی',refunded:'مستردشده'};
const shipmentLabels:Record<string,string>={not_ready:'آماده نیست',ready:'آماده ارسال',assigned:'راننده تخصیص‌یافته',picked_up:'بارگیری‌شده',in_transit:'در مسیر',partially_delivered:'تحویل جزئی',delivered:'تحویل‌شده',failed:'ناموفق',cancelled:'لغوشده',returned:'مرجوع‌شده'};
const methodLabels:Record<string,string>={online:'پرداخت آنلاین',wallet:'کیف پول',pay_on_delivery:'پرداخت هنگام تحویل',bank_transfer:'واریز بانکی',credit:'اعتباری',mixed:'ترکیبی',other:'سایر'};
const eventScopeLabels:Record<string,string>={order:'سفارش',payment:'پرداخت',fulfillment:'آماده‌سازی',shipment:'ارسال',refund:'بازپرداخت'};
const canCancelStatuses=['pending_acceptance','accepted','preparing','ready_for_dispatch'];
const printDate=(value?:string)=>value?new Date(value).toLocaleDateString('fa-IR'):'—';

export default function OrderManagement({session,language,initialOrderCode}:{session:AuthSession;language:Language;initialOrderCode?:string}){
  const[rows,Rows]=useState<OrderRow[]>([]);
  const[zones,Zones]=useState<Zone[]>([]);
  const[branches,Branches]=useState<Branch[]>([]);
  const[query,Query]=useState('');
  const[statusFilter,StatusFilter]=useState('');
  const[paymentFilter,PaymentFilter]=useState('');
  const[page,Page]=useState(0);
  const[total,Total]=useState(0);
  const[loading,Loading]=useState(true);
  const[error,ErrorText]=useState('');
  const[notice,Notice]=useState('');
  const[targets,Targets]=useState<Record<string,string>>({});
  const[busyCode,BusyCode]=useState('');
  const[selectedCode,SelectedCode]=useState('');
  const[detail,Detail]=useState<Detail|null>(null);
  const[events,Events]=useState<any[]>([]);
  const[financial,Financial]=useState<any>({documents:[],transactions:[]});
  const[payments,Payments]=useState<any>({items:[],totals:null});
  const[detailLoading,DetailLoading]=useState(false);
  const[tab,TabState]=useState<Tab>('overview');
  const[statusReason,StatusReason]=useState('');
  const[statusBusy,StatusBusy]=useState(false);
  const[paymentDraft,PaymentDraft]=useState({paymentMethod:'bank_transfer',amountMinor:'',transactionReference:'',bankName:'',payerName:'',occurredAt:'',evidenceUrl:'',note:''});
  const[paymentBusy,PaymentBusy]=useState(false);
  const[reviewTarget,ReviewTarget]=useState<{payment:Payment;decision:'approved'|'rejected'}|null>(null);
  const[reviewNote,ReviewNote]=useState('');
  const[reviewBusy,ReviewBusy]=useState(false);

  const tx=(fa:string,en:string)=>tr(language,fa,en);
  const hasPermission=(permission:string)=>session.user.access?.includes('*')===true||session.user.access?.includes(permission)===true||session.user.assignments?.some(item=>item.permissions?.includes(permission))===true;
  const canAssign=hasPermission('order.assign')||session.user.roles.includes('platform_admin')||session.user.roles.includes('zone_manager');
  const canManageStatus=hasPermission('order.manage');
  const canSubmitPayments=hasPermission('order.payment.submit');
  const canReviewPayments=hasPermission('order.payment.review');
  const canReadFinance=hasPermission('order.financial.read');
  const paymentAfterDelivery=detail?.order?.paymentMethod==='pay_on_delivery'||detail?.order?.paymentTerms==='after_delivery';
  const paymentCollectionReady=['delivered','closed'].includes(detail?.meta?.orderStatus||'');

  const load=useCallback(async()=>{
    Loading(true);ErrorText('');
    try{
      const params=new URLSearchParams({limit:'50',skip:String(page*50)});
      if(statusFilter)params.set('orderStatus',statusFilter);
      if(paymentFilter)params.set('paymentStatus',paymentFilter);
      const [orders,zonesData]=await Promise.all([
        request('/panel/orders?'+params.toString(),session.accessToken),
        request('/panel/structure/zones',session.accessToken).catch(()=>[]),
      ]);
      Rows(Array.isArray(orders?.items)?orders.items:[]);Total(Number(orders?.total||0));
      const zoneList=Array.isArray(zonesData)?zonesData:[];Zones(zoneList);
      const branchLists=await Promise.all(zoneList.map((zone:Zone)=>request('/panel/structure/zones/'+zone._id+'/branches',session.accessToken).catch(()=>[])));
      Branches(branchLists.flat());
    }catch(e){ErrorText(e instanceof Error?e.message:'دریافت سفارش‌ها ناموفق بود.');}
    finally{Loading(false);}
  },[session.accessToken,page,statusFilter,paymentFilter]);

  useEffect(()=>{load();},[load]);
  const branchNames=useMemo(()=>new Map(branches.map(branch=>[branch._id,branch.name])),[branches]);
  const filtered=rows.filter(({order})=>{
    const text=[order.orderCode,order.businessOrderCode,order.buyerSnapshot?.name,order.buyerSnapshot?.firstName,order.buyerSnapshot?.lastName,order.sellerSnapshot?.name].filter(Boolean).join(' ').toLowerCase();
    return text.includes(query.toLowerCase());
  });

  const refreshDetail=async(orderCode:string)=>{
    const base='/panel/orders/'+encodeURIComponent(orderCode);
    const [orderData,eventData,financeData,paymentData]=await Promise.all([
      request(base,session.accessToken),
      request(base+'/meta/events?limit=200',session.accessToken).catch(()=>[]),
      canReadFinance?request(base+'/financial',session.accessToken).catch(()=>({documents:[],transactions:[]})):Promise.resolve({documents:[],transactions:[]}),
      canReadFinance?request(base+'/payments',session.accessToken).catch(()=>({items:[],totals:null})):Promise.resolve({items:[],totals:null}),
    ]);
    Detail(orderData);PaymentDraft(old=>({...old,paymentMethod:['bank_transfer','pay_on_delivery','other'].includes(orderData?.order?.paymentMethod)?orderData.order.paymentMethod:'bank_transfer'}));Events(Array.isArray(eventData)?eventData:[]);
    Financial(financeData||{documents:[],transactions:[]});Payments(paymentData||{items:[],totals:null});
  };
  const openDetail=async(orderCode:string)=>{
    SelectedCode(orderCode);Detail(null);Events([]);Financial({documents:[],transactions:[]});Payments({items:[],totals:null});TabState('overview');ErrorText('');DetailLoading(true);
    try{await refreshDetail(orderCode);}catch(e){ErrorText(e instanceof Error?e.message:'دریافت جزئیات سفارش ناموفق بود.');}
    finally{DetailLoading(false);}
  };
  useEffect(()=>{if(initialOrderCode&&/^D\d{10}$/.test(initialOrderCode))void openDetail(initialOrderCode);},[initialOrderCode]);
  const closeDetail=()=>{SelectedCode('');Detail(null);ReviewTarget(null);};
  const assign=async(orderCode:string)=>{
    const branchId=targets[orderCode];if(!branchId)return;BusyCode(orderCode);ErrorText('');Notice('');
    try{await request('/panel/orders/'+encodeURIComponent(orderCode)+'/assign-branch',session.accessToken,{method:'POST',body:JSON.stringify({branchId})});Notice(tx('سفارش به شعبه تخصیص یافت.','Order assigned to branch.'));await load();}
    catch(e){ErrorText(e instanceof Error?e.message:'تخصیص سفارش ناموفق بود.');}finally{BusyCode('');}
  };
  const changeOrderStatus=async()=>{
    if(!detail||!statusReason.trim())return;
    const order=detail.order;
    if(!canCancelStatuses.includes(detail.meta?.orderStatus))return;
    StatusBusy(true);ErrorText('');Notice('');
    try{
      await request('/panel/orders/'+encodeURIComponent(order.orderCode)+'/meta/events',session.accessToken,{method:'POST',body:JSON.stringify({
        scope:'order',eventType:'order.cancelled.from-panel',toStatus:'cancelled',
        idempotencyKey:order.orderCode+':panel:cancel:'+Date.now(),reason:statusReason.trim(),
        metadata:{source:'core-panel',branchId:order.branchId?String(order.branchId):null},
      })});
      Notice(tx('وضعیت سفارش به‌روزرسانی شد.','Order status updated.'));
      StatusReason('');await refreshDetail(order.orderCode);await load();
    }catch(e){ErrorText(e instanceof Error?e.message:'تغییر وضعیت سفارش ناموفق بود.');}
    finally{StatusBusy(false);}
  };
  const submitPayment=async(event:FormEvent)=>{
    event.preventDefault();if(!detail)return;
    const order=detail.order;const amount=Number(paymentDraft.amountMinor);
    if(!Number.isSafeInteger(amount)||amount<=0){ErrorText(tx('مبلغ پرداخت باید عدد صحیح و بزرگ‌تر از صفر باشد.','Payment amount must be a positive whole number.'));return;}
    PaymentBusy(true);ErrorText('');Notice('');
    try{
      await request('/panel/orders/'+encodeURIComponent(order.orderCode)+'/payments',session.accessToken,{method:'POST',body:JSON.stringify({
        paymentMethod:paymentDraft.paymentMethod,amountMinor:amount,currencyCode:order.currencyCode,
        transactionReference:paymentDraft.transactionReference.trim(),bankName:paymentDraft.bankName.trim()||undefined,
        payerName:paymentDraft.payerName.trim()||undefined,occurredAt:paymentDraft.occurredAt?new Date(paymentDraft.occurredAt).toISOString():undefined,
        evidenceUrl:paymentDraft.evidenceUrl.trim()||undefined,note:paymentDraft.note.trim()||undefined,
        idempotencyKey:order.orderCode+':payment:'+Date.now(),
      })});
      Notice(tx('تراکنش برای بررسی مالی ثبت شد.','Payment transaction submitted for review.'));
      PaymentDraft(old=>({...old,amountMinor:'',transactionReference:'',bankName:'',payerName:'',occurredAt:'',evidenceUrl:'',note:''}));
      await refreshDetail(order.orderCode);await load();
    }catch(e){ErrorText(e instanceof Error?e.message:'ثبت تراکنش پرداخت ناموفق بود.');}
    finally{PaymentBusy(false);}
  };
  const confirmReview=async()=>{
    if(!detail||!reviewTarget||!reviewNote.trim())return;
    ReviewBusy(true);ErrorText('');Notice('');
    try{
      await request('/panel/orders/'+encodeURIComponent(detail.order.orderCode)+'/payments/'+encodeURIComponent(reviewTarget.payment._id)+'/review',session.accessToken,{method:'POST',body:JSON.stringify({decision:reviewTarget.decision,reviewNote:reviewNote.trim()})});
      Notice(reviewTarget.decision==='approved'?tx('تراکنش تأیید شد و وضعیت پرداخت به‌روزرسانی شد.','Payment approved and payment status updated.'):tx('تراکنش رد شد.','Payment transaction rejected.'));
      ReviewTarget(null);ReviewNote('');await refreshDetail(detail.order.orderCode);await load();
    }catch(e){ErrorText(e instanceof Error?e.message:'بررسی تراکنش ناموفق بود.');}
    finally{ReviewBusy(false);}
  };
  const printOrder=()=>{if(detail)window.print();};

  return <div className="content branch-page order-page">
    <div className="crumb">خانه ‹ عملیات ‹ <b>سفارش‌های بازارگاه</b></div>
    <div className="page-title"><div><small>عملیات شعبه‌ای و مالی</small><h1>مدیریت سفارشات</h1><p>مشاهده جزئیات، پیگیری گردش سفارش، بررسی پرداخت‌ها و اسناد مالی در محدوده دسترسی سازمانی.</p></div><button className="outline" onClick={()=>void load()}><RefreshCw size={15}/> بروزرسانی</button></div>
    {error&&!selectedCode&&<div className="iam-alert error"><AlertCircle size={16}/>{error}<button onClick={()=>ErrorText('')}><X size={14}/></button></div>}
    {notice&&!selectedCode&&<div className="iam-alert success"><Check size={16}/>{notice}<button onClick={()=>Notice('')}><X size={14}/></button></div>}
    <div className="order-summary-grid">
      <article><span className="order-summary-icon"><Package size={18}/></span><div><small>کل نتایج</small><b>{total.toLocaleString('fa-IR')}</b></div></article>
      <article><span className="order-summary-icon amber"><Clock size={18}/></span><div><small>در انتظار پذیرش</small><b>{rows.filter(x=>x.meta?.orderStatus==='pending_acceptance').length.toLocaleString('fa-IR')}</b></div></article>
      <article><span className="order-summary-icon blue"><CreditCard size={18}/></span><div><small>در انتظار پرداخت</small><b>{rows.filter(x=>['pending','authorized','partially_paid'].includes(x.meta?.paymentStatus)).length.toLocaleString('fa-IR')}</b></div></article>
      <article><span className="order-summary-icon green"><CheckCircle2 size={18}/></span><div><small>پرداخت‌شده</small><b>{rows.filter(x=>x.meta?.paymentStatus==='paid').length.toLocaleString('fa-IR')}</b></div></article>
    </div>
    <section className="card branch-workspace">
      <div className="order-toolbar order-toolbar-expanded">
        <div className="order-search"><Search size={16}/><input value={query} onChange={event=>Query(event.target.value)} placeholder="جستجو بر اساس کد سفارش یا مشتری"/></div>
        <select value={statusFilter} onChange={event=>{Page(0);StatusFilter(event.target.value);}}><option value="">همه وضعیت‌های سفارش</option>{Object.entries(orderLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
        <select value={paymentFilter} onChange={event=>{Page(0);PaymentFilter(event.target.value);}}><option value="">همه وضعیت‌های پرداخت</option>{Object.entries(paymentLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select>
        <span>{filtered.length.toLocaleString('fa-IR')} مورد در این صفحه</span>
      </div>
      {loading?<div className="branch-empty">در حال دریافت سفارش‌ها...</div>:filtered.length===0?<div className="branch-empty">سفارشی در محدوده دسترسی شما ثبت نشده است.</div>:<div className="order-table-wrap"><table className="order-table order-management-table"><thead><tr><th>کد سفارش</th><th>مشتری</th><th>تاریخ</th><th>مبلغ کل</th><th>وضعیت سفارش</th><th>وضعیت پرداخت</th><th>شعبه اجرایی</th>{canAssign&&<th>تخصیص</th>}<th>عملیات</th></tr></thead><tbody>
        {filtered.map(({order,meta})=>{
          const zone=zones.find(item=>item._id===String(order.zoneId));const candidates=branches.filter(branch=>branch.zoneId===String(order.zoneId));
          const buyer=order.buyerSnapshot?.name||[order.buyerSnapshot?.firstName,order.buyerSnapshot?.lastName].filter(Boolean).join(' ')||order.buyerSnapshot?.fullName||'مشتری';
          return <tr key={order.orderCode}>
            <td><b dir="ltr">{order.orderCode}</b><small>{order.businessOrderCode||order.channel||'—'}</small></td>
            <td>{buyer}<small>{zone?.name||zone?.provinceName||'زون نامشخص'}</small></td>
            <td>{date(order.placedAt,language)}</td><td><b>{money(order.grandTotalMinor,order.currencyCode)}</b></td>
            <td><span className={'order-status status-'+(meta?.orderStatus||'unknown')}>{orderLabels[meta?.orderStatus]||meta?.orderStatus||'—'}</span></td>
            <td><span className={'order-payment-status payment-'+(meta?.paymentStatus||'pending')}>{paymentLabels[meta?.paymentStatus]||meta?.paymentStatus||'—'}</span></td>
            <td>{order.branchId?branchNames.get(String(order.branchId))||'شعبه ثبت‌شده':'بدون تخصیص'}</td>
            {canAssign&&<td>{!order.branchId?<div className="order-assign"><select value={targets[order.orderCode]||''} onChange={event=>Targets(old=>({...old,[order.orderCode]:event.target.value}))}><option value="">انتخاب شعبه</option>{candidates.map(branch=><option key={branch._id} value={branch._id}>{branch.name}</option>)}</select><button disabled={!targets[order.orderCode]||busyCode===order.orderCode} onClick={()=>void assign(order.orderCode)}>{busyCode===order.orderCode?'...':'تخصیص'}</button></div>:<span className="order-assigned"><Check size={13}/> تخصیص‌یافته</span>}</td>}
            <td><button className="order-view-button" onClick={()=>void openDetail(order.orderCode)}><Eye size={14}/> مشاهده</button></td>
          </tr>;
        })}
      </tbody></table></div>}
      <div className="order-pagination"><span>نمایش {Math.min(total,page*50+1).toLocaleString('fa-IR')} تا {Math.min(total,(page+1)*50).toLocaleString('fa-IR')} از {total.toLocaleString('fa-IR')}</span><div><button disabled={page===0||loading} onClick={()=>Page(x=>Math.max(0,x-1))}>قبلی</button><b>{(page+1).toLocaleString('fa-IR')}</b><button disabled={(page+1)*50>=total||loading} onClick={()=>Page(x=>x+1)}>بعدی</button></div></div>
    </section>

    {selectedCode&&<div className="order-modal-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget)closeDetail();}}>
      <section className="order-detail-modal">
        <header className="order-modal-header"><div><small>پرونده سفارش</small><h2 dir="ltr">{selectedCode}</h2><p>{detail?orderLabels[detail.meta?.orderStatus]||detail.meta?.orderStatus:'در حال دریافت اطلاعات سفارش'}</p></div><div className="order-modal-actions"><button className="outline" disabled={!detail} onClick={printOrder}><Printer size={15}/> چاپ</button><button className="iam-icon-button" onClick={closeDetail}><X size={18}/></button></div></header>
        {error&&selectedCode&&<div className="iam-alert error order-modal-alert"><AlertCircle size={15}/>{error}<button onClick={()=>ErrorText('')}><X size={13}/></button></div>}
        {notice&&selectedCode&&<div className="iam-alert success order-modal-alert"><Check size={15}/>{notice}<button onClick={()=>Notice('')}><X size={13}/></button></div>}
        {detailLoading||!detail?<div className="branch-empty">در حال دریافت جزئیات سفارش...</div>:<>
          <nav className="order-detail-tabs">
            {([['overview','اطلاعات سفارش',FileText],['items','اقلام سفارش',Package],['history','تاریخچه',History],['finance','امور مالی',Wallet]] as const).map(([id,label,Icon])=><button key={id} className={tab===id?'active':''} onClick={()=>TabState(id)}><Icon size={15}/>{label}</button>)}
          </nav>
          <div className="order-detail-scroll">
            <div className="order-print-root">
              <div className="order-print-heading"><div><b>دهات | گزارش سفارش</b><small>گزارش سفارش بازارگاه</small></div><div><b dir="ltr">{detail.order.orderCode}</b><small>{printDate(detail.order.placedAt)}</small></div></div>
              <div className="order-print-parties"><div><small>خریدار</small><b>{detail.order.buyerSnapshot?.name||detail.order.buyerSnapshot?.fullName||[detail.order.buyerSnapshot?.firstName,detail.order.buyerSnapshot?.lastName].filter(Boolean).join(' ')||'—'}</b><span>{detail.order.buyerSnapshot?.mobile||detail.order.buyerSnapshot?.phone||'—'}</span></div><div><small>فروشنده</small><b>{detail.order.sellerSnapshot?.name||detail.order.sellerSnapshot?.businessName||'—'}</b><span>{detail.order.sellerSnapshot?.mobile||detail.order.sellerSnapshot?.phone||'—'}</span></div></div>
              <div className="order-print-meta"><span>وضعیت سفارش: <b>{orderLabels[detail.meta?.orderStatus]||detail.meta?.orderStatus||'—'}</b></span><span>وضعیت پرداخت: <b>{paymentLabels[detail.meta?.paymentStatus]||detail.meta?.paymentStatus||'—'}</b></span><span>روش پرداخت: <b>{methodLabels[detail.order.paymentMethod]||detail.order.paymentMethod||'—'}</b></span><span>شعبه: <b>{detail.order.branchId?branchNames.get(String(detail.order.branchId))||'—':'بدون تخصیص'}</b></span></div>
              <div className="order-print-address"><small>نشانی تحویل</small><span>{[detail.order.deliverySnapshot?.province,detail.order.deliverySnapshot?.city,detail.order.deliverySnapshot?.address||detail.order.deliverySnapshot?.fullAddress].filter(Boolean).join('، ')||'—'}</span></div>
              <table className="order-print-table"><thead><tr><th>ردیف</th><th>شرح کالا</th><th>مقدار</th><th>قیمت واحد</th><th>جمع</th></tr></thead><tbody>{detail.items.map((item:any,index:number)=><tr key={item._id||index}><td>{index+1}</td><td>{item.productName}<small>شناسه نهایی: {item.lineSku || ((item.productSku||item.productSnapshot?.sku) ? (item.productSku||item.productSnapshot?.sku)+(item.qualityCode??'0') : '—')} · کیفیت: {item.qualityLabel||item.qualityCode||'طبقه‌بندی‌نشده'}</small></td><td>{(item.quantityMilli/1000).toLocaleString('fa-IR')} {item.unitName||item.unitCode}</td><td>{money(item.customerUnitPriceMinor,detail.order.currencyCode)}</td><td>{money(item.lineTotalMinor,detail.order.currencyCode)}</td></tr>)}</tbody></table>
              <div className="order-print-totals"><span>جمع کالاها <b>{money(detail.order.customerSubtotalMinor,detail.order.currencyCode)}</b></span><span>تخفیف <b>{money(detail.order.discountMinor,detail.order.currencyCode)}</b></span><span>مالیات <b>{money(detail.order.taxMinor,detail.order.currencyCode)}</b></span><span>هزینه ارسال <b>{money(detail.order.shippingMinor,detail.order.currencyCode)}</b></span><strong>مبلغ نهایی <b>{money(detail.order.grandTotalMinor,detail.order.currencyCode)}</b></strong></div>
              <div className="order-print-footer">این گزارش از اطلاعات ثبت‌شده در هسته سفارشات تهیه شده است.</div>
            </div>

            {tab==='overview'&&<div className="order-detail-content">
              <div className="order-status-strip"><div><small>وضعیت سفارش</small><b>{orderLabels[detail.meta?.orderStatus]||detail.meta?.orderStatus||'—'}</b></div><div><small>وضعیت پرداخت</small><b>{paymentLabels[detail.meta?.paymentStatus]||detail.meta?.paymentStatus||'—'}</b></div><div><small>وضعیت ارسال</small><b>{shipmentLabels[detail.meta?.shipmentStatus]||detail.meta?.shipmentStatus||'—'}</b></div></div>
              <div className="order-detail-grid">
                <article><h3><User size={15}/> اطلاعات خریدار</h3><dl><dt>نام</dt><dd>{detail.order.buyerSnapshot?.name||detail.order.buyerSnapshot?.fullName||[detail.order.buyerSnapshot?.firstName,detail.order.buyerSnapshot?.lastName].filter(Boolean).join(' ')||'—'}</dd><dt>شماره تماس</dt><dd dir="ltr">{detail.order.buyerSnapshot?.mobile||detail.order.buyerSnapshot?.phone||'—'}</dd><dt>شناسه مشتری</dt><dd dir="ltr">{detail.order.buyerId?String(detail.order.buyerId):'مهمان'}</dd><dt>نوع خریدار</dt><dd>{detail.order.buyerType||'—'}</dd></dl></article>
                <article><h3><Building2 size={15}/> اطلاعات فروشنده و کانال</h3><dl><dt>فروشنده</dt><dd>{detail.order.sellerSnapshot?.name||detail.order.sellerSnapshot?.businessName||'—'}</dd><dt>کانال ثبت</dt><dd>{detail.order.channel||'—'} / {detail.order.sourceSystem||'—'}</dd><dt>کد سفارش فروشنده</dt><dd dir="ltr">{detail.order.businessOrderCode||detail.order.sourceOrderId||'—'}</dd><dt>شناسه گروه خرید</dt><dd dir="ltr">{detail.order.checkoutGroupId||'—'}</dd></dl></article>
                <article><h3><MapPin size={15}/> نشانی و تحویل</h3><dl><dt>استان / شهر</dt><dd>{[detail.order.deliverySnapshot?.province,detail.order.deliverySnapshot?.city].filter(Boolean).join('، ')||'—'}</dd><dt>نشانی</dt><dd>{detail.order.deliverySnapshot?.address||detail.order.deliverySnapshot?.fullAddress||'—'}</dd><dt>روش ارسال</dt><dd>{detail.order.shippingMethod||'—'}</dd><dt>زمان درخواستی</dt><dd>{date(detail.order.requestedDeliveryAt,language)}</dd></dl></article>
                <article><h3><CreditCard size={15}/> خلاصه مالی سفارش</h3><dl><dt>روش پرداخت</dt><dd>{methodLabels[detail.order.paymentMethod]||detail.order.paymentMethod||'—'}</dd><dt>شرایط پرداخت</dt><dd>{detail.order.paymentTerms||'—'}</dd><dt>جمع فروشنده</dt><dd>{money(detail.order.sellerSubtotalMinor,detail.order.currencyCode)}</dd><dt>کارمزد پلتفرم</dt><dd>{money(detail.order.platformFeeMinor,detail.order.currencyCode)}</dd><dt>مبلغ نهایی</dt><dd><b>{money(detail.order.grandTotalMinor,detail.order.currencyCode)}</b></dd></dl></article>
              </div>
              <div className="order-detail-note"><b>یادداشت سفارش</b><p>{detail.order.note||'یادداشتی برای این سفارش ثبت نشده است.'}</p></div>
              {canManageStatus&&canCancelStatuses.includes(detail.meta?.orderStatus)&&<section className="order-status-action"><div><b>اقدام مدیریتی وضعیت</b><small>مطابق چرخه سرچین، مدیریت فقط پیش از واگذاری حمل امکان لغو سفارش را دارد؛ مراحل آماده‌سازی و تحویل از مبدأ عملیاتی مربوط ثبت می‌شوند.</small></div><div className="order-status-action-row"><input value={statusReason} onChange={event=>StatusReason(event.target.value)} placeholder="علت لغو سفارش (الزامی)"/><button className="danger" disabled={!statusReason.trim()||statusBusy} onClick={()=>void changeOrderStatus()}>{statusBusy?'در حال ثبت...':'لغو سفارش'}</button></div></section>}
            </div>}

            {tab==='items'&&<div className="order-detail-content"><div className="order-section-heading"><div><b>اقلام سفارش</b><small>{detail.items.length.toLocaleString('fa-IR')} ردیف کالا</small></div><span>قیمت‌ها مطابق snapshot زمان ثبت سفارش</span></div><div className="order-lines-table-wrap"><table className="order-lines-table"><thead><tr><th>کالا</th><th>تعداد</th><th>قیمت مشتری</th><th>تخفیف</th><th>مالیات</th><th>جمع ردیف</th><th>وضعیت ردیف</th></tr></thead><tbody>{detail.items.map((item:any,index:number)=><tr key={item._id||index}><td><b>{item.productName}</b><small>شناسه نهایی: {item.lineSku || ((item.productSku||item.productSnapshot?.sku) ? (item.productSku||item.productSnapshot?.sku)+(item.qualityCode??'0') : '—')} · کیفیت: {item.qualityLabel||item.qualityCode||'طبقه‌بندی‌نشده'} {item.brandName?' · '+item.brandName:''}</small></td><td>{(item.quantityMilli/1000).toLocaleString('fa-IR')} {item.unitName||item.unitCode}</td><td>{money(item.customerUnitPriceMinor,detail.order.currencyCode)}</td><td>{money(item.lineDiscountMinor,detail.order.currencyCode)}</td><td>{money(item.lineTaxMinor,detail.order.currencyCode)}</td><td><b>{money(item.lineTotalMinor,detail.order.currencyCode)}</b></td><td>{item.lineStatus||'—'}</td></tr>)}</tbody></table></div></div>}

            {tab==='history'&&<div className="order-detail-content"><div className="order-section-heading"><div><b>تاریخچه و ردپای تغییرات</b><small>رویدادها به‌صورت الحاقی ثبت می‌شوند و سابقه قبلی ویرایش نمی‌شود.</small></div></div>{events.length===0?<div className="branch-empty compact">رویدادی برای این سفارش ثبت نشده است.</div>:<div className="order-event-list">{events.map((event:any,index:number)=><article key={event._id||index}><span className="order-event-dot"><History size={13}/></span><div><b>{event.eventType||'تغییر وضعیت'} · {eventScopeLabels[event.scope]||event.scope}</b><small>{event.fromStatus||'—'} ← {event.toStatus||'—'} · {date(event.occurredAt,language)}</small>{event.reason&&<p>{event.reason}</p>}<small>عامل: {event.actorType||'—'} {event.actorId?('· '+String(event.actorId)):''} · منبع: {event.sourceSystem||'—'}</small></div><span className={'order-event-state '+(event.processingStatus==='applied'?'good':'')}>{event.processingStatus||'—'}</span></article>)}</div>}</div>}

            {tab==='finance'&&<div className="order-detail-content">
              {!canReadFinance?<div className="branch-empty">برای مشاهده اطلاعات مالی، مجوز مالی لازم است.</div>:<>
                <div className="order-finance-summary">
                  <article><small>مبلغ سفارش</small><b>{money(detail.order.grandTotalMinor,detail.order.currencyCode)}</b></article>
                  <article><small>پرداخت تأییدشده</small><b>{money(payments.totals?.approvedAmountMinor||0,detail.order.currencyCode)}</b></article>
                  <article><small>در انتظار بررسی</small><b>{money(payments.totals?.pendingAmountMinor||0,detail.order.currencyCode)}</b></article>
                  <article><small>مانده قابل پرداخت</small><b>{money(payments.totals?.outstandingMinor??detail.order.grandTotalMinor,detail.order.currencyCode)}</b></article>
                </div>
                <div className="order-section-heading"><div><b>تراکنش‌های پرداخت</b><small>ثبت رسید، بررسی و تأیید مالی با ثبت نام تأییدکننده و علت تصمیم</small></div></div>
                {canSubmitPayments&&(!paymentAfterDelivery||paymentCollectionReady)&&(!detail.order.paymentMethod||['bank_transfer','pay_on_delivery','other','mixed'].includes(detail.order.paymentMethod))&&<form className="order-payment-form" onSubmit={submitPayment}>
                  <b><Plus size={15}/> ثبت تراکنش جدید</b>
                  <div className="order-payment-form-grid">
                    <label>روش پرداخت<select value={paymentDraft.paymentMethod} onChange={event=>PaymentDraft(old=>({...old,paymentMethod:event.target.value}))}>{(!detail.order.paymentMethod||detail.order.paymentMethod==='mixed'||detail.order.paymentMethod==='bank_transfer')&&<option value="bank_transfer">واریز بانکی</option>}{(!detail.order.paymentMethod||detail.order.paymentMethod==='mixed'||detail.order.paymentMethod==='pay_on_delivery')&&<option value="pay_on_delivery">پرداخت هنگام تحویل</option>}{(!detail.order.paymentMethod||detail.order.paymentMethod==='mixed'||detail.order.paymentMethod==='other')&&<option value="other">سایر</option>}</select></label>
                    <label>مبلغ ({detail.order.currencyCode})<input type="number" min="1" step="1" required value={paymentDraft.amountMinor} onChange={event=>PaymentDraft(old=>({...old,amountMinor:event.target.value}))}/></label>
                    <label>شماره پیگیری / مرجع بانکی<input required value={paymentDraft.transactionReference} onChange={event=>PaymentDraft(old=>({...old,transactionReference:event.target.value}))}/></label>
                    <label>نام بانک<input value={paymentDraft.bankName} onChange={event=>PaymentDraft(old=>({...old,bankName:event.target.value}))}/></label>
                    <label>نام واریزکننده<input value={paymentDraft.payerName} onChange={event=>PaymentDraft(old=>({...old,payerName:event.target.value}))}/></label>
                    <label>تاریخ پرداخت<input type="datetime-local" value={paymentDraft.occurredAt} onChange={event=>PaymentDraft(old=>({...old,occurredAt:event.target.value}))}/></label>
                    <label className="span-two">لینک تصویر رسید (اختیاری)<input type="url" value={paymentDraft.evidenceUrl} onChange={event=>PaymentDraft(old=>({...old,evidenceUrl:event.target.value}))} placeholder="https://..."/></label>
                    <label className="span-two">توضیحات<input value={paymentDraft.note} onChange={event=>PaymentDraft(old=>({...old,note:event.target.value}))}/></label>
                  </div>
                  <button className="primary" disabled={paymentBusy}>{paymentBusy?'در حال ثبت...':'ثبت برای بررسی مالی'}</button>
                </form>}
                {canSubmitPayments&&paymentAfterDelivery&&!paymentCollectionReady&&<div className="order-finance-empty compact"><Clock size={17}/><b>ثبت و تأیید پرداخت پس از تحویل سفارش فعال می‌شود.</b><small>طبق شرایط پرداخت این سفارش، دریافت وجه تا ثبت تحویل نهایی مجاز نیست.</small></div>}
                {canSubmitPayments&&detail.order.paymentMethod&&!['bank_transfer','pay_on_delivery','other','mixed'].includes(detail.order.paymentMethod)&&<div className="order-finance-empty compact"><CheckCircle2 size={17}/><b>تأیید این روش پرداخت از مسیر درگاه یا سرویس کیف پول انجام می‌شود.</b><small>ثبت دستی تراکنش برای روش {methodLabels[detail.order.paymentMethod]||detail.order.paymentMethod} غیرفعال است تا تأیید تکراری یا مغایرت مالی ایجاد نشود.</small></div>}
                <div className="order-payment-list">{(payments.items||[]).length===0?<div className="branch-empty compact">تراکنشی برای این سفارش ثبت نشده است.</div>:(payments.items as Payment[]).map(payment=><article key={payment._id}>
                  <div className="order-payment-icon"><CreditCard size={16}/></div>
                  <div className="order-payment-main"><b>{methodLabels[payment.paymentMethod]||payment.paymentMethod} · {money(payment.amountMinor,payment.currencyCode)}</b><small>مرجع: {payment.transactionReference} · {date(payment.occurredAt,language)}</small><small>{[payment.bankName,payment.payerName].filter(Boolean).join(' · ')||'—'} {payment.note?' · '+payment.note:''}</small>{payment.reviewNote&&<p>یادداشت بررسی: {payment.reviewNote}</p>}{payment.reviewedBy&&<small>بررسی‌کننده: {String(payment.reviewedBy)} · {date(payment.reviewedAt,language)}</small>}{payment.evidenceUrl&&<a href={payment.evidenceUrl} target="_blank" rel="noreferrer"><ExternalLink size={12}/> مشاهده رسید</a>}</div>
                  <div className="order-payment-actions"><span className={'order-payment-status payment-'+payment.status}>{payment.status==='pending'?'در انتظار بررسی':payment.status==='approved'?'تأییدشده':'ردشده'}</span>{canReviewPayments&&payment.status==='pending'&&<><button className="approve" onClick={()=>{ReviewTarget({payment,decision:'approved'});ReviewNote('');}}>تأیید</button><button className="reject" onClick={()=>{ReviewTarget({payment,decision:'rejected'});ReviewNote('');}}>رد</button></>}</div>
                </article>)}</div>
                <div className="order-section-heading finance-doc-heading"><div><b>اسناد حسابداری و گردش دفترکل</b><small>اسناد ثبت‌شده و غیرقابل‌ویرایش مرتبط با کد سفارش</small></div></div>
                {(financial.documents||[]).length===0&&(financial.transactions||[]).length===0?<div className="order-finance-empty"><Wallet size={19}/><b>سند مالی ثبت‌شده‌ای برای این سفارش یافت نشد.</b><small>تأیید رسید پرداخت، به‌تنهایی سند دفترکل ایجاد نمی‌کند. اسناد این بخش فقط پس از ثبت واقعی عملیات در سرویس مالی نمایش داده می‌شوند.</small></div>:<>
                  {(financial.documents||[]).map((doc:any,index:number)=><article className="order-ledger-document" key={doc._id||index}><div><FileText size={16}/><b>{doc.documentNo||doc.documentType||'سند مالی'}</b><small>{doc.description||doc.referenceType||'—'} · {date(doc.postedAt,language)}</small></div><span className="order-event-state good">ثبت‌شده</span><div className="order-ledger-lines">{(doc.lines||[]).map((line:any,lineIndex:number)=><span key={lineIndex}>{line.accountName||line.accountCode}: بدهکار {money(line.debitMinor,line.currencyCode)} / بستانکار {money(line.creditMinor,line.currencyCode)}</span>)}</div></article>)}
                  {(financial.transactions||[]).map((transaction:any,index:number)=><article className="order-ledger-transaction" key={transaction._id||index}><span>{transaction.direction==='credit'?<ArrowDownLeft size={15}/>:transaction.direction==='debit'?<ArrowUpRight size={15}/>:<ArrowDownLeft size={15}/>}</span><div><b>{transaction.transactionType||'تراکنش'} · {money(transaction.amountMinor,transaction.currencyCode)}</b><small>{transaction.description||'—'} · {date(transaction.occurredAt,language)}</small></div></article>)}
                </>}
              </>}
            </div>}
          </div>
        </>}
      </section>
    </div>}

    {reviewTarget&&<div className="order-review-backdrop" onMouseDown={event=>{if(event.target===event.currentTarget&&!reviewBusy)ReviewTarget(null);}}><form className="order-review-modal" onSubmit={event=>{event.preventDefault();void confirmReview();}}><header><div><small>کنترل مالی سفارش</small><h3>{reviewTarget.decision==='approved'?'تأیید تراکنش پرداخت':'رد تراکنش پرداخت'}</h3></div><button type="button" className="iam-icon-button" onClick={()=>ReviewTarget(null)}><X size={16}/></button></header><p>مرجع تراکنش: <b dir="ltr">{reviewTarget.payment.transactionReference}</b></p><p>مبلغ: <b>{money(reviewTarget.payment.amountMinor,reviewTarget.payment.currencyCode)}</b></p><label>شرح بررسی و مستند تصمیم (الزامی)<textarea rows={3} value={reviewNote} onChange={event=>ReviewNote(event.target.value)} placeholder="نتیجه کنترل رسید، تطبیق مبلغ و علت تأیید یا رد را بنویسید."/></label><footer><button type="button" className="outline" onClick={()=>ReviewTarget(null)}>انصراف</button><button className={reviewTarget.decision==='approved'?'primary':'danger'} disabled={!reviewNote.trim()||reviewBusy}>{reviewBusy?'در حال ثبت...':reviewTarget.decision==='approved'?'تأیید نهایی تراکنش':'ثبت رد تراکنش'}</button></footer></form></div>}
  </div>;
}
