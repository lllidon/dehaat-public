import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarDays, Check, CheckCircle2, Clock3, CreditCard, RefreshCw, ShieldCheck, User, Wallet, X, XCircle } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';

type RequestRow = {
  _id:string; walletId:string; customerId:string; currencyCode:string; amountMinor:number;
  bankName:string; senderCardLast4:string; referenceNumber:string; transferredAt:string;
  receiptReference?:string; status:'pending'|'approved'|'rejected'; reviewNote?:string;
  reviewedAt?:string; createdAt:string; customer?:{id:string;name:string;mobile:string}|null;
};
type ReviewTarget={row:RequestRow;decision:'approved'|'rejected'}|null;
type PaymentSettings={
  banks:{code:string;name:string}[];
  cardTransfer:{enabled:boolean;configured:boolean;bankCode:string;bankName:string;cardNumber:string;accountHolder:string;iban:string};
  gateway:{provider:string;enabled:boolean;configured:boolean;sandbox:boolean};
};
const API_BASE=(import.meta.env.VITE_API_BASE_URL||'/api').replace(/\/+$/,'');
async function request(path:string,token:string,init:RequestInit={}){
  const response=await fetch(API_BASE+path,{...init,headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token,...init.headers}});
  const payload=await response.json().catch(()=>null);
  if(!response.ok)throw new Error(Array.isArray(payload?.message)?payload.message.join('، '):String(payload?.message||payload?.error||'HTTP '+response.status));
  return payload;
}
const money=(value:number)=>new Intl.NumberFormat('fa-IR',{maximumFractionDigits:0}).format(value||0);
const date=(value?:string)=>value?new Date(value).toLocaleString('fa-IR'):'—';
const labels:Record<string,string>={pending:'در انتظار بررسی',approved:'تأیید و شارژ شده',rejected:'رد شده'};

