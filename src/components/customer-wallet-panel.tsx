'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, CheckCircle2, Clock3, Copy, CreditCard, ExternalLink, History, LoaderCircle, RefreshCw, ShieldCheck, Wallet, XCircle } from 'lucide-react';
import { coreRequest } from '@/lib/core-api';

type WalletItem = {
  id: string; currencyCode: string; status: string; availableMinor: number; reservedMinor: number;
  creditAvailableMinor: number; currency?: { name: string; symbol: string; decimals: number; isBase: boolean } | null;
};
type WalletConfig = {
  currencyCode: string; minimumAmountMinor: number; maximumAmountMinor: number;
  banks: { code: string; name: string }[];
  cardTransfer: { enabled: boolean; bankName: string; cardNumber: string; accountHolder: string; iban: string };
  gateway: { provider: string; enabled: boolean; sandbox: boolean; testMode?: boolean };
};
type WalletTransaction = {
  _id: string; transactionType: string; direction: 'credit'|'debit'|'move'; amountMinor: number;
  currencyCode: string; availableBeforeMinor: number; availableAfterMinor: number; description?: string;
  referenceType?: string; referenceId?: string; occurredAt: string;
};
type CardTransfer = {
  _id: string; amountMinor: number; currencyCode: string; bankName: string; senderCardLast4: string;
  referenceNumber: string; transferredAt: string; status: 'pending'|'approved'|'rejected';
  reviewNote?: string; createdAt: string;
};
type GatewayPayment = {
  _id: string; amountMinor: number; currencyCode: string; status: 'initiating'|'pending'|'paid'|'failed'|'cancelled'|'expired'; reviewNote?: string;
  provider: string; purpose?: 'wallet_topup'|'cart_checkout'; checkoutGroupId?: string; gatewayReference?: string; maskedCardPan?: string; createdAt: string; failureMessage?: string;
};
const money = (value: number) => new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 0 }).format(value || 0);
const normalizeDigits = (value: string) => value
  .replace(/[۰-۹]/g, digit => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  .replace(/[٠-٩]/g, digit => String('٠١٢٣٤٥٦٧٨٩'.indexOf(digit)))
  .replace(/\D/g, '');
const tomanMoney = (value: number) => new Intl.NumberFormat('fa-IR', { maximumFractionDigits: 1 }).format(value);
const dateTime = (value?: string) => value ? new Date(value).toLocaleString('fa-IR') : '—';
const statusLabel: Record<string,string> = {
  pending:'در انتظار بررسی', approved:'تأیید و شارژ شد', rejected:'رد شد',
  initiating:'در حال ایجاد پرداخت', paid:'پرداخت موفق', failed:'ناموفق', cancelled:'لغو شده', expired:'منقضی شده',
};
const transactionLabel: Record<string,string> = {
  marketplace_payment:'پرداخت سفارش', producer_sale_settlement:'تسویه فروش تولیدکننده', deposit:'افزایش موجودی', reserve:'رزرو مبلغ سفارش', capture:'پرداخت سفارش',
  release:'آزادسازی مبلغ', transfer:'انتقال', adjustment:'اصلاح موجودی', fx_transfer:'تبدیل ارز',
};

export default function CustomerWalletPanel({ onBalanceChanged }: { onBalanceChanged?: () => void } = {}) {
  const [wallet, setWallet] = useState<WalletItem|null>(null);
  const [legacyRialWallet, setLegacyRialWallet] = useState<WalletItem|null>(null);
  const [config, setConfig] = useState<WalletConfig|null>(null);
  const [transactions, setTransactions] = useState<WalletTransaction[]>([]);
  const [cardTransfers, setCardTransfers] = useState<CardTransfer[]>([]);
  const [gatewayPayments, setGatewayPayments] = useState<GatewayPayment[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [method, setMethod] = useState<'gateway'|'card'>('gateway');
  const gatewaySubmitting = useRef(false);
  const gatewayRequestKey = useRef<string | null>(null);
  const [amount, setAmount] = useState('');
  const [bankCode, setBankCode] = useState('');
  const [senderCardLast4, setSenderCardLast4] = useState('');
  const [referenceNumber, setReferenceNumber] = useState('');
  const [transferredAt, setTransferredAt] = useState(() => {
    const now = new Date();
    return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0,16);
  });
  const [receiptReference, setReceiptReference] = useState('');

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const [walletData, configData, transactionData, topupData] = await Promise.all([
        coreRequest<{items:WalletItem[];legacyRialWallet?:WalletItem|null}>('/customer/wallet'),
        coreRequest<WalletConfig>('/customer/wallet/config'),
        coreRequest<WalletTransaction[]>('/customer/wallet/transactions?limit=100'),
        coreRequest<{cardTransfers:CardTransfer[];gatewayPayments:GatewayPayment[]}>('/customer/wallet/topups'),
      ]);
      const items = walletData.items || [];
      setWallet(items.find(item => item.currencyCode === 'IRR') || null);
      setLegacyRialWallet(walletData.legacyRialWallet || null);
      onBalanceChanged?.();
      setConfig(configData);
      setTransactions(Array.isArray(transactionData) ? transactionData : []);
      setCardTransfers(topupData.cardTransfers || []);
      setGatewayPayments(topupData.gatewayPayments || []);
      if (configData.gateway.enabled) setMethod('gateway');
      else if (configData.cardTransfer.enabled) setMethod('card');
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'دریافت اطلاعات کیف پول ناموفق بود.');
    } finally { setLoading(false); }
  }, [onBalanceChanged]);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const result = params.get('walletPayment');
    void load();
    if (result === 'success') setNotice('پرداخت درگاه تأیید شد و موجودی کیف پول افزایش یافت.');
    else if (result === 'failed') setError('پرداخت اینترنتی تکمیل نشد. در صورت کسر وجه، وضعیت را از تاریخچه پیگیری کنید.');
    else if (result === 'processing') setNotice('نتیجه پرداخت در حال بررسی است؛ چند لحظه بعد تاریخچه را تازه‌سازی کنید.');
  }, [load]);

  const parsedAmount = Number(amount);
  const amountValid = Number.isSafeInteger(parsedAmount) && Boolean(config) &&
    parsedAmount >= (config?.minimumAmountMinor || 1) && parsedAmount <= (config?.maximumAmountMinor || Number.MAX_SAFE_INTEGER);
  const allTopups = useMemo(() => [
    ...cardTransfers.map(item => ({ ...item, source: 'card' as const })),
    ...gatewayPayments.map(item => ({ ...item, source: 'gateway' as const })),
  ].sort((a,b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()), [cardTransfers,gatewayPayments]);

  const submitGateway = async () => {
    if (gatewaySubmitting.current) return;
    if (!amountValid) { setError('مبلغ شارژ را در محدوده مجاز وارد کنید.'); return; }
    gatewaySubmitting.current = true;
    setBusy(true); setError(''); setNotice('');
    try {
      const testMode = Boolean(config?.gateway.testMode);
      const requestKey = gatewayRequestKey.current
        || ((gatewayRequestKey.current = (testMode ? 'test-gateway:' : 'gateway:') + crypto.randomUUID()));
      const result = await coreRequest<{redirectUrl?:string;status:string}>(
        testMode ? '/customer/wallet/test-gateway' : '/customer/wallet/gateway',
        {
          method:'POST',
          body:JSON.stringify({ amountMinor:parsedAmount, requestKey }),
        },
      );
      if (!result.redirectUrl) throw new Error('نشانی درگاه دریافت نشد.');
      window.location.assign(result.redirectUrl);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ایجاد پرداخت اینترنتی ناموفق بود.');
      setBusy(false);
      gatewaySubmitting.current = false;
    }
  };

  const submitCardTransfer = async () => {
    if (!amountValid) { setError('مبلغ شارژ را در محدوده مجاز وارد کنید.'); return; }
    if (!config?.banks?.some(bank=>bank.code===bankCode)) {
      setError('لطفاً بانک مبدأ را از فهرست انتخاب کنید.'); return;
    }
    if (!/^\d{4}$/.test(senderCardLast4)) {
      setError('چهار رقم آخر کارت مبدأ را دقیقاً وارد کنید.'); return;
    }
    if (referenceNumber.trim().length < 4) {
      setError('شماره پیگیری انتقال باید حداقل ۴ نویسه داشته باشد.'); return;
    }
    setBusy(true); setError(''); setNotice('');
    try {
      await coreRequest('/customer/wallet/card-transfers', {
        method:'POST',
        body:JSON.stringify({
          amountMinor:parsedAmount, requestKey:'card-transfer:'+crypto.randomUUID(),
          bankCode, senderCardLast4, referenceNumber:referenceNumber.trim(),
          transferredAt:new Date(transferredAt).toISOString(), receiptReference:receiptReference.trim() || undefined,
        }),
      });
      setNotice('درخواست شارژ ثبت شد و پس از تطبیق توسط امور مالی به موجودی اضافه می‌شود.');
      setAmount(''); setBankCode(''); setSenderCardLast4(''); setReferenceNumber(''); setReceiptReference('');
      await load();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ثبت درخواست کارت‌به‌کارت ناموفق بود.');
    } finally { setBusy(false); }
  };

  const copy = async (value: string) => {
    try { await navigator.clipboard.writeText(value); setNotice('اطلاعات کپی شد.'); }
    catch { setError('کپی اطلاعات در این مرورگر در دسترس نیست.'); }
  };

  if (loading) return <div className="account-panel-loading"><LoaderCircle className="spin" size={20}/> در حال دریافت کیف پول...</div>;

  return (
    <section className="account-content-section customer-wallet-panel">
      <div className="account-content-heading">
        <div><small>مدیریت مالی</small><h2>کیف پول ریالی</h2><p>افزایش موجودی، مشاهده گردش حساب و پیگیری پرداخت‌ها</p></div>
        <button type="button" className="account-refresh-button" onClick={load} disabled={loading}><RefreshCw size={14}/> تازه‌سازی</button>
      </div>
      {error && <div className="account-panel-alert error">{error}</div>}
      {legacyRialWallet && <div className="account-panel-alert">مانده کیف پول شخصی پیشین: {money(legacyRialWallet.availableMinor)} ریال (رزروشده: {money(legacyRialWallet.reservedMinor)} ریال). این مانده جداگانه محفوظ است؛ برای انتقال حسابداری به کیف پول مشترک با پشتیبانی تماس بگیرید.</div>}
      {notice && <div className="account-wallet-notice"><CheckCircle2 size={16}/>{notice}</div>}
      {wallet ? (
        <div className="customer-wallet-balance">
          <div className="customer-wallet-balance-top"><span><Wallet size={18}/></span><small>موجودی قابل استفاده</small><bdi>IRR</bdi></div>
          <strong>{money(wallet.availableMinor)} <small>ریال</small></strong>
          <div className="customer-wallet-balance-foot"><span>موجودی رزروشده</span><b>{money(wallet.reservedMinor)} ریال</b></div>
        </div>
      ) : <div className="account-panel-alert error">کیف پول ریالی برای حساب شما در دسترس نیست.</div>}

      <section className="customer-wallet-fund-card">
        <header><div><b>افزایش موجودی</b><small>روش شارژ کیف پول را انتخاب کنید.</small></div><CreditCard size={20}/></header>
        <div className="customer-wallet-methods">
          <button type="button" className={method==='gateway'?'active':''} onClick={()=>setMethod('gateway')} disabled={!config?.gateway.enabled}>
            <CreditCard size={16}/> {config?.gateway.testMode ? 'درگاه آزمایشی' : 'درگاه اینترنتی'}
            {!config?.gateway.enabled && <small>غیرفعال</small>}
          </button>
          <button type="button" className={method==='card'?'active':''} onClick={()=>setMethod('card')} disabled={!config?.cardTransfer.enabled}>
            <ArrowDownLeft size={16}/> کارت‌به‌کارت
            {!config?.cardTransfer.enabled && <small>غیرفعال</small>}
          </button>
        </div>
        <label className="customer-wallet-field">
          <span>مبلغ شارژ (ریال)</span>
          <input type="text" dir="ltr" inputMode="numeric" autoComplete="off" value={amount ? money(Number(amount)) : ''} onChange={event=>{gatewayRequestKey.current=null;setAmount(normalizeDigits(event.target.value));}} placeholder="مثلاً ۵٬۰۰۰٬۰۰۰"/>
          <small>{config ? `حداقل ${money(config.minimumAmountMinor)} و حداکثر ${money(config.maximumAmountMinor)} ریال` : 'مبلغ را به ریال وارد کنید.'}</small>
          {parsedAmount > 0 && <small className="customer-wallet-toman-equivalent">معادل <b>{tomanMoney(parsedAmount / 10)}</b> تومان</small>}
        </label>
        {method==='gateway' ? (
          <div className="customer-wallet-fund-actions">
            <p>{config?.gateway.testMode ? 'این درگاه شبیه‌سازی‌شده است؛ پس از تأیید آزمایشی، شارژ کیف پول از سمت سرور ثبت می‌شود و هیچ وجه واقعی جابه‌جا نخواهد شد.' : 'پس از پرداخت موفق در درگاه، تأییدیه از سمت سرور دریافت و موجودی به‌صورت خودکار شارژ می‌شود.'}</p>
            <button type="button" onClick={submitGateway} disabled={busy || !config?.gateway.enabled || !amountValid}>
              {busy ? <LoaderCircle className="spin" size={16}/> : <ExternalLink size={16}/>} {config?.gateway.testMode ? 'ورود به درگاه آزمایشی' : 'انتقال به درگاه پرداخت'}
            </button>
          </div>
        ) : (
          <div className="customer-wallet-card-transfer">
            {config?.cardTransfer.enabled && <div className="customer-wallet-bank-destination">
              <small>واریز به حساب دهات</small>
              <b>{config.cardTransfer.accountHolder}</b>
              {config.cardTransfer.bankName && <span>{config.cardTransfer.bankName}</span>}
              <div><bdi>{config.cardTransfer.cardNumber}</bdi><button type="button" onClick={()=>copy(config.cardTransfer.cardNumber)}><Copy size={13}/> کپی</button></div>
              {config.cardTransfer.iban && <div><bdi>{config.cardTransfer.iban}</bdi><button type="button" onClick={()=>copy(config.cardTransfer.iban)}><Copy size={13}/> کپی شبا</button></div>}
            </div>}
            <div className="customer-wallet-transfer-form">
              <label><span>بانک مبدأ</span><select dir="rtl" aria-label="بانک مبدأ" value={bankCode} disabled={!config?.banks?.length} onChange={e=>setBankCode(e.target.value)}><option value="">{config?.banks?.length?'انتخاب بانک مبدأ':'فهرست بانک‌ها در دسترس نیست'}</option>{(config?.banks||[]).map(bank=><option key={bank.code} value={bank.code}>{bank.name}</option>)}</select></label>
              <label><span>چهار رقم آخر کارت مبدأ</span><input value={senderCardLast4} onChange={e=>setSenderCardLast4(e.target.value.replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d))).replace(/\D/g,'').slice(0,4))} inputMode="numeric" maxLength={4} placeholder="۱۲۳۴"/></label>
              <label><span>شماره پیگیری انتقال</span><input value={referenceNumber} onChange={e=>setReferenceNumber(e.target.value)} placeholder="شماره مرجع بانکی"/></label>
              <label><span>زمان انتقال</span><input type="datetime-local" value={transferredAt} onChange={e=>setTransferredAt(e.target.value)}/></label>
              <label className="wide"><span>شناسه رسید (اختیاری)</span><input value={receiptReference} onChange={e=>setReceiptReference(e.target.value)} placeholder="شماره رسید یا کد پیگیری"/></label>
            </div>
            <div className="customer-wallet-fund-actions">
              <p>اعتبار پس از بررسی شماره پیگیری و تطبیق واریز توسط امور مالی اضافه خواهد شد.</p>
              <button type="button" onClick={submitCardTransfer} disabled={busy || !config?.cardTransfer.enabled || !amountValid}>
                {busy ? <LoaderCircle className="spin" size={16}/> : <ArrowDownLeft size={16}/>} ثبت رسید برای بررسی
              </button>
            </div>
          </div>
        )}
        {!config?.gateway.enabled && !config?.cardTransfer.enabled && <div className="account-panel-alert error">روش‌های شارژ هنوز در تنظیمات سامانه فعال نشده‌اند.</div>}
      </section>

      <section className="customer-wallet-history">
        <header><div><b>تاریخچه شارژ و پرداخت</b><small>وضعیت درخواست‌های افزایش موجودی</small></div><Clock3 size={18}/></header>
        {allTopups.length ? allTopups.map(item => (
          <article key={item._id} className="customer-wallet-topup-row">
            <span className={item.status==='paid'||item.status==='approved'?'success':item.status==='rejected'||item.status==='failed'?'danger':'pending'}>
              {item.status==='paid'||item.status==='approved'?<CheckCircle2 size={17}/>:item.status==='rejected'||item.status==='failed'?<XCircle size={17}/>:<Clock3 size={17}/>}
            </span>
            <div><b>{item.source==='card'?'کارت‌به‌کارت':item.purpose==='cart_checkout'?'پرداخت سبد از درگاه':item.provider==='dehaat-test'?'درگاه آزمایشی دهات':'درگاه اینترنتی زرین‌پال'}</b><small>{dateTime(item.createdAt)} · {item.source==='gateway' && item.status==='pending' ? 'در انتظار پرداخت' : statusLabel[item.status] || item.status}</small>
              {item.source==='card' && <small>پیگیری: {item.referenceNumber} · کارت **** {item.senderCardLast4}</small>}
              {item.source==='gateway' && item.gatewayReference && <small>کد رهگیری درگاه: {item.gatewayReference}</small>}
              {item.source==='gateway' && item.failureMessage && <small>{item.failureMessage}</small>}
              {item.reviewNote && <small>توضیح بررسی: {item.reviewNote}</small>}
            </div>
            <strong>{money(item.amountMinor)} <small>ریال</small></strong>
          </article>
        )) : <div className="account-panel-empty"><History size={22}/><b>هنوز درخواست شارژی ثبت نشده است</b><span>درخواست‌های کارت‌به‌کارت و پرداخت‌های اینترنتی در این قسمت نمایش داده می‌شوند.</span></div>}
      </section>

      <section className="customer-wallet-history">
        <header><div><b>گردش حساب</b><small>تمام دریافت‌ها، پرداخت‌ها و رزروهای کیف پول</small></div><History size={18}/></header>
        {transactions.length ? transactions.map(item => (
          <article key={item._id} className="customer-wallet-transaction-row">
            <span className={item.direction==='credit'?'success':item.direction==='debit'?'danger':'pending'}>
              {item.direction==='credit'?<ArrowDownLeft size={17}/>:item.direction==='debit'?<ArrowUpRight size={17}/>:<Clock3 size={17}/>}
            </span>
            <div><b>{transactionLabel[item.transactionType] || item.description || item.transactionType}</b><small>{dateTime(item.occurredAt)}{item.referenceId ? ' · '+item.referenceId : ''}</small></div>
            <strong className={item.direction==='credit'?'positive':item.direction==='debit'?'negative':''}>{item.direction==='credit'?'+':item.direction==='debit'?'-':''}{money(item.amountMinor)} <small>ریال</small></strong>
          </article>
        )) : <div className="account-panel-empty"><History size={22}/><b>گردش مالی هنوز ثبت نشده است</b><span>پس از اولین شارژ یا پرداخت، ریز تراکنش‌ها در اینجا نمایش داده می‌شود.</span></div>}
      </section>
      <p className="customer-wallet-security"><ShieldCheck size={15}/> همه تراکنش‌ها در دفتر مالی مرکزی ثبت می‌شوند و تغییر مستقیم موجودی از سمت مرورگر امکان‌پذیر نیست.</p>
    </section>
  );
}
