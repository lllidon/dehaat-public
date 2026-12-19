import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AlertCircle, Check, CheckCircle2, Info, LoaderCircle, Package, RefreshCw, Settings2, Truck, X } from 'lucide-react';
import './shipping-rates.css';

const fields = {
  base: { label: 'مبلغ پایه هر فروشنده', unit: 'ریال' },
  km: { label: 'هر کیلومتر', unit: 'ریال' },
  kg: { label: 'هر کیلوگرم', unit: 'ریال' },
  cubicMeter: { label: 'هر متر مکعب', unit: 'ریال' },
  unit: { label: 'هر واحد پایه کالا', unit: 'ریال' },
  roadPercent: { label: 'ضریب مسیر', unit: '٪' },
  coldPercent: { label: 'افزایش برای بار یخچالی', unit: '٪' },
  fragilePercent: { label: 'افزایش برای بار شکستنی', unit: '٪' },
};
type Key = keyof typeof fields;
type Values = Record<Key, string>;
const keys = Object.keys(fields) as Key[];
const billableKeys: Key[] = ['base', 'km', 'kg', 'cubicMeter', 'unit'];
const apiBase = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const url = apiBase + '/panel/shipping-policy';
const logisticsRequestsUrl = apiBase + '/panel/logistics/requests';
type FreightRequest = {
  _id: string; orderCode: string; customerFreightMinor?: number; customerFreightKarsas?: number;
  currencyCode?: string; status: string; deliveryMethod?: string;
};
const methods: Record<string, string> = {
  platform_express: 'فوری', platform_shared: 'اشتراکی',
  platform_weekly: 'هفتگی', customer_pickup: 'حضوری',
};

function toValues(rates: Record<Key, number>): Values {
  return Object.fromEntries(keys.map(key => [key, String(rates[key])])) as Values;
}

function fareLabel(request: FreightRequest) {
  if (Number.isSafeInteger(request.customerFreightMinor)) {
    return Number(request.customerFreightMinor).toLocaleString('fa-IR') + ' ریال';
  }
  if (Number.isSafeInteger(request.customerFreightKarsas)) {
    return Number(request.customerFreightKarsas).toLocaleString('fa-IR') + ' کارسا';
  }
  return 'ثبت نشده';
}