export default function WalletManagement({session,language}:{session:AuthSession;language:Language}){
  const[rows,Rows]=useState<RequestRow[]>([]);
  const[counts,Counts]=useState({pending:0,approved:0,rejected:0});
  const[status,Status]=useState<'pending'|'approved'|'rejected'>('pending');
  const[loading,Loading]=useState(true);
  const[error,ErrorText]=useState('');
  const[notice,Notice]=useState('');
  const[target,Target]=useState<ReviewTarget>(null);
  const[reviewNote,ReviewNote]=useState('');
  const[busy,Busy]=useState(false);
  const[canManageSettings,CanManageSettings]=useState<PaymentSettings|null>(null);
  const[settingsLoading,SettingsLoading]=useState(false);
  const[settingsSaving,SettingsSaving]=useState(false);
  const[settingsError,SettingsError]=useState('');
  const[settingsNotice,SettingsNotice]=useState('');
  const tx=(fa:string,en:string)=>language==='fa'?fa:en;
  const hasPermission=(permission:string)=>session.user.access?.includes('*')===true||session.user.access?.includes(permission)===true||session.user.assignments?.some(item=>item.permissions?.includes(permission))===true;
  const isPlatformAdmin=session.user.roles?.includes('platform_admin')===true;
  const canRead=hasPermission('wallet.read')||isPlatformAdmin;
  const canReview=hasPermission('wallet.deposit.review');
  const canManage=hasPermission('wallet.manage')||isPlatformAdmin;

  const load=useCallback(async()=>{
    ErrorText('');
    if(canRead)Loading(true);else Loading(false);

    // Payment settings are an independent capability. A failure in the funding
    // request list must never prevent an administrator from opening settings.
    const settingsTask=(async()=>{
      if(!canManage)return;
      SettingsLoading(true);SettingsError('');
      try{
        CanManageSettings(await request('/panel/wallets/payment-settings',session.accessToken));
      }catch(e){
        SettingsError(e instanceof Error?e.message:tx('دریافت تنظیمات پرداخت ناموفق بود.','Could not load payment settings.'));
      }finally{SettingsLoading(false);}
    })();

    const requestsTask=(async()=>{
      if(!canRead){Rows([]);Counts({pending:0,approved:0,rejected:0});return;}
      try{
        const [selected,pending,approved,rejected]=await Promise.all([
          request('/panel/wallets/deposit-requests?status='+status+'&limit=100',session.accessToken),
          request('/panel/wallets/deposit-requests?status=pending&limit=300',session.accessToken),
          request('/panel/wallets/deposit-requests?status=approved&limit=300',session.accessToken),
          request('/panel/wallets/deposit-requests?status=rejected&limit=300',session.accessToken),
        ]);
        Rows(Array.isArray(selected?.items)?selected.items:[]);
        Counts({pending:pending?.items?.length||0,approved:approved?.items?.length||0,rejected:rejected?.items?.length||0});
      }catch(e){
        ErrorText(e instanceof Error?e.message:tx('دریافت درخواست‌های شارژ ناموفق بود.','Could not load wallet funding requests.'));
      }finally{Loading(false);}
    })();

    await Promise.all([settingsTask,requestsTask]);
  },[canRead,canManage,session.accessToken,status,language]);

  useEffect(()=>{void load();},[load]);
  const filtered=useMemo(()=>rows,[rows]);
  const savePaymentSettings=async()=>{
    if(!canManage||!canManageSettings)return;
    SettingsSaving(true);SettingsError('');SettingsNotice('');
    try{
      const payload={
        cardTransferEnabled:canManageSettings.cardTransfer.enabled,
        cardTransferBankCode:canManageSettings.cardTransfer.bankCode,
        cardNumber:canManageSettings.cardTransfer.cardNumber,
        accountHolder:canManageSettings.cardTransfer.accountHolder,
        iban:canManageSettings.cardTransfer.iban,
        gatewayEnabled:canManageSettings.gateway.enabled&&canManageSettings.gateway.configured,
      };
      const saved=await request('/panel/wallets/payment-settings',session.accessToken,{method:'PUT',body:JSON.stringify(payload)});
      CanManageSettings(saved);
      SettingsNotice(tx('تنظیمات روش‌های پرداخت ذخیره شد.','Payment settings saved.'));
    }catch(e){SettingsError(e instanceof Error?e.message:tx('ذخیره تنظیمات پرداخت ناموفق بود.','Could not save payment settings.'));}
    finally{SettingsSaving(false);}
  };
  const updateCardSettings=(patch:Partial<PaymentSettings['cardTransfer']>)=>CanManageSettings(current=>current?({...current,cardTransfer:{...current.cardTransfer,...patch}}):current);
  const updateGatewaySettings=(patch:Partial<PaymentSettings['gateway']>)=>CanManageSettings(current=>current?({...current,gateway:{...current.gateway,...patch}}):current);
  const openReview=(row:RequestRow,decision:'approved'|'rejected')=>{
    Target({row,decision});
    ReviewNote(decision==='approved'?'شماره پیگیری و مبلغ با گردش حساب تطبیق داده شد.':'اطلاعات رسید با گردش حساب تطبیق نداشت.');
    ErrorText('');Notice('');
  };
  const submitReview=async()=>{
    if(!target||!canReview||!reviewNote.trim())return;
    Busy(true);ErrorText('');Notice('');
    try{
      await request('/panel/wallets/deposit-requests/'+encodeURIComponent(target.row._id)+'/review',session.accessToken,{
        method:'POST',body:JSON.stringify({decision:target.decision,reviewNote:reviewNote.trim()}),
      });
      Notice(target.decision==='approved'
        ?tx('درخواست تأیید شد و سند شارژ در دفتر کل ثبت شد.','Request approved and wallet ledger credited.')
        :tx('درخواست رد شد؛ موجودی کیف پول تغییری نکرد.','Request rejected; wallet balance was not changed.'));
      Target(null);await load();
    }catch(e){ErrorText(e instanceof Error?e.message:tx('ثبت نتیجه بررسی ناموفق بود.','Review action failed.'));}
    finally{Busy(false);}
  };

  if(!canRead)return <section className="wallet-admin-empty"><ShieldCheck size={30}/><h2>{tx('دسترسی مالی ندارید','Finance access required')}</h2><p>{tx('برای مشاهده درخواست‌های شارژ، مجوز wallet.read لازم است.','The wallet.read permission is required to view funding requests.')}</p></section>;

  return <section className="wallet-admin-page">
    <header className="wallet-admin-heading">
      <div><small>{tx('دفتر مالی مرکزی دهات','DEHAAT CENTRAL FINANCE')}</small><h2>{tx('کیف پول و شارژ مشتریان','Customer wallets and funding')}</h2><p>{tx('بررسی و تطبیق درخواست‌های کارت‌به‌کارت پیش از ثبت اعتبار','Review card-transfer evidence before posting wallet credit.')}</p></div>
      <button type="button" onClick={()=>void load()} disabled={loading}><RefreshCw size={15}/>{tx('به‌روزرسانی','Refresh')}</button>
    </header>
    {canManage&&<section className="wallet-admin-settings">
      <header><div><small>{tx('پیکربندی سامانه','SYSTEM CONFIGURATION')}</small><h3>{tx('تنظیمات روش‌های پرداخت','Payment method settings')}</h3><p>{tx('روش‌های قابل استفاده مشتری و اطلاعات حساب مقصد را مدیریت کنید.','Manage customer funding methods and destination account details.')}</p></div><span className="wallet-admin-settings-lock"><ShieldCheck size={17}/>{isPlatformAdmin?tx('مدیریت کل دهات','Platform administrator'):tx('دسترسی امور مالی','Finance access')}</span></header>
      {settingsError&&<div className="wallet-admin-error"><AlertCircle size={15}/>{settingsError}</div>}
      {settingsNotice&&<div className="wallet-admin-notice"><CheckCircle2 size={15}/>{settingsNotice}</div>}
      {settingsLoading?<div className="wallet-admin-loading"><RefreshCw className="spin" size={17}/>{tx('در حال دریافت تنظیمات...','Loading settings...')}</div>:
      canManageSettings&&<>
        <div className="wallet-admin-payment-grid">
          <article className="wallet-admin-payment-method">
            <div className="wallet-admin-payment-method-head"><div><b>{tx('کارت‌به‌کارت','Card to card')}</b><small>{tx('واریز مشتری و تأیید دستی امور مالی','Customer transfer with finance approval')}</small></div><label className="wallet-admin-toggle"><input type="checkbox" checked={canManageSettings.cardTransfer.enabled} onChange={e=>updateCardSettings({enabled:e.target.checked})}/><i/></label></div>
            <div className="wallet-admin-settings-fields">
              <label><span>{tx('بانک مقصد','Destination bank')}</span><select value={canManageSettings.cardTransfer.bankCode} onChange={e=>updateCardSettings({bankCode:e.target.value})}><option value="">{tx('انتخاب بانک','Select bank')}</option>{canManageSettings.banks.map(bank=><option key={bank.code} value={bank.code}>{bank.name}</option>)}</select></label>
              <label><span>{tx('شماره کارت مقصد','Destination card number')}</span><input dir="ltr" inputMode="numeric" maxLength={16} value={canManageSettings.cardTransfer.cardNumber} onChange={e=>updateCardSettings({cardNumber:e.target.value.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g,'').slice(0,16)})} placeholder="6037…"/></label>
              <label><span>{tx('نام صاحب حساب','Account holder')}</span><input value={canManageSettings.cardTransfer.accountHolder} onChange={e=>updateCardSettings({accountHolder:e.target.value})} placeholder={tx('نام صاحب کارت','Account holder name')}/></label>
              <label><span>{tx('شماره شبا (اختیاری)','IBAN (optional)')}</span><input dir="ltr" value={canManageSettings.cardTransfer.iban} onChange={e=>updateCardSettings({iban:e.target.value.toUpperCase().replace(/\s/g,'')})} placeholder="IR…"/></label>
            </div>
            <small className="wallet-admin-settings-hint">{canManageSettings.cardTransfer.configured?tx('اطلاعات مقصد کامل است. پس از ثبت رسید، شارژ فقط با تأیید مدیر انجام می‌شود.','Destination details are complete. Funds are credited only after finance approval.'):tx('برای فعال‌سازی، بانک مقصد، کارت ۱۶ رقمی و نام صاحب حساب را تکمیل کنید.','Select a bank and enter a 16-digit card and account holder to enable.')}</small>
          </article>
          <article className="wallet-admin-payment-method">
            <div className="wallet-admin-payment-method-head"><div><b>{tx('درگاه اینترنتی زرین‌پال','Zarinpal online gateway')}</b><small>{tx('تأیید پرداخت از سمت سرور و شارژ خودکار','Server-verified payment and automatic credit')}</small></div><label className={'wallet-admin-toggle '+(!canManageSettings.gateway.configured?'disabled':'')}><input type="checkbox" checked={canManageSettings.gateway.enabled&&canManageSettings.gateway.configured} disabled={!canManageSettings.gateway.configured} onChange={e=>updateGatewaySettings({enabled:e.target.checked})}/><i/></label></div>
            <div className={'wallet-admin-gateway-status '+(canManageSettings.gateway.configured?'ready':'missing')}>
              {canManageSettings.gateway.configured?<><CheckCircle2 size={16}/><span>{tx('اطلاعات اتصال درگاه در سرور تنظیم شده است.','Gateway credentials are configured on the server.')}</span></>:<><AlertCircle size={16}/><span>{tx('برای فعال‌سازی، ZARINPAL_MERCHANT_ID و WALLET_GATEWAY_CALLBACK_URL را در تنظیمات سرور وارد کنید.','Set ZARINPAL_MERCHANT_ID and WALLET_GATEWAY_CALLBACK_URL in server environment first.')}</span></>}
            </div>
            <small className="wallet-admin-settings-hint">{canManageSettings.gateway.sandbox?tx('محیط فعلی: آزمایشی','Current environment: sandbox'):tx('محیط فعلی: واقعی','Current environment: production')}</small>
          </article>
        </div>
        <footer className="wallet-admin-settings-footer"><span>{tx('تغییرات پس از ذخیره برای مشتریان اعمال می‌شود.','Changes take effect for customers after saving.')}</span><button type="button" onClick={()=>void savePaymentSettings()} disabled={settingsSaving}>{settingsSaving?<RefreshCw className="spin" size={15}/>:<Check size={15}/>} {tx('ذخیره تنظیمات پرداخت','Save payment settings')}</button></footer>
      </>}
    </section>}
    <div className="wallet-admin-stats">
      <article><span><Clock3 size={18}/></span><small>{tx('در انتظار بررسی','Pending review')}</small><b>{money(counts.pending)}</b></article>
      <article><span><CheckCircle2 size={18}/></span><small>{tx('تأیید و شارژ شده','Approved')}</small><b>{money(counts.approved)}</b></article>
      <article><span><XCircle size={18}/></span><small>{tx('رد شده','Rejected')}</small><b>{money(counts.rejected)}</b></article>
    </div>
    {notice&&<div className="wallet-admin-notice"><CheckCircle2 size={16}/>{notice}</div>}
    {error&&<div className="wallet-admin-error"><AlertCircle size={16}/>{error}</div>}
    <div className="wallet-admin-list">
      <header><div><h3>{tx('درخواست‌های کارت‌به‌کارت','Card-transfer requests')}</h3><small>{tx('هیچ مبلغی پیش از تأیید مالی به کیف پول اضافه نمی‌شود.','No wallet balance is credited before finance approval.')}</small></div>
        <div className="wallet-admin-filters">
          {(['pending','approved','rejected'] as const).map(value=><button type="button" key={value} className={status===value?'active':''} onClick={()=>Status(value)}>{labels[value]}</button>)}
        </div>
      </header>
      {loading?<div className="wallet-admin-loading"><RefreshCw className="spin" size={18}/>{tx('در حال دریافت اطلاعات...','Loading requests...')}</div>:
      filtered.length===0?<div className="wallet-admin-empty"><Wallet size={28}/><b>{tx('درخواستی در این وضعیت وجود ندارد.','No requests in this status.')}</b></div>:
      <div className="wallet-admin-requests">
        {filtered.map(row=><article key={row._id} className="wallet-admin-request">
          <div className="wallet-admin-request-top">
            <div className="wallet-admin-customer"><span><User size={17}/></span><div><b>{row.customer?.name||tx('مشتری نامشخص','Unknown customer')}</b><small>{row.customer?.mobile||row.customerId}</small></div></div>
            <strong>{money(row.amountMinor)} <small>ریال</small></strong>
          </div>
          <div className="wallet-admin-request-details">
            <span><CreditCard size={14}/>{row.bankName} · کارت **** {row.senderCardLast4}</span>
            <span><CalendarDays size={14}/>{tx('زمان انتقال','Transfer time')}: {date(row.transferredAt)}</span>
            <span>{tx('شماره پیگیری','Reference')}: <bdi>{row.referenceNumber}</bdi></span>
            {row.receiptReference&&<span>{tx('شناسه رسید','Receipt')}: <bdi>{row.receiptReference}</bdi></span>}
            <span>{tx('ثبت درخواست','Submitted')}: {date(row.createdAt)}</span>
          </div>
          <div className="wallet-admin-request-foot"><span className={'wallet-admin-status '+row.status}>{labels[row.status]}</span>
            {row.reviewNote&&<small>{tx('یادداشت بررسی','Review note')}: {row.reviewNote}</small>}
            {row.status==='pending'&&canReview&&<div><button type="button" className="approve" onClick={()=>openReview(row,'approved')}><Check size={14}/>{tx('تأیید و شارژ','Approve and credit')}</button><button type="button" className="reject" onClick={()=>openReview(row,'rejected')}><X size={14}/>{tx('رد درخواست','Reject')}</button></div>}
          </div>
        </article>)}
      </div>}
    </div>
    {target&&<div className="wallet-admin-modal-backdrop" onMouseDown={e=>{if(e.target===e.currentTarget&&!busy)Target(null);}}>
      <section className="wallet-admin-modal" role="dialog" aria-modal="true">
        <header><div><small>{tx('بررسی درخواست شارژ','Funding review')}</small><h3>{target.decision==='approved'?tx('تأیید و افزایش موجودی','Approve and credit wallet'):tx('رد درخواست شارژ','Reject funding request')}</h3></div><button type="button" onClick={()=>Target(null)} disabled={busy}><X size={18}/></button></header>
        <div className="wallet-admin-modal-summary"><b>{target.row.customer?.name||target.row.customerId}</b><strong>{money(target.row.amountMinor)} ریال</strong><small>{target.row.bankName} · {target.row.referenceNumber}</small></div>
        <label>{tx('یادداشت بررسی (الزامی)','Review note (required)')}<textarea value={reviewNote} onChange={e=>ReviewNote(e.target.value)} rows={4} maxLength={1000}/></label>
        <footer><button type="button" className="cancel" onClick={()=>Target(null)} disabled={busy}>{tx('انصراف','Cancel')}</button><button type="button" className={target.decision==='approved'?'confirm':'danger'} onClick={()=>void submitReview()} disabled={busy||!reviewNote.trim()}>{busy?<RefreshCw className="spin" size={15}/>:target.decision==='approved'?<Check size={15}/>:<X size={15}/>} {target.decision==='approved'?tx('تأیید نهایی','Confirm approval'):tx('رد نهایی','Confirm rejection')}</button></footer>
      </section>
    </div>}
  </section>;
}
