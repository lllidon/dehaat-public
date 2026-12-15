import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { AlertCircle, Download, Eye, MapPin, Pencil, Plus, RefreshCw, Search, Trash2, Users, X, Star } from 'lucide-react';
import type { AuthSession } from './auth';
import type { Language } from './i18n';
import AddressMapPicker, { type GeoPoint } from './AddressMapPicker';

type Customer = {
  id: string; firstName: string; lastName: string; mobile: string; nationalId?: string;
  email?: string | null; organization?: string; province?: string; provinceCode?: string;
  city?: string; cityCode?: string; address?: string; postalCode?: string;
  isCollaborator?: boolean; nature?: 'producer' | 'business' | 'logistics' | 'platform' | 'customer';
  collaboratorOrganizationName?: string | null;
  collaboratorOrganizations?: Array<{ id: string; name: string; code?: string; type: string; roles: string[] }>;
  notes?: string; status: 'active' | 'inactive' | 'archived'; createdAt: string; updatedAt: string;
};
type Page = { items: Customer[]; page: number; limit: number; total: number; totalPages: number };
type Editor = { mode: 'create' | 'edit' | 'view' | 'archive'; customer?: Customer } | null;
type Draft = Omit<Partial<Customer>, 'status'> & { status: 'active' | 'inactive' };
type Option = { code: string; name: string; provinceCode?: string; latitude?: number; longitude?: number };
type ZoneOption = { _id: string; code?: string; name: string; provinceName?: string; isActive?: boolean };
type BranchOption = { _id: string; zoneId: string; code?: string; name: string; cityCode?: string; cityName?: string; isActive?: boolean };
type Address = {
  _id?: string; id?: string; localKey: string; title: string; type: string;
  provinceCode: string; cityCode: string; province: string; city: string;
  fullAddress: string; postalCode: string; isDefault: boolean; location?: GeoPoint; _deleted?: boolean;
};
const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/+$/, '');
const emptyDraft: Draft = { firstName: '', lastName: '', mobile: '', nationalId: '', email: '', organization: '', notes: '', status: 'active' };
const faStatus: Record<string,string> = { active: 'فعال', inactive: 'غیرفعال', archived: 'بایگانی‌شده' };
const addressTypes: Record<string,[string,string]> = {
  home: ['خانه','Home'], work: ['محل کار','Work'], farm: ['مزرعه','Farm'], garden: ['باغ','Garden'],
  warehouse: ['انبار','Warehouse'], shop: ['فروشگاه','Shop'], factory: ['کارخانه','Factory'], other: ['سایر','Other']
};
const date = (value?: string) => value ? new Date(value).toLocaleDateString('fa-IR') : '—';
const tr = (language: Language, fa: string, en: string) => language === 'fa' ? fa : en;
const digits = (value: string) => value.replace(/[۰-۹]/g, d => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g, d => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
const mobileValue = (value: string) => digits(value).replace(/[\s()-]/g, '');
const isIranMobile = (value: string) => /^09\d{9}$/.test(mobileValue(value));
const isValidNationalId = (value: string) => {
  const id = digits(value).replace(/\s/g, '');
  if (!id) return true;
  if (!/^\d{10}$/.test(id) || /^(\d)\1{9}$/.test(id)) return false;
  const sum = id.slice(0, 9).split('').reduce((total, digit, index) => total + Number(digit) * (10 - index), 0);
  const remainder = sum % 11;
  return (remainder < 2 ? remainder : 11 - remainder) === Number(id[9]);
};
const newAddress = (isDefault = false): Address => ({
  localKey: 'new-' + Math.random().toString(36).slice(2), title: '', type: 'home',
  provinceCode: '', cityCode: '', province: '', city: '', fullAddress: '', postalCode: '', isDefault
});
const addressId = (address: Address) => String(address._id || address.id || '');
const dateAddress = (a: Address) => ({
  title: a.title, type: a.type, provinceCode: a.provinceCode, cityCode: a.cityCode,
  province: a.province, city: a.city, fullAddress: a.fullAddress, postalCode: a.postalCode,
  isDefault: a.isDefault, location: a.location
});

const isValidGeoPoint = (location?: GeoPoint) => Boolean(location && location.type === 'Point' && Array.isArray(location.coordinates) && location.coordinates.length === 2 && Number.isFinite(location.coordinates[0]) && Number.isFinite(location.coordinates[1]) && Math.abs(location.coordinates[0]) <= 180 && Math.abs(location.coordinates[1]) <= 90);

async function request(path: string, token: string, init: RequestInit = {}) {
  const response = await fetch(API_BASE + path, { ...init, headers: { Accept: 'application/json', 'Content-Type': 'application/json', Authorization: 'Bearer ' + token, ...init.headers } });
  const payload = await response.json().catch(() => null);
  if (!response.ok) {
    const message = Array.isArray(payload?.message) ? payload.message.join('، ') : payload?.message || payload?.error || ('HTTP ' + response.status);
    throw new Error(String(message));
  }
  return payload;
}

export default function CustomerManagement({ session, language }: { session: AuthSession; language: Language }) {
  const [page, PageState] = useState<Page>({ items: [], page: 1, limit: 20, total: 0, totalPages: 0 });
  const [query, Query] = useState('');
  const [status, Status] = useState('');
  const [pageNo, PageNo] = useState(1);
  const [reload, Reload] = useState(0);
  const [loading, Loading] = useState(false);
  const [saving, Saving] = useState(false);
  const [error, ErrorText] = useState('');
  const [notice, Notice] = useState('');
  const [editor, Editor] = useState<Editor>(null);
  const [draft, Draft] = useState<Draft>(emptyDraft);
  const [provinces, Provinces] = useState<Option[]>([]);
  const [cities, Cities] = useState<Record<string, Option[]>>({});
  const [zones, Zones] = useState<ZoneOption[]>([]);
  const [branches, Branches] = useState<BranchOption[]>([]);
  const [zoneFilter, ZoneFilter] = useState('');
  const [branchFilter, BranchFilter] = useState('');
  const [addresses, Addresses] = useState<Address[]>([]);
  const [addressLoading, AddressLoading] = useState(false);
  const isAllowed = session.user.roles?.some(role => ['platform_admin', 'customer_manager', 'zone_manager', 'branch_manager', 'branch_staff'].includes(role)) === true;
  const isGlobalCustomerManager = session.user.roles?.some(role => ['platform_admin','customer_manager'].includes(role)) === true;
  const hasPermission = (permission:string) => isGlobalCustomerManager || session.user.assignments?.some(assignment => assignment.permissions.includes(permission)) === true;
  const canCreateCustomer = hasPermission('customer.create');
  const canUpdateCustomer = hasPermission('customer.update');
  const canArchiveCustomer = hasPermission('customer.archive');
  const canManageAddresses = hasPermission('customer.address.create') || hasPermission('customer.address.update');
  const tx = (fa: string, en: string) => tr(language, fa, en);

  useEffect(() => {
    let alive = true;
    request('/panel/structure/zones', session.accessToken)
      .then(result => { if (alive) Zones(Array.isArray(result) ? result : []); })
      .catch(e => { if (alive) ErrorText(e instanceof Error ? e.message : tx('دریافت زون‌ها ناموفق بود.','Could not load zones.')); });
    return () => { alive = false; };
  }, [session.accessToken]);

  useEffect(() => {
    let alive = true;
    Branches([]);
    if (!zoneFilter) return () => { alive = false; };
    request('/panel/structure/zones/' + encodeURIComponent(zoneFilter) + '/branches', session.accessToken)
      .then(result => { if (alive) Branches(Array.isArray(result) ? result : []); })
      .catch(e => { if (alive) ErrorText(e instanceof Error ? e.message : tx('دریافت شعب ناموفق بود.','Could not load branches.')); });
    return () => { alive = false; };
  }, [zoneFilter, session.accessToken]);


  const loadCities = useCallback(async (provinceCode: string) => {
    if (!provinceCode || cities[provinceCode]) return;
    try {
      const result = await request('/geography/provinces/' + encodeURIComponent(provinceCode) + '/cities', session.accessToken);
      Cities(old => ({ ...old, [provinceCode]: Array.isArray(result) ? result : [] }));
    } catch (e) { ErrorText(e instanceof Error ? e.message : tx('دریافت شهرها ناموفق بود.','Could not load cities.')); }
  }, [session.accessToken, cities, language]);

  useEffect(() => {
    let alive = true;
    request('/geography/provinces', session.accessToken)
      .then(result => { if (alive) Provinces(Array.isArray(result) ? result : []); })
      .catch(e => { if (alive) ErrorText(e instanceof Error ? e.message : tx('دریافت استان‌ها ناموفق بود.','Could not load provinces.')); });
    return () => { alive = false; };
  }, [session.accessToken, language]);

  const load = useCallback(async () => {
    if (!isAllowed) return;
    Loading(true); ErrorText('');
    try {
      const params = new URLSearchParams({ page: String(pageNo), limit: '20' });
      if (query.trim()) params.set('search', query.trim());
      if (status) params.set('status', status);
      if (zoneFilter) params.set('zoneId', zoneFilter);
      if (branchFilter) params.set('branchId', branchFilter);
      const result = await request('/panel/customer?' + params.toString(), session.accessToken);
      PageState({ items: Array.isArray(result?.items) ? result.items : [], page: Number(result?.page || pageNo), limit: Number(result?.limit || 20), total: Number(result?.total || 0), totalPages: Number(result?.totalPages || 0) });
    } catch (e) { ErrorText(e instanceof Error ? e.message : tx('دریافت مشتریان ناموفق بود.','Could not load customers.')); }
    finally { Loading(false); }
  }, [isAllowed, pageNo, query, status, zoneFilter, branchFilter, session.accessToken, reload, language]);
  useEffect(() => { void load(); }, [load]);

  const open = async (mode: NonNullable<Editor>['mode'], customer?: Customer) => {
    Editor({ mode, customer });
    Draft(customer ? { ...customer, mobile: customer.mobile?.startsWith('+98') ? '0' + customer.mobile.slice(3) : customer.mobile, status: customer.status === 'inactive' ? 'inactive' : 'active' } : { ...emptyDraft });
    ErrorText(''); Notice('');
    if (!customer || mode === 'archive') {
      Addresses(mode === 'archive' ? [] : [newAddress(true)]);
      return;
    }
    AddressLoading(true);
    try {
      const result = await request('/panel/customers/' + customer.id + '/addresses', session.accessToken);
      const loaded: Address[] = (Array.isArray(result) ? result : []).map((a: any, index: number) => ({
        ...a, _id: String(a._id || a.id || ''), localKey: String(a._id || a.id || 'address-' + index),
        provinceCode: a.provinceCode || customer.provinceCode || '',
        cityCode: a.cityCode || customer.cityCode || ''
      }));
      if (!loaded.length) loaded.push({ ...newAddress(true), provinceCode: customer.provinceCode || '', cityCode: customer.cityCode || '', province: customer.province || '', city: customer.city || '', fullAddress: customer.address || '', postalCode: customer.postalCode || '' });
      else if (!loaded.some(a => a.isDefault)) loaded[0].isDefault = true;
      Addresses(loaded);
      for (const code of [...new Set(loaded.map(a => a.provinceCode).filter(Boolean))]) void loadCities(code);
    } catch (e) {
      Addresses([newAddress(true)]);
      ErrorText(e instanceof Error ? e.message : tx('دریافت نشانی‌ها ناموفق بود.','Could not load customer addresses.'));
    } finally { AddressLoading(false); }
  };

  const updateAddress = (localKey: string, changes: Partial<Address>) => {
    Addresses(old => old.map(a => a.localKey === localKey ? { ...a, ...changes } : a));
  };
  const setDefaultAddress = (localKey: string) => {
    Addresses(old => old.map(a => ({ ...a, isDefault: a.localKey === localKey })));
  };
  const addAddress = () => Addresses(old => [...old, newAddress(old.filter(a => !a._deleted).length === 0)]);
  const removeAddress = (localKey: string) => {
    Addresses(old => {
      const target = old.find(a => a.localKey === localKey);
      let next = old.map(a => a.localKey === localKey ? { ...a, _deleted: true, isDefault: false } : a);
      const visible = next.filter(a => !a._deleted);
      if (target?.isDefault && visible.length) next = next.map(a => a.localKey === visible[0].localKey ? { ...a, isDefault: true } : a);
      return next;
    });
  };

  const saveAddresses = async (customerId: string) => {
    const removed = addresses.filter(a => a._deleted && addressId(a));
    for (const address of removed) {
      await request('/panel/customers/' + customerId + '/addresses/' + addressId(address), session.accessToken, { method: 'DELETE' });
      Addresses(old => old.filter(item => item.localKey !== address.localKey));
    }
    const active = addresses.filter(a => !a._deleted);
    const ordered = [...active.filter(a => !a.isDefault), ...active.filter(a => a.isDefault)];
    for (const address of ordered) {
      const body = dateAddress(address);
      if (addressId(address)) {
        await request('/panel/customers/' + customerId + '/addresses/' + addressId(address), session.accessToken, { method: 'PATCH', body: JSON.stringify(body) });
      } else {
        const created = await request('/panel/customers/' + customerId + '/addresses', session.accessToken, { method: 'POST', body: JSON.stringify(body) });
        const createdId = String(created?._id || created?.id || '');
        if (createdId) Addresses(old => old.map(item => item.localKey === address.localKey ? { ...item, _id: createdId } : item));
      }
    }
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault(); if (!editor) return;
    Saving(true); ErrorText('');
    const activeAddresses = addresses.filter(a => !a._deleted);
    if (editor.mode !== 'archive') {
      if (!isIranMobile(draft.mobile || '')) { ErrorText(tx('شماره همراه باید با ۰۹ شروع شود و ۱۱ رقم داشته باشد.','Enter a valid Iranian mobile number starting with 09 (11 digits).')); Saving(false); return; }
      if (!isValidNationalId(draft.nationalId || '')) { ErrorText(tx('کد ملی معتبر نیست.','National ID checksum is invalid.')); Saving(false); return; }
      if (!activeAddresses.length) { ErrorText(tx('حداقل یک نشانی باید ثبت شود.','At least one address is required.')); Saving(false); return; }
      if (activeAddresses.some(a => !a.title.trim() || !a.provinceCode || !a.cityCode || !a.fullAddress.trim())) { ErrorText(tx('عنوان، استان، شهر و نشانی هر آدرس الزامی است.','Address title, province, city and full address are required.')); Saving(false); return; }
      if (activeAddresses.some(a => !isValidGeoPoint(a.location))) { ErrorText(tx('برای هر نشانی، انتخاب نقطه روی نقشه الزامی است.','Select a point on the map for every address.')); Saving(false); return; }
      if (activeAddresses.filter(a => a.isDefault).length !== 1) { ErrorText(tx('دقیقاً یک آدرس باید پیش‌فرض باشد.','Exactly one address must be the default.')); Saving(false); return; }
    }
    const defaultAddress = activeAddresses.find(a => a.isDefault);
    const body: Record<string, any> = {
      firstName: String(draft.firstName || '').trim(), lastName: String(draft.lastName || '').trim(),
      mobile: mobileValue(draft.mobile || ''), nationalId: digits(draft.nationalId || '') || undefined,
      email: draft.email || undefined, organization: draft.organization || undefined,
      notes: draft.notes || undefined,
      ...(defaultAddress ? {
        provinceCode: defaultAddress.provinceCode, cityCode: defaultAddress.cityCode,
        province: defaultAddress.province, city: defaultAddress.city,
        address: defaultAddress.fullAddress, postalCode: defaultAddress.postalCode || undefined
      } : {})
    };
    try {
      if (editor.mode === 'create') {
        const created = await request('/panel/customer', session.accessToken, { method: 'POST', body: JSON.stringify(body) });
        const customerId = String(created?.id || created?._id || '');
        if (!customerId) throw new Error(tx('مشتری ایجاد شد اما شناسه آن از هسته دریافت نشد.','Customer was created but Core did not return its identifier.'));
        Editor({ mode: 'edit', customer: { ...body, ...created, id: customerId, status: created.status || 'active' } as Customer });
        await saveAddresses(customerId);
      } else if (editor.mode === 'edit' && editor.customer) {
        await request('/panel/customer/' + editor.customer.id, session.accessToken, { method: 'PATCH', body: JSON.stringify(body) });
        await saveAddresses(editor.customer.id);
      } else if (editor.mode === 'archive' && editor.customer) {
        await request('/panel/customer/' + editor.customer.id, session.accessToken, { method: 'DELETE' });
      }
      Editor(null); Notice(tx(editor.mode === 'archive' ? 'مشتری بایگانی شد.' : 'اطلاعات مشتری ذخیره شد.', editor.mode === 'archive' ? 'Customer archived.' : 'Customer saved.'));
      Reload(x => x + 1);
    } catch (e) {
      ErrorText(e instanceof Error ? e.message : tx('عملیات انجام نشد.','Operation failed.'));
    } finally { Saving(false); }
  };

  const rows = page.items;
  const exportCsv = () => {
    const columns = ['firstName','lastName','mobile','nationalId','email','organization','nature','isCollaborator','collaboratorOrganizationName','province','city','address','status','createdAt'];
    const csv = [columns.join(','), ...rows.map(customer => columns.map(key => JSON.stringify(String((customer as any)[key] ?? ''))).join(','))].join('\n');
    const url = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a'); anchor.href = url; anchor.download = 'dehaat-customers.csv'; anchor.click(); URL.revokeObjectURL(url);
  };
  const stats = useMemo(() => ({ active: rows.filter(x => x.status === 'active').length, inactive: rows.filter(x => x.status === 'inactive').length }), [rows]);

  if (!isAllowed) return <div className="content"><section className="card iam-denied"><AlertCircle size={30}/><h2>{tx('دسترسی مجاز نیست','Access denied')}</h2><p>{tx('برای مشاهده اطلاعات مشتریان، نقش مدیر کل یا مدیر مشتریان لازم است.','Platform administrator or customer manager role is required.')}</p></section></div>;

  return <div className="content list-page">
    <div className="crumb">{tx('خانه','Home')} ‹ {tx('مدیریت پلتفرم','Platform management')} ‹ <b>{tx('مشتریان','Customers')}</b></div>
    <div className="page-title"><div><small>{tx('مدیریت و پایش','Management')}</small><h1>{tx('مدیریت مشتریان','Customer management')}</h1><p>{tx('ایجاد، جستجو، ویرایش و بایگانی پروفایل مشتریان بر اساس اطلاعات هسته مرکزی.','Create, search, update and archive customer profiles using Core records.')}</p></div><span className="iam-admin-chip"><Users size={15}/>{tx('اتصال زنده به هسته','Connected to Core')}</span></div>
    <div className="customer-scope-filters">
      <label><span>{tx('زون','Zone')}</span><select value={zoneFilter} onChange={event=>{ZoneFilter(event.target.value);BranchFilter('');PageNo(1);}}><option value="">{tx('همه زون‌های مجاز','All accessible zones')}</option>{zones.filter(zone=>zone.isActive!==false).map(zone=><option key={zone._id} value={zone._id}>{zone.name}{zone.provinceName?' · '+zone.provinceName:''}</option>)}</select></label>
      <label><span>{tx('شعبه (بر اساس سفارشات تخصیص‌یافته)','Branch (by assigned orders)')}</span><select value={branchFilter} disabled={!zoneFilter} onChange={event=>{BranchFilter(event.target.value);PageNo(1);}}><option value="">{tx('همه شعب زون','All branches in zone')}</option>{branches.filter(branch=>branch.isActive!==false).map(branch=><option key={branch._id} value={branch._id}>{branch.name}{branch.cityName?' · '+branch.cityName:''}</option>)}</select></label>
      {(zoneFilter||branchFilter)&&<button type="button" className="customer-filter-reset" onClick={()=>{ZoneFilter('');BranchFilter('');PageNo(1);}}>{tx('حذف فیلترها','Clear filters')}</button>}
    </div>
    <div className="metrics customer-metrics">
      <article className="metric"><div className="metric-head"><span className="metric-icon blue"><Users size={17}/></span><b>{tx('کل مشتریان','Customers')}</b></div><div className="metric-foot"><div><strong>{page.total.toLocaleString('fa-IR')}</strong><small>{tx('نتیجه مطابق فیلترها','Matching records')}</small></div></div></article>
      <article className="metric"><div className="metric-head"><span className="metric-icon green"><Users size={17}/></span><b>{tx('مشتریان فعال این صفحه','Active on this page')}</b></div><div className="metric-foot"><div><strong>{stats.active.toLocaleString('fa-IR')}</strong><small>{tx('وضعیت فعال','Active status')}</small></div></div></article>
      <article className="metric"><div className="metric-head"><span className="metric-icon orange"><Users size={17}/></span><b>{tx('مشتریان غیرفعال این صفحه','Inactive on this page')}</b></div><div className="metric-foot"><div><strong>{stats.inactive.toLocaleString('fa-IR')}</strong><small>{tx('وضعیت غیرفعال','Inactive status')}</small></div></div></article>
    </div>
    <section className="card iam-panel customer-panel">
      <div className="iam-toolbar customer-toolbar-compact"><div className="iam-toolbar-actions">
        <label className="iam-search"><Search size={16}/><input value={query} onChange={e=>{Query(e.target.value);PageNo(1)}} placeholder={tx('نام، موبایل، کد ملی، ایمیل یا شهر','Name, mobile, national ID, email or city')}/></label>
        <select className="customer-status-filter" value={status} onChange={e=>{Status(e.target.value);PageNo(1)}}><option value="">{tx('همه وضعیت‌ها','All statuses')}</option><option value="active">{tx('فعال','Active')}</option><option value="inactive">{tx('غیرفعال','Inactive')}</option></select>
        <button className="iam-icon-button" onClick={exportCsv} title={tx('خروجی CSV صفحه جاری','Export current page')}><Download size={17}/></button>
        <button className="iam-icon-button" onClick={()=>Reload(x=>x+1)} title={tx('بازخوانی','Refresh')}><RefreshCw size={17}/></button>
        {canCreateCustomer&&<button className="primary" onClick={()=>void open('create')}><Plus size={16}/>{tx('افزودن مشتری','Add customer')}</button>}
      </div></div>
      {error && !editor && <div className="iam-alert error"><AlertCircle size={16}/><span>{error}</span><button onClick={()=>Reload(x=>x+1)}><RefreshCw size={14}/>{tx('تلاش مجدد','Retry')}</button></div>}
      {notice && <div className="iam-alert success">{notice}</div>}
      <div className="iam-table-wrap customer-table-wrap"><table className="iam-table customer-table"><thead><tr><th>{tx('مشتری','Customer')}</th><th className="customer-address-col">{tx('آدرس','Address')}</th><th className="customer-national-col">{tx('کد ملی','National ID')}</th><th className="customer-status-col">{tx('وضعیت','Status')}</th><th className="customer-actions-col">{tx('عملیات','Actions')}</th></tr></thead><tbody>
        {rows.map(customer=><tr key={customer.id}><td><div className="iam-person customer-person"><i>{customer.firstName?.slice(0,1)||'؟'}</i><div className="customer-person-details"><b>{customer.firstName} {customer.lastName}</b><small className={'customer-nature '+(customer.isCollaborator?'partner':'regular')}>{customer.isCollaborator ? customer.nature === 'producer' ? tx('همکار · تولیدکننده','Partner · Producer') : customer.nature === 'business' ? tx('همکار · کسب‌وکار','Partner · Business') : customer.nature === 'logistics' ? tx('همکار · لجستیک','Partner · Logistics') : customer.nature === 'platform' ? tx('همکار · پلتفرم','Partner · Platform') : tx('همکار','Partner') : tx('مشتری','Customer')}</small><small className="ltr customer-mobile">{customer.mobile}</small><small className="customer-city">{[customer.province,customer.city].filter(Boolean).join('، ')||'—'}</small></div></div></td><td className="customer-address-col"><span className="customer-address-location">{[customer.province,customer.city].filter(Boolean).join('، ')||'—'}</span><small className="customer-address-text">{customer.address?.trim()||'—'}</small></td><td className="ltr customer-national-col">{customer.nationalId||'—'}</td><td className="customer-status-col"><span className={'iam-state '+(customer.status==='active'?'good':customer.status==='inactive'?'warn':'bad')}>{tx(faStatus[customer.status]||customer.status,customer.status)}</span></td><td className="customer-actions-col"><div className="iam-row-actions"><button onClick={()=>void open('view',customer)} title={tx('مشاهده','View')}><Eye size={16}/></button><button onClick={()=>void open('edit',customer)} title={tx('ویرایش','Edit')}><Pencil size={16}/></button><button className="reject" onClick={()=>void open('archive',customer)} title={tx('بایگانی','Archive')}><Trash2 size={16}/></button></div></td></tr>)}
        {!loading && !rows.length && <tr><td colSpan={5}><div className="iam-empty">{tx('مشتری‌ای با این مشخصات یافت نشد.','No customers found.')}</div></td></tr>}
      </tbody></table>{loading&&<div className="iam-loading"><RefreshCw size={17}/>{tx('در حال دریافت اطلاعات...','Loading customers...')}</div>}</div>
      <footer className="table-footer"><span>{tx('نمایش','Showing')} {rows.length ? ((pageNo-1)*20+1).toLocaleString('fa-IR') : '۰'} {tx('تا','to')} {Math.min(pageNo*20,page.total).toLocaleString('fa-IR')} {tx('از','of')} {page.total.toLocaleString('fa-IR')}</span><div><button disabled={pageNo<=1||loading} onClick={()=>PageNo(x=>x-1)}>›</button><b>{pageNo.toLocaleString('fa-IR')} / {Math.max(page.totalPages,1).toLocaleString('fa-IR')}</b><button disabled={pageNo>=page.totalPages||loading} onClick={()=>PageNo(x=>x+1)}>‹</button></div></footer>
    </section>
    {editor&&<div className="iam-overlay" onMouseDown={e=>{if(e.target===e.currentTarget)Editor(null)}}><form className="iam-editor customer-editor" onSubmit={submit}><header><div><small>{tx('پروفایل مشتری','Customer profile')}</small><h2>{editor.mode==='create'?tx('افزودن مشتری','Add customer'):editor.mode==='edit'?tx('ویرایش مشتری','Edit customer'):editor.mode==='archive'?tx('بایگانی مشتری','Archive customer'):tx('مشاهده اطلاعات مشتری','Customer details')}</h2></div><button type="button" onClick={()=>Editor(null)}><X size={18}/></button></header>
      {editor.mode==='archive'?<p className="iam-help">{tx('پروفایل این مشتری بایگانی می‌شود و از فهرست فعال خارج خواهد شد. اطلاعات به‌صورت فیزیکی حذف نمی‌شود.','This customer profile will be archived and removed from the active list. No data will be physically deleted.')}</p>:<>
        <div className="iam-form-grid customer-main-fields">
          <label className="required">{tx('نام','First name')}<input required minLength={2} maxLength={80} disabled={editor.mode==='view'} value={draft.firstName||''} onChange={e=>Draft(d=>({...d,firstName:e.target.value}))}/></label>
          <label className="required">{tx('نام خانوادگی','Last name')}<input required minLength={2} maxLength={80} disabled={editor.mode==='view'} value={draft.lastName||''} onChange={e=>Draft(d=>({...d,lastName:e.target.value}))}/></label>
          <label className="required">{tx('شماره همراه','Mobile')}<input required type="tel" inputMode="numeric" autoComplete="tel-national" maxLength={11} minLength={11} pattern="09[0-9]{9}" placeholder="09123456789" disabled={editor.mode==='view'} value={draft.mobile||''} onChange={e=>Draft(d=>({...d,mobile:digits(e.target.value).replace(/[^0-9]/g,'').slice(0,11)}))}/><small>{tx('فرمت معتبر: ۱۱ رقم، شروع با ۰۹','Format: 11 digits, starts with 09')}</small></label>
          <label>{tx('کد ملی','National ID')}<input inputMode="numeric" maxLength={10} minLength={10} pattern="[0-9]{10}" placeholder="کد ملی ۱۰ رقمی" disabled={editor.mode==='view'} value={draft.nationalId||''} onChange={e=>Draft(d=>({...d,nationalId:digits(e.target.value).replace(/[^0-9]/g,'').slice(0,10)}))}/><small>{tx('اختیاری؛ در صورت ورود، رقم کنترل بررسی می‌شود.','Optional; checksum is validated when provided.')}</small></label>
          <label>{tx('ایمیل','Email')}<input type="email" maxLength={254} disabled={editor.mode==='view'} value={draft.email||''} onChange={e=>Draft(d=>({...d,email:e.target.value}))}/></label>
          <label>{tx('سازمان / مجموعه','Organization')}<input maxLength={160} disabled={editor.mode==='view'} value={draft.organization||''} onChange={e=>Draft(d=>({...d,organization:e.target.value}))}/></label>
        </div>
        <section className="customer-address-section">
          <div className="customer-address-heading"><div><h3><MapPin size={17}/>{tx('نشانی‌های مشتری','Customer addresses')}</h3><p>{tx('حداقل یک نشانی ثبت کنید و یکی را به‌عنوان پیش‌فرض انتخاب کنید.','Add at least one address and select exactly one default.')}</p></div>{editor.mode!=='view'&&canManageAddresses&&<button type="button" className="iam-secondary" onClick={addAddress}><Plus size={15}/>{tx('افزودن نشانی','Add address')}</button>}</div>
          {addressLoading&&<div className="iam-loading"><RefreshCw size={16}/>{tx('در حال دریافت نشانی‌ها...','Loading addresses...')}</div>}
          {addresses.map((address,index)=>{ if(address._deleted) return null; const selectedCity=(cities[address.provinceCode]||[]).find(city=>city.code===address.cityCode); const selectedProvince=provinces.find(province=>province.code===address.provinceCode); const cityCenterAvailable=Number.isFinite(selectedCity?.latitude)&&Number.isFinite(selectedCity?.longitude); return (<article className={'customer-address-card '+(address.isDefault?'is-default':'')} key={address.localKey}>
            <div className="customer-address-card-head"><b>{tx('نشانی','Address')} {index+1}</b>{address.isDefault?<span className="customer-default-label"><Star size={13} fill="currentColor"/>{tx('پیش‌فرض','Default')}</span>:editor.mode!=='view'&&canManageAddresses?<button type="button" className="customer-make-default" onClick={()=>setDefaultAddress(address.localKey)}>{tx('انتخاب به‌عنوان پیش‌فرض','Set as default')}</button>:null}{editor.mode!=='view'&&canManageAddresses&&<button type="button" className="customer-remove-address" onClick={()=>removeAddress(address.localKey)} title={tx('حذف نشانی','Remove address')}><Trash2 size={15}/></button>}</div>
            <div className="iam-form-grid">
              <label className="required">{tx('عنوان نشانی','Address title')}<input required maxLength={80} disabled={editor.mode==='view'} placeholder={tx('مثلاً منزل، محل کار','e.g. Home, Office')} value={address.title} onChange={e=>updateAddress(address.localKey,{title:e.target.value})}/></label>
              <label>{tx('نوع نشانی','Address type')}<select disabled={editor.mode==='view'} value={address.type} onChange={e=>updateAddress(address.localKey,{type:e.target.value})}>{Object.entries(addressTypes).map(([key,names])=><option key={key} value={key}>{tx(names[0],names[1])}</option>)}</select></label>
              <label className="required">{tx('استان','Province')}<select required disabled={editor.mode==='view'} value={address.provinceCode} onChange={e=>{const province=provinces.find(p=>p.code===e.target.value);updateAddress(address.localKey,{provinceCode:e.target.value,province:province?.name||'',cityCode:'',city:'',location:undefined});void loadCities(e.target.value);}}><option value="">{tx('انتخاب استان','Select province')}</option>{provinces.map(p=><option key={p.code} value={p.code}>{p.name}</option>)}</select></label>
              <label className="required">{tx('شهر','City')}<select required disabled={editor.mode==='view'||!address.provinceCode} value={address.cityCode} onChange={e=>{const city=(cities[address.provinceCode]||[]).find(c=>c.code===e.target.value);updateAddress(address.localKey,{cityCode:e.target.value,city:city?.name||'',location:undefined});}}><option value="">{tx('ابتدا استان را انتخاب کنید','Select province first')}</option>{(cities[address.provinceCode]||[]).map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
              <div className="customer-map-field span-two"><div className="customer-map-heading"><b>{tx('موقعیت جغرافیایی روی نقشه','Geographic location on map')} <em>*</em></b><small>{tx('پس از انتخاب شهر، نقشه روی محدوده آن متمرکز می‌شود. نقطه دقیق نشانی را مشخص کنید.','After selecting a city, the map centers on it. Select the exact address location.')}</small></div><AddressMapPicker cityKey={address.provinceCode+':'+address.cityCode} centerLatitude={selectedCity?.latitude} centerLongitude={selectedCity?.longitude} fallbackLatitude={selectedProvince?.latitude} fallbackLongitude={selectedProvince?.longitude} zoom={cityCenterAvailable?14:9} location={address.location} disabled={editor.mode==='view'||!address.cityCode} language={language} onChange={location=>updateAddress(address.localKey,{location})}/>{!address.cityCode&&<small className="customer-map-help">{tx('برای فعال شدن نقشه ابتدا استان و شهر را انتخاب کنید.','Select a province and city to enable the map.')}</small>}{address.cityCode&&!cityCenterAvailable&&<small className="customer-map-help">{tx('مختصات مرکز این شهر در داده مرجع موجود نیست؛ نقشه روی مرکز استان باز شده است. در صورت نیاز آن را روی شهر جابه‌جا کنید.','No city-center coordinate is available; the map opens at the province center. Pan to the city if needed.')}</small>}</div>
              <label className="span-two required">{tx('نشانی کامل','Full address')}<textarea required maxLength={1000} rows={2} disabled={editor.mode==='view'} value={address.fullAddress} onChange={e=>updateAddress(address.localKey,{fullAddress:e.target.value})}/></label>
              <label>{tx('کد پستی','Postal code')}<input maxLength={20} disabled={editor.mode==='view'} value={address.postalCode} onChange={e=>updateAddress(address.localKey,{postalCode:e.target.value})}/></label>
            </div>
          </article>); })}
          {!addresses.filter(a=>!a._deleted).length&&<div className="customer-no-address">{tx('هنوز نشانی‌ای ثبت نشده است.','No address has been added yet.')}</div>}
        </section>
        <div className="iam-form-grid customer-notes"><label className="span-two">{tx('یادداشت داخلی','Internal notes')}<textarea maxLength={1000} disabled={editor.mode==='view'} value={draft.notes||''} onChange={e=>Draft(d=>({...d,notes:e.target.value}))}/></label>{editor.customer&&<div className="iam-readonly span-two"><b>{tx('شناسه مشتری','Customer ID')}</b><span className="ltr">{editor.customer.id}</span><small>{tx('ایجاد:','Created:')} {date(editor.customer.createdAt)} · {tx('آخرین بروزرسانی:','Updated:')} {date(editor.customer.updatedAt)}</small></div>}</div>
      </>}
      {error&&<div className="iam-alert error"><AlertCircle size={15}/><span>{error}</span></div>}
      <footer>{editor.mode==='view'?<button type="button" className="primary" onClick={()=>Editor(null)}>{tx('بستن','Close')}</button>:<><button type="button" className="iam-secondary" onClick={()=>Editor(null)}>{tx('انصراف','Cancel')}</button><button className={editor.mode==='archive'?'iam-revoke':'primary'} disabled={saving}>{saving?tx('در حال ثبت...','Saving...'):editor.mode==='archive'?tx('تأیید بایگانی','Confirm archive'):tx('ذخیره اطلاعات','Save customer')}</button></>}</footer>
    </form></div>}
  </div>;
}