export default function ShippingRates({ token }: { token: string }) {
  const [values, setValues] = useState<Values>();
  const [draft, setDraft] = useState<Values>();
  const [configured, setConfigured] = useState(false);
  const [policyError, setPolicyError] = useState(false);
  const [policyReload, setPolicyReload] = useState(0);
  const [saveError, setSaveError] = useState('');
  const [notice, setNotice] = useState('');
  const [requests, setRequests] = useState<FreightRequest[]>();
  const [requestsError, setRequestsError] = useState(false);
  const [requestsReload, setRequestsReload] = useState(0);
  const [saving, setSaving] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setValues(undefined);
    setPolicyError(false);
    setNotice('');
    fetch(url, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const { rates, configured: isConfigured } = await response.json();
        if (!controller.signal.aborted) {
          setValues(toValues(rates));
          setConfigured(Boolean(isConfigured));
        }
      }).catch(() => { if (!controller.signal.aborted) setPolicyError(true); });
    return () => controller.abort();
  }, [token, policyReload]);

  useEffect(() => {
    const controller = new AbortController();
    setRequests(undefined);
    setRequestsError(false);
    fetch(logisticsRequestsUrl, { headers: { Authorization: 'Bearer ' + token }, cache: 'no-store', signal: controller.signal })
      .then(async response => {
        if (!response.ok) throw new Error();
        const rows = await response.json();
        if (!Array.isArray(rows)) throw new Error();
        if (!controller.signal.aborted) setRequests(rows);
      }).catch(() => { if (!controller.signal.aborted) setRequestsError(true); });
    return () => controller.abort();
  }, [token, requestsReload]);

  const openSettings = () => {
    if (!values || !dialog.current || dialog.current.open) return;
    setDraft({ ...values });
    setSaveError('');
    dialog.current.showModal();
  };
  const closeSettings = () => {
    if (!saving) dialog.current?.close();
  };
  const validDraft = !!draft && keys.every(key => {
    const n = Number(draft[key]);
    return draft[key].trim() !== '' && Number.isSafeInteger(n) &&
      n >= (key === 'roadPercent' ? 100 : 0) && n <= (key.endsWith('Percent') ? 1000 : 1e10);
  }) && billableKeys.some(key => Number(draft[key]) > 0);

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!draft || saving || !validDraft) return;
    setSaving(true);
    setSaveError('');
    try {
      const response = await fetch(url, {
        method: 'PUT',
        headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
        body: JSON.stringify(Object.fromEntries(keys.map(key => [key, Number(draft[key])]))),
      });
      const payload = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(Array.isArray(payload.message) ? payload.message.join(' ') :
        (payload.message || 'ذخیره انجام نشد. مقادیر را بررسی کنید.'));
      if (!payload.rates || payload.configured !== true) throw new Error('فعال‌سازی تعرفه در هسته تأیید نشد. دوباره تلاش کنید.');
      setValues(toValues(payload.rates));
      setConfigured(true);
      setNotice('تعرفه با موفقیت ذخیره و فعال شد.');
      dialog.current?.close();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'ارتباط با هسته برقرار نشد.');
    } finally { setSaving(false); }
  };

  const renderField = (key: Key) => draft && (
    <label key={key} className="shipping-rate-field">
      <span>{fields[key].label}</span>
      <div className="shipping-rate-input">
        <input required type="number" step={1} min={key === 'roadPercent' ? 100 : 0}
          max={key.endsWith('Percent') ? 1000 : 1e10} value={draft[key]}
          onChange={event => {
            setDraft({ ...draft, [key]: event.target.value });
            setSaveError('');
          }} inputMode="numeric" dir="ltr" aria-label={fields[key].label + " (" + fields[key].unit + ")"} />
        <span aria-hidden="true">{fields[key].unit}</span>
      </div>
    </label>
  );

  const statusLabel = policyError ? 'خطا در دریافت تعرفه' : !values ? 'در حال دریافت' :
    configured ? 'تعرفه فعال' : 'تعرفه تنظیم نشده';
  const statusClass = policyError ? 'error' : !values ? 'neutral' : configured ? 'active' : 'warning';
  const StatusIcon = policyError ? AlertCircle : !values ? LoaderCircle : configured ? CheckCircle2 : AlertCircle;

  return (
    <section className="content shipping-rates" dir="rtl" aria-label="تعرفه ارسال سفارش مشتری">
      <div className="card shipping-policy-card">
        <div className="shipping-policy-main">
          <div className="shipping-icon"><Truck size={23} aria-hidden="true" /></div>
          <div className="shipping-policy-copy">
            <div className="shipping-policy-title">
              <h2>تعرفه ارسال مشتری</h2>
              <span className={'shipping-status ' + statusClass} role="status"><StatusIcon size={14} />{statusLabel}</span>
            </div>
            <p>{policyError ? 'ارتباط با هسته برقرار نشد.' : !values ? 'در حال دریافت تنظیمات از هسته…' :
              configured ? 'مبنای محاسبه کرایه ارسال فوری و اشتراکی.' :
              'برای فعال شدن ارسال پولی، تعرفه را تنظیم کنید.'}</p>
          </div>
        </div>
        {policyError ? <button className="outline shipping-action" type="button" onClick={() => setPolicyReload(x => x + 1)}>
          <RefreshCw size={16} /> تلاش مجدد
        </button> : <button className="outline shipping-action" type="button" onClick={openSettings} disabled={!values}
          aria-haspopup="dialog"><Settings2 size={18} /> تنظیمات تعرفه</button>}
      </div>
      {notice && <div className="shipping-notice" role="status"><CheckCircle2 size={17} />{notice}
        <button type="button" onClick={() => setNotice('')} aria-label="بستن پیام"><X size={15} /></button>
      </div>}

      <section className="card shipping-requests">
        <header className="shipping-table-header">
          <div>
            <h3>کرایه درخواست‌های حمل</h3>
            <p>مبلغ ثبت‌شده برای مشتری در هسته</p>
          </div>
          <div className="shipping-table-actions">
            {requests && <span>{requests.length.toLocaleString('fa-IR')} درخواست</span>}
            <button type="button" className="outline shipping-refresh" aria-label="به‌روزرسانی درخواست‌های حمل"
              title="به‌روزرسانی" disabled={!requests && !requestsError} onClick={() => setRequestsReload(x => x + 1)}><RefreshCw size={16} /></button>
          </div>
        </header>
        {requestsError ? <div className="shipping-empty"><AlertCircle size={25} /><b>دریافت درخواست‌ها ناموفق بود.</b>
          <button type="button" className="outline" onClick={() => setRequestsReload(x => x + 1)}>تلاش مجدد</button>
        </div> : !requests ? <div className="shipping-empty" role="status"><LoaderCircle className="shipping-spin" size={25} />در حال دریافت درخواست‌ها…</div>
          : requests.length === 0 ? <div className="shipping-empty"><Package size={28} /><b>هنوز درخواست حملی ثبت نشده است.</b></div>
          : <div className="table-scroll"><table>
            <thead><tr>{['کد سفارش', 'روش ارسال', 'کرایه مشتری', 'وضعیت درخواست'].map(label => <th key={label} scope="col">{label}</th>)}</tr></thead>
            <tbody>{requests.map(request => <tr key={request._id}>
              <td><b dir="ltr">{request.orderCode}</b></td>
              <td>{request.deliveryMethod ? methods[request.deliveryMethod] || request.deliveryMethod : '—'}</td>
              <td className="shipping-fare">{fareLabel(request)}</td>
              <td><span className="shipping-request-status">{request.status}</span></td>
            </tr>)}</tbody>
          </table></div>}
      </section>

      <dialog ref={dialog} className="shipping-dialog" aria-labelledby="shipping-dialog-title" dir="rtl"
        onCancel={event => { if (saving) event.preventDefault(); }}>
        <form className="shipping-dialog-form" onSubmit={save}>
          <header className="shipping-dialog-header">
            <div className="shipping-icon"><Settings2 size={23} aria-hidden="true" /></div>
            <div>
              <h2 id="shipping-dialog-title">تنظیمات تعرفه ارسال</h2>
              <p>نرخ‌های محاسبه کرایه سفارش مشتری</p>
            </div>
            <button className="shipping-close" type="button" aria-label="بستن تنظیمات" onClick={closeSettings} disabled={saving} autoFocus><X size={20} /></button>
          </header>
          {draft && <div className="shipping-dialog-body">
            <div className="shipping-help"><Info size={18} /><p>برای حذف اثر هر عامل هزینه، نرخ آن را صفر وارد کنید. نرخ مثبت وزن یا حجم نیازمند ثبت مشخصات کامل کالا است.</p></div>
            <fieldset disabled={saving} className="shipping-fieldset">
              <legend>نرخ‌های پایه و مسافت</legend>
              <div className="shipping-grid">{(['base', 'km', 'roadPercent'] as Key[]).map(renderField)}</div>
              <small>ضریب مسیر ۱۰۰٪ به معنای فاصله مستقیم است.</small>
            </fieldset>
            <fieldset disabled={saving} className="shipping-fieldset">
              <legend>مشخصات بار</legend>
              <div className="shipping-grid">{(['kg', 'cubicMeter', 'unit'] as Key[]).map(renderField)}</div>
            </fieldset>
            <fieldset disabled={saving} className="shipping-fieldset">
              <legend>افزایش نرخ بار خاص</legend>
              <div className="shipping-grid shipping-grid-two">{(['coldPercent', 'fragilePercent'] as Key[]).map(renderField)}</div>
            </fieldset>
            <div className="shipping-delivery-summary">
              <div><b>فوری</b><span>نرخ کامل</span></div>
              <div><b>اشتراکی</b><span>یک‌سوم فوری</span></div>
              <div><b>هفتگی و حضوری</b><span>رایگان</span></div>
            </div>
            {saveError && <p className="shipping-form-error" role="alert"><AlertCircle size={16} />{saveError}</p>}
          </div>}
          <footer className="shipping-dialog-footer">
            <span className="shipping-footer-hint">{draft && !billableKeys.some(key => Number(draft[key]) > 0) ?
              'حداقل یکی از نرخ‌های ریالی باید بیشتر از صفر باشد.' : draft && !validDraft ?
              'مقادیر را در محدوده مجاز وارد کنید.' : 'تغییرات پس از ذخیره در هسته اعمال می‌شوند.'}</span>
            <div>
              <button type="button" className="outline" disabled={saving} onClick={closeSettings}>انصراف</button>
              <button type="submit" className="primary" disabled={saving || !validDraft}>
                {saving ? <LoaderCircle className="shipping-spin" size={17} /> : <Check size={17} />}
                {saving ? 'در حال ذخیره…' : 'ذخیره تعرفه'}
              </button>
            </div>
          </footer>
        </form>
      </dialog>
    </section>
  );
}
