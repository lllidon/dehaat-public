'use client';

import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent, type ReactNode } from 'react';
import {
  BadgeCheck, Building2, CheckCircle2, ClipboardList, FileCheck2, LoaderCircle,
  RefreshCw, ShieldCheck, Truck, Wheat, X, XCircle, UploadCloud,
} from 'lucide-react';
import {
  coreRequest, coreUpload, type AccountUpgradeDocument, type AccountUpgradeRequest,
  type AccountUpgradeSnapshot, type UpgradeRoleCode, type UploadedAccountEvidence,
} from '@/lib/core-api';
import DriverExpiry from './driver-expiry';
import AddressMapPicker, { type GeoPoint } from './address-map-picker';

const roleOptions: Array<{ code: UpgradeRoleCode; title: string; description: string; icon: typeof Building2 }> = [
  { code: 'producer', title: 'تولید و عرضه محصولات', description: 'کشاورز، باغدار، دامدار یا واحد تولیدی', icon: Wheat },
  { code: 'business_owner', title: 'مدیریت کسب‌وکار', description: 'شرکت، فروشگاه یا واحد تجاری', icon: Building2 },
  { code: 'service_provider', title: 'ارائه خدمات تخصصی', description: 'خدمات فنی، حرفه‌ای و زنجیره تأمین', icon: ShieldCheck },
  { code: 'driver', title: 'حمل‌ونقل و ناوگان', description: 'راننده، خودرو و ظرفیت حمل کالا', icon: Truck },
  { code: 'inspector', title: 'نظارت و بازرسی', description: 'بازرسی کیفیت و نظارت بر زنجیره تأمین', icon: FileCheck2 },
];
const roleLabels: Record<string, string> = {
  producer: 'تولید و عرضه محصولات', business_owner: 'مدیریت کسب‌وکار',
  service_provider: 'ارائه خدمات تخصصی', driver: 'حمل‌ونقل و ناوگان', inspector: 'نظارت و بازرسی',
};
const statusLabels: Record<string, string> = {
  submitted: 'ارسال شده؛ در انتظار بررسی', under_review: 'در حال بررسی مدیریت',
  changes_requested: 'نیازمند اصلاح پرونده', approved: 'تأیید شده', rejected: 'رد شده',
};
const documentLabels: Record<string, string> = {
  vehicle_card_front: 'کارت خودرو - روی اول', vehicle_card_back: 'کارت خودرو - روی دوم',
  driver_license_front: 'گواهینامه - روی اول', driver_license_back: 'گواهینامه - روی دوم',
  vehicle_insurance: 'بیمه‌نامه خودرو', vehicle_technical_inspection: 'معاینه فنی',
  vehicle_ownership: 'مدرک مالکیت یا بهره‌برداری خودرو',
  land_ownership: 'سند مالکیت زمین یا باغ', land_lease: 'اجاره‌نامه زمین یا باغ',
  farm_permit: 'مجوز بهره‌برداری یا جهاد کشاورزی', site_photo: 'تصویر محل تولید',
  production_certificate: 'گواهی تولید یا استاندارد',
  national_id_front: 'کارت ملی - روی اول', national_id_back: 'کارت ملی - روی دوم',
  education_certificate: 'مدرک تحصیلی', professional_license: 'پروانه یا گواهی صلاحیت',
  resume: 'رزومه کاری مستند', course_certificate: 'گواهی دوره تخصصی',
  work_sample: 'نمونه کار یا قرارداد',
  representative_identity: 'مدرک هویتی صاحب امتیاز یا نماینده',
  company_registration: 'آگهی تأسیس یا گواهی ثبت', latest_gazette: 'آخرین روزنامه رسمی و تغییرات',
  business_license: 'پروانه کسب یا مجوز فعالیت', tax_certificate: 'گواهی یا پرونده مالیاتی',
  premises_evidence: 'مدرک محل فعالیت', other_supporting_document: 'مدرک پشتیبان دیگر',
};
const documentSlots: Record<UpgradeRoleCode, Array<{ type: string; required?: boolean; hint?: string }>> = {
  driver: [
    { type: 'vehicle_card_front', required: true }, { type: 'vehicle_card_back', required: true },
    { type: 'driver_license_front', required: true }, { type: 'driver_license_back', required: true },
    { type: 'vehicle_insurance', required: true }, { type: 'vehicle_technical_inspection', hint: 'در صورت الزام یا وجود معاینه فنی' },
    { type: 'vehicle_ownership' }, { type: 'other_supporting_document' },
  ],
  producer: [
    { type: 'site_photo', required: true },
    { type: 'land_ownership', hint: 'یکی از سند مالکیت، اجاره‌نامه یا مجوز بهره‌برداری لازم است.' },
    { type: 'land_lease' }, { type: 'farm_permit' }, { type: 'production_certificate' }, { type: 'other_supporting_document' },
  ],
  inspector: [
    { type: 'national_id_front', required: true }, { type: 'national_id_back', required: true },
    { type: 'education_certificate', required: true }, { type: 'professional_license' }, { type: 'course_certificate' }, { type: 'other_supporting_document' },
  ],
  service_provider: [
    { type: 'resume', required: true }, { type: 'course_certificate' },
    { type: 'education_certificate' }, { type: 'professional_license' }, { type: 'work_sample' }, { type: 'other_supporting_document' },
  ],
  business_owner: [
    { type: 'representative_identity', required: true },
    { type: 'company_registration', hint: 'برای شرکت و تعاونی الزامی است.' },
    { type: 'latest_gazette' }, { type: 'business_license' }, { type: 'tax_certificate' }, { type: 'premises_evidence' }, { type: 'other_supporting_document' },
  ],
};

type RoleState = 'active' | 'pending' | 'changes_requested' | 'rejected' | 'available';
type GeographyOption = { code: string; name: string; latitude?: number; longitude?: number };
function toGeoPoint(latitude: unknown, longitude: unknown): GeoPoint | undefined {
  if (latitude === '' || longitude === '' || latitude == null || longitude == null) return undefined;
  const lat = Number(latitude); const lng = Number(longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) return undefined;
  return { type: 'Point', coordinates: [lng, lat] };
}
type ModalFieldProps = { label: string; value: string | number; onChange: (value: string) => void; type?: string; required?: boolean; placeholder?: string; min?: number; max?: number; step?: number; wide?: boolean; hint?: string };
function Field({ label, value, onChange, type = 'text', required, placeholder, min, max, step, wide, hint }: ModalFieldProps) {
  return <label className={wide ? 'qualification-field wide' : 'qualification-field'}>
    <span>{label}{required && <i> *</i>}</span>
    <input type={type} value={value} required={required} placeholder={placeholder} min={min} max={max} step={step} onChange={event => onChange(event.target.value)}/>
    {hint && <small>{hint}</small>}
  </label>;
}
function SelectField({ label, value, onChange, options, required, wide, disabled }: { label: string; value: string; onChange: (value: string) => void; options: Array<[string,string]>; required?: boolean; wide?: boolean; disabled?: boolean }) {
  return <label className={wide ? 'qualification-field wide' : 'qualification-field'}>
    <span>{label}{required && <i> *</i>}</span>
    <select value={value} required={required} disabled={disabled} onChange={event => onChange(event.target.value)}>
      <option value="">انتخاب کنید</option>{options.map(([code,title]) => <option key={code} value={code}>{title}</option>)}
    </select>
  </label>;
}
function TextAreaField({ label, value, onChange, required, rows = 3, wide = true, hint }: { label: string; value: string; onChange: (value: string) => void; required?: boolean; rows?: number; wide?: boolean; hint?: string }) {
  return <label className={wide ? 'qualification-field wide' : 'qualification-field'}>
    <span>{label}{required && <i> *</i>}</span>
    <textarea value={value} required={required} rows={rows} onChange={event => onChange(event.target.value)}/>
    {hint && <small>{hint}</small>}
  </label>;
}
const driverVehicleOptions: Array<[string,string]> = [
  ['motorcycle','موتورسیکلت'],['car','سواری'],['pickup','وانت'],['van','ون'],['refrigerated_van','ون یخچال‌دار'],
  ['light_truck','کامیونت'],['truck','کامیون'],['semi_trailer','تریلی'],['refrigerated_truck','کامیون یخچال‌دار'],
];
function normalizeDriverVehicleType(value: unknown) {
  let code = typeof value === 'string' ? value.trim().toLowerCase() : '';
  if (code === 'sedan') code = 'car';
  if (code === 'refrigerated-truck') code = 'refrigerated_truck';
  if (code === 'tractor_trailer') code = 'semi_trailer';
  return driverVehicleOptions.some(([key]) => key === code) ? code : '';
}
function defaultDetails(role: UpgradeRoleCode): Record<string, any> {
  if (role === 'driver') return { latitude:'', longitude:'', vehicleType: '', vehicleMake: '', vehicleModel: '', manufactureYear: '', plateNumber: '', chassisNumber: '', engineNumber: '', capacityKg: '', cargoVolumeM3: '', refrigerated: 'false', insulated: 'false', minTemperatureC: '', maxTemperatureC: '', driverLicenseNumber: '', driverLicenseExpiresAt: '', insuranceExpiresAt: '', technicalInspectionExpiresAt: '', serviceProvinceCodes: '' };
  if (role === 'producer') return { producerKind: '', productCategoryCodes: '', siteName: '', siteProvinceCode: '', siteCityCode: '', siteAddress: '', latitude: '', longitude: '', areaHectares: '', annualCapacity: '', capacityUnitCode: 'kg', productionMethods: '', harvestMonths: '' };
  if (role === 'inspector') return { nationalId: '', birthDate: '', educationLevel: '', fieldOfStudy: '', experienceYears: '', specialties: '', professionalLicenseNumber: '', licenseIssuer: '', licenseExpiresAt: '', serviceProvinceCodes: '', serviceCityCodes: '' };
  if (role === 'service_provider') return { serviceCategoryCodes: '', resumeSummary: '', yearsExperience: '', skills: '', serviceProvinceCodes: '', serviceCityCodes: '', projects: '', education: '' };
  return { legalName: '', organizationType: 'company', nationalId: '', registrationNumber: '', registrationDate: '', economicCode: '', officeLatitude: '', officeLongitude: '', warehouseSameAsOffice: 'true', warehouseProvinceCode: '', warehouseCityCode: '', warehouseAddress: '', warehouseLatitude: '', warehouseLongitude: '', representativeName: '', representativeNationalId: '', productCategoryCodes: '', productCodes: '', annualSupplyCapacity: '', capacityUnitCode: 'kg', branchCount: '1', serviceProvinceCodes: '', website: '' };
}
function splitList(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : String(value ?? '').split(/[،,]/).map(item => item.trim()).filter(Boolean);
}
function regionKey(value:string) {
  return value.trim().replace(/[ي]/g,'ی').replace(/ك/g,'ک').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[‌\s]/g,'');
}
function regionCode(value:string, options:GeographyOption[]) {
  const key = regionKey(value);
  return options.find(item=>item.code===key || regionKey(item.name)===key)?.code ?? '';
}
function DriverCoverage({provinces,selected,onChange}:{provinces:GeographyOption[];selected:string[];onChange:(codes:string[])=>void}) {
  const [query,setQuery] = useState('');
  const visible = provinces.filter(p=>regionKey(p.name).includes(regionKey(query)));
  const remove = (code:string)=>onChange(selected.filter(c=>c!==code));
  return <section className="driver-coverage" aria-label="استان‌های قابل حمل">
    <header><strong>استان‌های قابل حمل *</strong><small>{selected.length.toLocaleString('fa-IR')} استان انتخاب شده</small></header>
    <div className="driver-chips">
      {provinces.filter(p=>selected.includes(p.code)).map(p=><button type="button" key={p.code} aria-label={'حذف '+p.name} onClick={()=>remove(p.code)}>{p.name}<X size={14}/></button>)}
    </div>
    <input type="search" className="driver-search" aria-label="جست‌وجوی استان" placeholder="جست‌وجوی استان…" value={query} onChange={e=>setQuery(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')e.preventDefault();}}/>
    <div className="driver-list">{visible.map(p=><label key={p.code}>
      <input type="checkbox" checked={selected.includes(p.code)} onChange={e=>e.target.checked?onChange([...selected,p.code]):remove(p.code)}/>{p.name}
    </label>)}</div>
    {!visible.length && provinces.length>0 && <small>استانی پیدا نشد.</small>}
  </section>;
}
type ProductCategoryOption = { _id: string; code: string; name: string; level: number; parentId?: string | null };
function CategoryPicker({ label, categories, value, onChange }: { label: string; categories: ProductCategoryOption[]; value: unknown; onChange: (value: string) => void }) {
  const selected = splitList(value);
  const rootCategories = categories.filter(category => category.level === 1);
  return <div className="qualification-category-picker wide">
    <span>{label} <i>*</i></span>
    {rootCategories.length ? <div className="qualification-category-list">
      {rootCategories.map(category => <label key={category._id}>
        <input type="checkbox" checked={selected.includes(category.code)} onChange={event => {
          const next = event.target.checked ? [...selected, category.code] : selected.filter(code => code !== category.code);
          onChange(next.join('، '));
        }}/>
        <span>{category.name}</span><small>{category.code}</small>
      </label>)}
    </div> : <small className="qualification-category-empty">دسته‌بندی‌ها در حال دریافت هستند یا هنوز دسته فعالی تعریف نشده است.</small>}
    <small>می‌توانید چند دسته اصلی را هم‌زمان انتخاب کنید.</small>
  </div>;
}

export default function AccountUpgradeCard({ snapshot, onUpdated }: { snapshot: AccountUpgradeSnapshot | null; onUpdated: () => Promise<void> }) {
  const [selectedRole, setSelectedRole] = useState<UpgradeRoleCode | null>(null);
  const [editingRequest, setEditingRequest] = useState<AccountUpgradeRequest | null>(null);
  const [organizationName, setOrganizationName] = useState('');
  const [requestedBusinessCode, setRequestedBusinessCode] = useState('');
  const [provinceCode, setProvinceCode] = useState('');
  const [cityCode, setCityCode] = useState('');
  const [address, setAddress] = useState('');
  const [activityDescription, setActivityDescription] = useState('');
  const [applicantNote, setApplicantNote] = useState('');
  const [details, setDetails] = useState<Record<string, any>>({});
  const [documents, setDocuments] = useState<UploadedAccountEvidence[]>([]);
  const [uploading, setUploading] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [reloadGeo,setReloadGeo] = useState(0);
  const [geoError,setGeoError] = useState(false);
  const [cityError,setCityError] = useState(false);
  const [provinces, setProvinces] = useState<GeographyOption[]>([]);
  const [cities, setCities] = useState<GeographyOption[]>([]);
  const [officeCities, setOfficeCities] = useState<GeographyOption[]>([]);
  const [warehouseCities, setWarehouseCities] = useState<GeographyOption[]>([]);
  const [productCategories, setProductCategories] = useState<ProductCategoryOption[]>([]);

  useEffect(() => {
    let active = true;
    setGeoError(false);
    coreRequest<GeographyOption[]>('/geography/provinces').then(data => {
      if (active) { setProvinces(Array.isArray(data) ? data : []); setGeoError(!data?.length); }
    }).catch(() => { if (active) setGeoError(true); });
    return () => { active = false; };
  }, [reloadGeo]);
  useEffect(() => {
    let active = true;
    coreRequest<ProductCategoryOption[]>('/customer/account-upgrade/categories').then(data => {
      if (active) setProductCategories(Array.isArray(data) ? data : []);
    }).catch(() => { if (active) setProductCategories([]); });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    let active = true;
    if (!details.siteProvinceCode) { setCities([]); return () => { active = false; }; }
    coreRequest<GeographyOption[]>('/geography/provinces/' + encodeURIComponent(String(details.siteProvinceCode)) + '/cities').then(data => {
      if (active) setCities(Array.isArray(data) ? data : []);
    }).catch(() => { if (active) setCities([]); });
    return () => { active = false; };
  }, [details.siteProvinceCode]);

  useEffect(() => {
    let active = true;
    setOfficeCities([]);
    setCityError(false);
    if (!provinceCode) { return () => { active = false; }; }
    coreRequest<GeographyOption[]>('/geography/provinces/' + encodeURIComponent(provinceCode) + '/cities').then(data => {
      if (active) {setOfficeCities(Array.isArray(data) ? data : []); setCityError(!data?.length);}
    }).catch(() => { if (active) setCityError(true); });
    return () => { active = false; };
  }, [provinceCode,reloadGeo]);
  useEffect(() => {
    let active = true;
    if (!details.warehouseProvinceCode) { setWarehouseCities([]); return () => { active = false; }; }
    coreRequest<GeographyOption[]>('/geography/provinces/' + encodeURIComponent(String(details.warehouseProvinceCode)) + '/cities').then(data => {
      if (active) setWarehouseCities(Array.isArray(data) ? data : []);
    }).catch(() => { if (active) setWarehouseCities([]); });
    return () => { active = false; };
  }, [details.warehouseProvinceCode]);

  const latestByRole = useMemo(() => {
    const map = new Map<UpgradeRoleCode, AccountUpgradeRequest>();
    for (const request of snapshot?.requests ?? []) {
      const role = request.requestedRoles[0];
      if (role && !map.has(role)) map.set(role, request);
    }
    return map;
  }, [snapshot?.requests]);

  function getRoleState(code: UpgradeRoleCode): RoleState {
    const latest = latestByRole.get(code);
    if (latest?.status === 'submitted' || latest?.status === 'under_review') return 'pending';
    if (latest?.status === 'changes_requested') return 'changes_requested';
    if (latest?.status === 'rejected') return latest.isAmendment && snapshot?.activeRoles.includes(code) ? 'active' : 'rejected';
    if (latest?.status === 'approved' || snapshot?.activeRoles.includes(code)) return 'active';
    return 'available';
  }
  function stateLabel(state: RoleState, code: UpgradeRoleCode) {
    const latest = latestByRole.get(code);
    const previousGrantRemains = Boolean(latest?.isAmendment && snapshot?.activeRoles.includes(code));
    if (state === 'active') return 'تأیید شده و فعال';
    if (state === 'pending') return previousGrantRemains ? 'ویرایش در حال بررسی؛ مجوز فعلی فعال است' : 'ثبت شده؛ در حال بررسی';
    if (state === 'changes_requested') return previousGrantRemains ? 'اصلاح لازم؛ مجوز قبلی همچنان فعال است' : 'مدیریت درخواست اصلاح داده است';
    if (state === 'rejected') return 'رد شده؛ امکان ثبت مجدد';
    return 'هنوز درخواست نداده‌اید';
  }
  function openForm(code: UpgradeRoleCode) {
    const latest = latestByRole.get(code) ?? null;
    const canAmend = latest && (latest.status === 'approved' || latest.status === 'changes_requested' || (latest.status === 'rejected' && latest.isAmendment));
    setSelectedRole(code);
    setEditingRequest(canAmend ? latest : null);
    setOrganizationName(canAmend ? latest.organization?.name ?? '' : '');
    setRequestedBusinessCode(canAmend ? latest.organization?.requestedBusinessCode ?? '' : '');
    setProvinceCode(canAmend ? latest.organization?.provinceCode ?? '' : '');
    setCityCode(canAmend ? latest.organization?.cityCode ?? '' : '');
    setAddress(canAmend ? latest.organization?.address ?? '' : '');
    setActivityDescription(canAmend ? latest.activityDescription ?? '' : '');
    setApplicantNote('');
    const next = defaultDetails(code);
    if (canAmend) Object.assign(next, latest.details ?? {});
    if (code === 'business_owner') {
      next.warehouseSameAsOffice = String(next.warehouseSameAsOffice ?? 'true');
    }
    if (code === 'driver') {
      next.vehicleType = normalizeDriverVehicleType(next.vehicleType);
      for (const key of ['refrigerated','insulated']) next[key] = String(String(next[key])==='true');
      for (const key of ['driverLicenseExpiresAt','insuranceExpiresAt','technicalInspectionExpiresAt'])
        next[key] = String(next[key] ?? '').slice(0,10);
    }
    if (code === 'producer') {
      const site = Array.isArray(next.sites) ? next.sites[0] : null;
      if (site) {
        next.siteName = site.name ?? '';
        next.siteProvinceCode = site.provinceCode ?? '';
        next.siteCityCode = site.cityCode ?? '';
        next.siteAddress = site.address ?? '';
        next.latitude = site.latitude ?? '';
        next.longitude = site.longitude ?? '';
        next.areaHectares = site.areaHectares ?? '';
      }
    }
    for (const key of Object.keys(next)) {
      if (Array.isArray(next[key])) next[key] = next[key].join('، ');
      if (next[key] == null) next[key] = '';
    }
    setDetails(next);
    const oldDocs = canAmend ? (latest.documents ?? []).map((doc: AccountUpgradeDocument) => ({
      id: doc.fileId, documentType: doc.documentType, fileName: doc.fileName, mimeType: doc.mimeType,
      size: doc.size, sha256: doc.sha256, uploadedAt: doc.uploadedAt ?? '',
      verificationStatus: doc.verificationStatus ?? 'pending',
    })) : [];
    setDocuments(oldDocs);
    setUploading([]);
    setError('');
    setNotice('');
  }
  function closeForm() {
    if (busy || uploading.length) return;
    setSelectedRole(null);
    setEditingRequest(null);
  }
  function setDetail(key: string, value: string) {
    setDetails(current => ({ ...current, [key]: value }));
  }
  async function uploadDocument(documentType: string, event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file || !selectedRole) return;
    setUploading(current => [...current, documentType]);
    setError('');
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('roleCode', selectedRole);
      form.append('documentType', documentType);
      const result = await coreUpload<UploadedAccountEvidence>('/customer/account-upgrade/documents', form);
      setDocuments(current => [...current.filter(doc => doc.documentType !== documentType), result]);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'بارگذاری مدرک ناموفق بود.');
    } finally {
      setUploading(current => current.filter(type => type !== documentType));
    }
  }
  async function refreshStatus() {
    setRefreshing(true); setError('');
    try { await onUpdated(); }
    catch (reason) { setError(reason instanceof Error ? reason.message : 'بروزرسانی وضعیت مجوزها ناموفق بود.'); }
    finally { setRefreshing(false); }
  }
  function buildDetails() {
    const result: Record<string, any> = { ...details };
    const listKeys = selectedRole === 'producer'
      ? ['productCategoryCodes','productionMethods','harvestMonths']
      : selectedRole === 'inspector' ? ['specialties','serviceProvinceCodes','serviceCityCodes']
      : selectedRole === 'service_provider' ? ['serviceCategoryCodes','skills','serviceProvinceCodes','serviceCityCodes']
      : selectedRole === 'business_owner' ? ['productCategoryCodes','productCodes','serviceProvinceCodes']
      : selectedRole === 'driver' ? ['serviceProvinceCodes'] : [];
    for (const key of listKeys) {
      result[key] = splitList(result[key]);
      if (key === 'harvestMonths') result[key] = result[key].map(Number);
    }
    const numberKeys = selectedRole === 'driver'
      ? ['latitude','longitude','manufactureYear','capacityKg','cargoVolumeM3','minTemperatureC','maxTemperatureC']
      : selectedRole === 'producer' ? ['latitude','longitude','areaHectares','annualCapacity']
      : selectedRole === 'inspector' ? ['experienceYears']
      : selectedRole === 'service_provider' ? ['yearsExperience']
      : selectedRole === 'business_owner'
        ? ['annualSupplyCapacity','branchCount','officeLatitude','officeLongitude', ...(result.warehouseSameAsOffice === 'true' ? [] : ['warehouseLatitude','warehouseLongitude'])]
        : ['annualSupplyCapacity','branchCount'];
    for (const key of numberKeys) {
      if (result[key] === '' || result[key] == null) delete result[key];
      else result[key] = Number(result[key]);
    }
    if (selectedRole === 'driver') {
      result.serviceProvinceCodes = coverage;
      result.refrigerated = result.refrigerated === 'true';
      result.insulated = result.insulated === 'true';
    }
    if (selectedRole === 'business_owner') {
      result.warehouseSameAsOffice = result.warehouseSameAsOffice === 'true';
      if (result.warehouseSameAsOffice) {
        for (const key of ['warehouseProvinceCode','warehouseCityCode','warehouseAddress','warehouseLatitude','warehouseLongitude']) delete result[key];
      }
    }
    if (selectedRole === 'producer') {
      result.sites = [{
        name: String(result.siteName ?? '').trim(),
        provinceCode: String(result.siteProvinceCode ?? '').trim(),
        cityCode: String(result.siteCityCode ?? '').trim(),
        ...(result.siteAddress ? { address: result.siteAddress } : {}),
        latitude: result.latitude, longitude: result.longitude, areaHectares: result.areaHectares,
      }];
      for (const key of ['siteName','siteProvinceCode','siteCityCode','siteAddress','latitude','longitude','areaHectares']) delete result[key];
    }
    return result;
  }
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedRole || !driverReady) return;
    setBusy(true); setError(''); setNotice('');
    try {
      const payload = {
        requestedRoles: [selectedRole],
        organizationName: organizationName.trim(),
        ...(selectedRole === 'business_owner' ? {
          organizationType: details.organizationType,
          ...(!editingRequest ? { requestedBusinessCode: requestedBusinessCode.trim().toUpperCase() } : {}),
        } : {}),
        ...(selectedRole === 'producer' ? {
          provinceCode: String(details.siteProvinceCode ?? '').trim(),
          cityCode: String(details.siteCityCode ?? '').trim(),
          ...(String(details.siteAddress ?? '').trim() ? { address: String(details.siteAddress).trim() } : {}),
        } : {}),
        ...(selectedRole !== 'producer' && provinceCode.trim() ? { provinceCode: provinceCode.trim() } : {}),
        ...(selectedRole !== 'producer' && cityCode.trim() ? { cityCode: cityCode.trim() } : {}),
        ...(selectedRole !== 'producer' && address.trim() ? { address: address.trim() } : {}),
        activityDescription: activityDescription.trim(),
        details: buildDetails(),
        documentIds: documents.map(doc => doc.id),
        ...(editingRequest ? { amendsRequestId: editingRequest._id } : {}),
        ...(applicantNote.trim() ? { applicantNote: applicantNote.trim() } : {}),
      };
      await coreRequest('/customer/account-upgrade', { method: 'POST', body: JSON.stringify(payload) });
      setSelectedRole(null); setEditingRequest(null);
      setNotice('پرونده «' + roleLabels[selectedRole] + '» ثبت شد و اکنون در انتظار بررسی مدیریت است. پس از تأیید، وضعیت مجوز سبز خواهد شد.');
      await onUpdated();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'ثبت پرونده ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  function renderRoleFields(): ReactNode {
    if (selectedRole === 'driver') return <>
      <div className="qualification-section-label">مشخصات خودرو و ظرفیت بار</div>
      <SelectField label="نوع خودرو" value={details.vehicleType} required onChange={v=>setDetail('vehicleType',v)} options={driverVehicleOptions}/>
      {editingRequest && !details.vehicleType && <small className="qualification-validation-hint wide">نوع خودرو در پرونده قبلی با طبقه‌بندی حمل قابل تطبیق نیست. نوع دقیق خودرو را انتخاب کنید.</small>}
      <Field label="برند خودرو" value={details.vehicleMake} onChange={v=>setDetail('vehicleMake',v)}/>
      <Field label="مدل خودرو" value={details.vehicleModel} onChange={v=>setDetail('vehicleModel',v)}/>
      <Field label="سال ساخت" type="number" min={1950} max={new Date().getFullYear()+1} value={details.manufactureYear} required onChange={v=>setDetail('manufactureYear',v)}/>
      <Field label="شماره پلاک" value={details.plateNumber} required onChange={v=>setDetail('plateNumber',v)}/>
      <Field label="شماره شاسی" value={details.chassisNumber} onChange={v=>setDetail('chassisNumber',v)}/>
      <Field label="شماره موتور" value={details.engineNumber} onChange={v=>setDetail('engineNumber',v)}/>
      <Field label="ظرفیت مجاز حمل (کیلوگرم)" type="number" min={1} max={100000} value={details.capacityKg} required onChange={v=>setDetail('capacityKg',v)}/>
      <Field label="حجم فضای بار (متر مکعب)" type="number" min={0.1} max={500} step={0.1} value={details.cargoVolumeM3} required onChange={v=>setDetail('cargoVolumeM3',v)}/>
      <SelectField label="خودرو یخچال‌دار است؟" value={details.refrigerated} required onChange={v=>setDetail('refrigerated',v)} options={ [['true','بله'],['false','خیر']] }/>
      <SelectField label="اتاق عایق‌دار است؟" value={details.insulated} required onChange={v=>setDetail('insulated',v)} options={ [['true','بله'],['false','خیر']] }/>
      {details.refrigerated === 'true' && <>
        <Field label="حداقل دمای قابل تنظیم (°C)" type="number" min={-40} max={20} value={details.minTemperatureC} required onChange={v=>setDetail('minTemperatureC',v)}/>
        <Field label="حداکثر دمای قابل تنظیم (°C)" type="number" min={-20} max={30} value={details.maxTemperatureC} required onChange={v=>setDetail('maxTemperatureC',v)}/>
      </>}
      <div className="qualification-section-label">صلاحیت راننده و محدوده فعالیت</div>
      <Field label="شماره گواهینامه" value={details.driverLicenseNumber} required onChange={v=>setDetail('driverLicenseNumber',v)}/>
      <DriverExpiry label="تاریخ اعتبار گواهینامه" value={details.driverLicenseExpiresAt} required onChange={v=>setDetail('driverLicenseExpiresAt',v)}/>
      <DriverExpiry label="تاریخ اعتبار بیمه شخص ثالث" value={details.insuranceExpiresAt} required onChange={v=>setDetail('insuranceExpiresAt',v)}/>
      <DriverExpiry label="تاریخ اعتبار معاینه فنی" value={details.technicalInspectionExpiresAt} onChange={v=>setDetail('technicalInspectionExpiresAt',v)}/>
      <DriverCoverage provinces={provinces} selected={coverage} onChange={codes=>setDetail('serviceProvinceCodes',[...codes,...unmatched].join(','))}/>
      {unmatched.length>0 && <small className="qualification-validation-hint wide">استان‌های قبلی شناسایی نشدند. فهرست را بازبینی کنید. {unmatched.join('، ')}
        <button type="button" onClick={()=>setDetail('serviceProvinceCodes',coverage.join(','))}>حذف موارد نامعتبر</button></small>}
    </>;
    if (selectedRole === 'producer') {
      return <>
        <div className="qualification-section-label">مشخصات تولید و محصولات</div>
        <SelectField label="نوع تولیدکننده" value={details.producerKind} required onChange={v=>setDetail('producerKind',v)} options={[
          ['farm','کشاورزی'],['orchard','باغداری'],['livestock','دامداری'],['poultry','طیور'],['aquaculture','آبزی‌پروری'],['greenhouse','گلخانه'],['processing','فرآوری'],['cooperative','تعاونی'],['other','سایر'],
        ]}/>
        <CategoryPicker label="دسته‌بندی محصولات قابل عرضه" categories={productCategories} value={details.productCategoryCodes} onChange={v=>setDetail('productCategoryCodes',v)}/>
        <Field label="ظرفیت تولید سالانه" type="number" min={0} value={details.annualCapacity} onChange={v=>setDetail('annualCapacity',v)}/>
        <Field label="واحد ظرفیت (مثلاً kg یا ton)" value={details.capacityUnitCode} onChange={v=>setDetail('capacityUnitCode',v)}/>
        <TextAreaField label="روش‌های تولید" value={details.productionMethods} onChange={v=>setDetail('productionMethods',v)} rows={2}/>
        <TextAreaField label="ماه‌های برداشت (۱ تا ۱۲، با کاما جدا کنید)" value={details.harvestMonths} onChange={v=>setDetail('harvestMonths',v)} rows={2}/>
        <div className="qualification-section-label">مشخصات محل تولید</div>
        <Field label="نام محل تولید" value={details.siteName} required onChange={v=>setDetail('siteName',v)}/>
        <Field label="مساحت (هکتار)" type="number" min={0.01} max={10000000} step={0.01} value={details.areaHectares} required onChange={v=>setDetail('areaHectares',v)}/>
      </>;
    }
    if (selectedRole === 'inspector') return <>
      <div className="qualification-section-label">اطلاعات هویتی و تحصیلی</div>
      <Field label="کد ملی" value={details.nationalId} required onChange={v=>setDetail('nationalId',v)}/>
      <Field label="تاریخ تولد" type="date" value={details.birthDate} required onChange={v=>setDetail('birthDate',v)}/>
      <SelectField label="مقطع تحصیلی" value={details.educationLevel} required onChange={v=>setDetail('educationLevel',v)} options={[
        ['diploma','دیپلم'],['associate','کاردانی'],['bachelor','کارشناسی'],['master','کارشناسی ارشد'],['doctorate','دکتری'],['other','سایر'],
      ]}/>
      <Field label="رشته تحصیلی" value={details.fieldOfStudy} required onChange={v=>setDetail('fieldOfStudy',v)}/>
      <Field label="سابقه کاری (سال)" type="number" min={0} max={60} value={details.experienceYears} required onChange={v=>setDetail('experienceYears',v)}/>
      <TextAreaField label="حوزه‌های صلاحیت بازرسی" value={details.specialties} required onChange={v=>setDetail('specialties',v)}/>
      <div className="qualification-section-label">پروانه و محدوده فعالیت</div>
      <Field label="شماره پروانه یا گواهی صلاحیت" value={details.professionalLicenseNumber} onChange={v=>setDetail('professionalLicenseNumber',v)}/>
      <Field label="مرجع صادرکننده" value={details.licenseIssuer} onChange={v=>setDetail('licenseIssuer',v)}/>
      <Field label="تاریخ اعتبار پروانه" type="date" value={details.licenseExpiresAt} onChange={v=>setDetail('licenseExpiresAt',v)}/>
      <TextAreaField label="کد استان‌های تحت پوشش (با کاما جدا کنید)" value={details.serviceProvinceCodes} required onChange={v=>setDetail('serviceProvinceCodes',v)}/>
      <TextAreaField label="کد شهرهای تحت پوشش (اختیاری)" value={details.serviceCityCodes} onChange={v=>setDetail('serviceCityCodes',v)}/>
    </>;
    if (selectedRole === 'service_provider') return <>
      <div className="qualification-section-label">حوزه تخصص و رزومه</div>
      <TextAreaField label="حوزه‌های تخصصی خدمات (با کاما جدا کنید)" value={details.serviceCategoryCodes} required onChange={v=>setDetail('serviceCategoryCodes',v)}/>
      <Field label="سابقه کاری (سال)" type="number" min={0} max={60} value={details.yearsExperience} required onChange={v=>setDetail('yearsExperience',v)}/>
      <TextAreaField label="خلاصه رزومه و سوابق کاری" value={details.resumeSummary} required onChange={v=>setDetail('resumeSummary',v)} rows={5} hint="حداقل ۳۰ نویسه؛ سوابق، مسئولیت‌ها و پروژه‌های مرتبط را بنویسید."/>
      <TextAreaField label="مهارت‌ها و توانمندی‌ها (با کاما جدا کنید)" value={details.skills} required onChange={v=>setDetail('skills',v)}/>
      <TextAreaField label="استان‌های قابل ارائه خدمت (با کاما جدا کنید)" value={details.serviceProvinceCodes} required onChange={v=>setDetail('serviceProvinceCodes',v)}/>
      <TextAreaField label="شهرهای قابل ارائه خدمت (اختیاری)" value={details.serviceCityCodes} onChange={v=>setDetail('serviceCityCodes',v)}/>
      <TextAreaField label="پروژه‌ها و نمونه سوابق قابل استناد" value={details.projects} onChange={v=>setDetail('projects',v)}/>
      <TextAreaField label="تحصیلات و دوره‌های تخصصی" value={details.education} onChange={v=>setDetail('education',v)}/>
    </>;
    const officeProvince = provinces.find(item => item.code === provinceCode);
    const officeCity = officeCities.find(item => item.code === cityCode);
    const warehouseProvince = provinces.find(item => item.code === details.warehouseProvinceCode);
    const warehouseCity = warehouseCities.find(item => item.code === details.warehouseCityCode);
    const officeLocation = toGeoPoint(details.officeLatitude, details.officeLongitude);
    const warehouseLocation = toGeoPoint(details.warehouseLatitude, details.warehouseLongitude);
    return <>
      <div className="qualification-section-label">اطلاعات ثبتی و حقوقی</div>
      <Field label="نام رسمی شرکت یا واحد اقتصادی" value={details.legalName} required onChange={v=>setDetail('legalName',v)}/>
      <SelectField label="نوع شخصیت" value={details.organizationType} required onChange={v=>setDetail('organizationType',v)} options={[
        ['company','شرکت'],['sole_proprietor','شخص حقیقی / کسب‌وکار انفرادی'],['cooperative','تعاونی'],
      ]}/>
      <Field label="شناسه ملی یا کد ملی صاحب کسب‌وکار" value={details.nationalId} required onChange={v=>setDetail('nationalId',v)}/>
      <Field label="شماره ثبت" value={details.registrationNumber} required={details.organizationType !== 'sole_proprietor'} onChange={v=>setDetail('registrationNumber',v)}/>
      <Field label="تاریخ ثبت" type="date" value={details.registrationDate} onChange={v=>setDetail('registrationDate',v)}/>
      <Field label="شناسه اقتصادی / مالیاتی" value={details.economicCode} onChange={v=>setDetail('economicCode',v)}/>
      <div className="qualification-section-label">نشانی دفتر کسب‌وکار و موقعیت جغرافیایی</div>
      <SelectField label="استان دفتر" value={provinceCode} required onChange={v=>{setProvinceCode(v);setCityCode('');setDetail('officeLatitude','');setDetail('officeLongitude','');}} options={provinces.map(item=>[item.code,item.name] as [string,string])}/>
      <SelectField label="شهر دفتر" value={cityCode} required disabled={!provinceCode || officeCities.length===0} onChange={v=>{setCityCode(v);setDetail('officeLatitude','');setDetail('officeLongitude','');}} options={officeCities.map(item=>[item.code,item.name] as [string,string])}/>
      <Field label="نشانی کامل دفتر" value={address} required wide onChange={setAddress}/>
      <div className="qualification-map-field wide">
        <div className="qualification-map-heading"><b>موقعیت دقیق دفتر روی نقشه <i>*</i></b><small>پس از انتخاب استان و شهر، نقشه روی شهر متمرکز می‌شود. نقطه دقیق محل دفتر را انتخاب کنید.</small></div>
        <AddressMapPicker cityKey={provinceCode+':'+cityCode} centerLatitude={officeCity?.latitude} centerLongitude={officeCity?.longitude} fallbackLatitude={officeProvince?.latitude} fallbackLongitude={officeProvince?.longitude} zoom={Number.isFinite(officeCity?.latitude)&&Number.isFinite(officeCity?.longitude)?14:9} location={officeLocation} disabled={!cityCode} onChange={point=>{setDetail('officeLatitude',point.coordinates[1].toFixed(6));setDetail('officeLongitude',point.coordinates[0].toFixed(6));}}/>
        {!cityCode&&<small className="qualification-map-help">برای فعال شدن نقشه ابتدا استان و شهر دفتر را انتخاب کنید.</small>}
        {cityCode&&!officeLocation&&<small className="qualification-map-help">برای ثبت پرونده، انتخاب نقطه دقیق دفتر روی نقشه الزامی است.</small>}
      </div>
      <div className="qualification-section-label">انبار بارگیری</div>
      <SelectField label="محل انبار بارگیری" value={details.warehouseSameAsOffice} required onChange={v=>setDetail('warehouseSameAsOffice',v)} options={[
        ['true','همان آدرس دفتر'],['false','آدرس انبار متفاوت است'],
      ]}/>
      {details.warehouseSameAsOffice === 'false' && <>
        <SelectField label="استان انبار" value={details.warehouseProvinceCode} required onChange={v=>{setDetail('warehouseProvinceCode',v);setDetail('warehouseCityCode','');setDetail('warehouseLatitude','');setDetail('warehouseLongitude','');}} options={provinces.map(item=>[item.code,item.name] as [string,string])}/>
        <SelectField label="شهر انبار" value={details.warehouseCityCode} required disabled={!details.warehouseProvinceCode || warehouseCities.length===0} onChange={v=>{setDetail('warehouseCityCode',v);setDetail('warehouseLatitude','');setDetail('warehouseLongitude','');}} options={warehouseCities.map(item=>[item.code,item.name] as [string,string])}/>
        <Field label="نشانی کامل انبار بارگیری" value={details.warehouseAddress} required wide onChange={v=>setDetail('warehouseAddress',v)}/>
        <div className="qualification-map-field wide">
          <div className="qualification-map-heading"><b>موقعیت دقیق انبار روی نقشه <i>*</i></b><small>نقطه واقعی محل بارگیری را انتخاب کنید؛ این مختصات برای مسیریابی رانندگان استفاده می‌شود.</small></div>
          <AddressMapPicker cityKey={details.warehouseProvinceCode+':'+details.warehouseCityCode} centerLatitude={warehouseCity?.latitude} centerLongitude={warehouseCity?.longitude} fallbackLatitude={warehouseProvince?.latitude} fallbackLongitude={warehouseProvince?.longitude} zoom={Number.isFinite(warehouseCity?.latitude)&&Number.isFinite(warehouseCity?.longitude)?14:9} location={warehouseLocation} disabled={!details.warehouseCityCode} onChange={point=>{setDetail('warehouseLatitude',point.coordinates[1].toFixed(6));setDetail('warehouseLongitude',point.coordinates[0].toFixed(6));}}/>
          {!details.warehouseCityCode&&<small className="qualification-map-help">برای فعال شدن نقشه ابتدا استان و شهر انبار را انتخاب کنید.</small>}
          {details.warehouseCityCode&&!warehouseLocation&&<small className="qualification-map-help">انتخاب نقطه دقیق انبار روی نقشه الزامی است.</small>}
        </div>
      </>}
      <div className="qualification-section-label">نماینده، محصولات و ظرفیت فعالیت</div>
      <Field label="نام مدیر یا نماینده قانونی" value={details.representativeName} required onChange={v=>setDetail('representativeName',v)}/>
      <Field label="کد ملی نماینده" value={details.representativeNationalId} onChange={v=>setDetail('representativeNationalId',v)}/>
      <CategoryPicker label="دسته‌بندی محصولات قابل عرضه" categories={productCategories} value={details.productCategoryCodes} onChange={v=>setDetail('productCategoryCodes',v)}/>
      <TextAreaField label="کد یا نام محصولات (اختیاری)" value={details.productCodes} onChange={v=>setDetail('productCodes',v)}/>
      <Field label="ظرفیت تأمین سالانه" type="number" min={0} value={details.annualSupplyCapacity} onChange={v=>setDetail('annualSupplyCapacity',v)}/>
      <Field label="واحد ظرفیت" value={details.capacityUnitCode} onChange={v=>setDetail('capacityUnitCode',v)}/>
      <Field label="تعداد شعب" type="number" min={1} max={1000} value={details.branchCount} onChange={v=>setDetail('branchCount',v)}/>
      <Field label="وب‌سایت" value={details.website} onChange={v=>setDetail('website',v)}/>
      <TextAreaField label="استان‌های محل فعالیت (با کاما جدا کنید)" value={details.serviceProvinceCodes} onChange={v=>setDetail('serviceProvinceCodes',v)}/>
    </>;
  }

  const modalRole = selectedRole;
  const driverProvince = provinces.find(p=>p.code===provinceCode);
  const driverCity = officeCities.find(p=>p.code===cityCode);
  const driverLocation = useMemo(()=>toGeoPoint(details.latitude,details.longitude),[details.latitude,details.longitude]);
  const previousCodes = splitList(details.serviceProvinceCodes);
  const coverage = [...new Set(previousCodes.map(code=>regionCode(code,provinces)).filter(Boolean))];
  const unmatched = provinces.length ? previousCodes.filter(code=>!regionCode(code,provinces)) : [];
  const driverReady = modalRole!=='driver' || Boolean(driverProvince && driverCity && driverLocation && coverage.length && !unmatched.length && details.driverLicenseExpiresAt && details.insuranceExpiresAt);
  useEffect(()=>{
    if (modalRole!=='driver') return;
    const province = regionCode(provinceCode,provinces);
    if (province && province!==provinceCode) setProvinceCode(province);
    const city = regionCode(cityCode,officeCities);
    if (city && city!==cityCode) setCityCode(city);
  },[modalRole,provinceCode,cityCode,provinces,officeCities]);
  const producerProvince = provinces.find(item => item.code === details.siteProvinceCode);
  const producerCity = cities.find(item => item.code === details.siteCityCode);
  const producerLocation = toGeoPoint(details.latitude, details.longitude);
  const slots = modalRole ? documentSlots[modalRole] : [];
  const hasProducerLandProof = documents.some(doc => ['land_ownership','land_lease','farm_permit'].includes(doc.documentType));
  const hasBusinessRegistration = documents.some(doc => ['company_registration','business_license'].includes(doc.documentType));
  const missingLocalRequired = modalRole ? slots.filter(slot => slot.required && !documents.some(doc => doc.documentType === slot.type)) : [];
  const roleSpecificReady = modalRole !== 'producer' || hasProducerLandProof;
  const producerLocationReady = modalRole !== 'producer' || Boolean(
    details.siteProvinceCode && details.siteCityCode && toGeoPoint(details.latitude, details.longitude),
  );
  const businessDocsReady = modalRole !== 'business_owner' || details.organizationType === 'sole_proprietor' || hasBusinessRegistration;
  const businessCodeReady = modalRole !== 'business_owner' || Boolean(editingRequest) || /^[A-Z]{4}$/.test(requestedBusinessCode.trim().toUpperCase());
  const businessLocationReady = modalRole !== 'business_owner' || Boolean(provinceCode && cityCode && address.trim() && String(details.officeLatitude ?? '').trim() && String(details.officeLongitude ?? '').trim());
  const businessWarehouseReady = modalRole !== 'business_owner' || details.warehouseSameAsOffice === 'true' || Boolean(details.warehouseProvinceCode && details.warehouseCityCode && String(details.warehouseAddress ?? '').trim() && String(details.warehouseLatitude ?? '').trim() && String(details.warehouseLongitude ?? '').trim());
  const categorySelectionReady = (modalRole !== 'producer' && modalRole !== 'business_owner') || (productCategories.length > 0 && splitList(details.productCategoryCodes).length > 0);

  return <section className="upgrade-card">
    <header className="upgrade-card-header">
      <span className="upgrade-card-icon"><BadgeCheck size={23}/></span>
      <div><small>خدمات و مجوزهای دهات</small><h2>دریافت و مدیریت مجوزها</h2><p>هر مجوز پرونده، اطلاعات تخصصی و مدارک مستقل دارد. انتخاب خدمت، فرم اختصاصی آن را در پنجره جداگانه باز می‌کند.</p></div>
      <button type="button" className="upgrade-refresh-button" onClick={refreshStatus} disabled={refreshing}>
        <RefreshCw size={14} className={refreshing ? 'spin' : ''}/>{refreshing ? 'در حال بررسی' : 'بروزرسانی وضعیت'}
      </button>
    </header>
    <div className="upgrade-section-title upgrade-services-title"><b>مجوزهای قابل دریافت</b><small>وضعیت هر مجوز مستقل است.</small></div>
    <div className="upgrade-role-grid">
      {roleOptions.map(({ code, title, description, icon: Icon }) => {
        const state = getRoleState(code);
        const latest = latestByRole.get(code);
        const disabled = state === 'pending';
        return <article className={'upgrade-role-option upgrade-service-option ' + (state === 'active' ? 'approved' : '')} key={code}>
          <span className="upgrade-role-check"><Icon size={20}/></span>
          <span className="upgrade-role-copy"><b>{title}</b><small>{description}</small><span className={'upgrade-service-state ' + state}>{stateLabel(state, code)}</span>
            {latest?.reviewNote && (state !== 'active' || latest.isAmendment) && <small className="upgrade-card-review-note">توضیح مدیریت: {latest.reviewNote}</small>}
          </span>
          <button type="button" className="upgrade-service-select" disabled={disabled} onClick={() => openForm(code)}>
            {state === 'active' ? 'ویرایش پرونده' : state === 'changes_requested' ? 'اصلاح و ارسال مجدد' : state === 'rejected' ? 'ثبت مجدد' : state === 'pending' ? 'در انتظار بررسی' : 'درخواست مجوز'}
          </button>
        </article>;
      })}
    </div>
    {notice && <div className="upgrade-alert success"><CheckCircle2 size={16}/>{notice}</div>}
    {error && !selectedRole && <div className="upgrade-alert error"><XCircle size={16}/>{error}</div>}
    {!!snapshot?.requests.length && <div className="upgrade-request-history">
      <div className="upgrade-section-title"><b>سوابق پرونده‌ها</b><small>{snapshot.requests.length} نسخه اخیر</small></div>
      {snapshot.requests.map(request => <article className="upgrade-history-row" key={request._id}>
        <div><b>{request.organization?.name || 'پرونده صلاحیت فعالیت'}</b>
          <small>{request.requestedRoles.map(role => roleLabels[role] || role).join('، ')} · نسخه {request.version || 1}{request.isAmendment ? ' · ویرایش' : ''}</small>
          <small>{(request.documents ?? []).length} مدرک مستند · {request.submittedAt ? new Date(request.submittedAt).toLocaleDateString('fa-IR') : '—'}</small>
          {request.assignedBusinessCode && <small className="upgrade-business-code">{request.status === 'approved' && request.organizationStatus === 'approved' ? 'کد شناسایی کسب‌وکار:' : 'کد رزرو شده؛ در انتظار تکمیل تأیید:'} <bdi>{request.assignedBusinessCode}</bdi></small>}
          {!request.assignedBusinessCode && request.organization?.requestedBusinessCode && <small>کد پیشنهادی شما: <bdi>{request.organization.requestedBusinessCode}</bdi> · در انتظار تخصیص مدیریت</small>}
          {request.reviewNote && <small className="upgrade-review-note">نظر مدیریت: {request.reviewNote}</small>}
        </div>
        <span className={'upgrade-status ' + request.status}>{request.status === 'approved' ? <CheckCircle2 size={14}/> : request.status === 'rejected' ? <XCircle size={14}/> : <ClipboardList size={14}/>}
          {statusLabels[request.status] || request.status}</span>
      </article>)}
    </div>}

    {modalRole && <div className="qualification-modal-backdrop" onMouseDown={event => { if (event.target === event.currentTarget) closeForm(); }}>
      <section className="qualification-modal" role="dialog" aria-modal="true" aria-labelledby="qualification-modal-title">
        <header className="qualification-modal-header">
          <div><small>پرونده صلاحیت فعالیت</small><h2 id="qualification-modal-title">{editingRequest ? 'ویرایش و ارسال مجدد: ' : 'درخواست مجوز: '}{roleLabels[modalRole]}</h2>
            <p>{editingRequest ? 'نسخه جدید بر اساس پرونده قبلی ثبت می‌شود و پس از تأیید مدیریت جایگزین نسخه معتبر خواهد شد.' : 'اطلاعات را دقیق وارد و مدارک پشتیبان را بارگذاری کنید.'}</p>
          </div>
          <button type="button" className="qualification-modal-close" onClick={closeForm} disabled={busy || uploading.length > 0} aria-label="بستن"><X size={20}/></button>
        </header>
        <form onSubmit={submit}>
          <div className="qualification-modal-body">
            <div className="qualification-section-label">اطلاعات پایه پرونده</div>
            <div className="qualification-form-grid">
              <Field label="عنوان فعالیت یا نام مجموعه" value={organizationName} required onChange={setOrganizationName} wide/>
              {modalRole === 'business_owner' && !editingRequest && <label className="qualification-field wide">
                <span>اختصار پیشنهادی کسب‌وکار (۴ حرف انگلیسی) *</span>
                <input value={requestedBusinessCode} required maxLength={4} minLength={4} autoCapitalize="characters" autoComplete="off" placeholder="مثلاً EAGL" onChange={event => setRequestedBusinessCode(event.target.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0,4))}/>
                <small>این کد پیشنهادی شماست؛ مدیریت دهات پس از بررسی یکتایی آن را تأیید یا اصلاح می‌کند. پس از تخصیص، کد ثابت خواهد بود.</small>
              </label>}
              {modalRole === 'business_owner' && editingRequest && <small className="qualification-validation-hint">شناسه نهایی کسب‌وکار پس از تخصیص توسط مدیریت ثابت است و در ویرایش پرونده تغییر نمی‌کند.</small>}
              {modalRole === 'producer' && <>
                <div className="qualification-section-label wide">موقعیت جغرافیایی محل تولید</div>
                <SelectField label="استان محل تولید" value={details.siteProvinceCode} required onChange={v=>{setDetail('siteProvinceCode',v);setDetail('siteCityCode','');setDetail('latitude','');setDetail('longitude','');}} options={provinces.map(item=>[item.code,item.name] as [string,string])}/>
                <SelectField label="شهرستان محل تولید" value={details.siteCityCode} required disabled={!details.siteProvinceCode || cities.length===0} onChange={v=>{setDetail('siteCityCode',v);setDetail('latitude','');setDetail('longitude','');}} options={cities.map(item=>[item.code,item.name] as [string,string])}/>
                <Field label="نشانی محل تولید" value={details.siteAddress} wide onChange={v=>setDetail('siteAddress',v)}/>
                <div className="qualification-map-field wide">
                  <div className="qualification-map-heading"><b>موقعیت دقیق باغ، مزرعه یا محل تولید روی نقشه <i>*</i></b><small>پس از انتخاب استان و شهرستان، نقشه روی محدوده شهرستان متمرکز می‌شود. نقطه دقیق محل تولید را روی نقشه انتخاب کنید.</small></div>
                  <AddressMapPicker cityKey={details.siteProvinceCode+':'+details.siteCityCode} centerLatitude={producerCity?.latitude} centerLongitude={producerCity?.longitude} fallbackLatitude={producerProvince?.latitude} fallbackLongitude={producerProvince?.longitude} zoom={Number.isFinite(producerCity?.latitude)&&Number.isFinite(producerCity?.longitude)?14:9} location={producerLocation} disabled={!details.siteCityCode} onChange={point=>{setDetail('latitude',point.coordinates[1].toFixed(6));setDetail('longitude',point.coordinates[0].toFixed(6));}}/>
                  {!details.siteCityCode&&<small className="qualification-map-help">برای فعال شدن نقشه ابتدا استان و شهرستان محل تولید را انتخاب کنید.</small>}
                  {details.siteCityCode&&!producerLocation&&<small className="qualification-map-help">برای ثبت پرونده، انتخاب نقطه دقیق محل تولید روی نقشه الزامی است.</small>}
                </div>
              </>}
              {modalRole === 'driver' && <>
                <SelectField label="استان محل فعالیت" value={provinceCode} required options={provinces.map(p=>[p.code,p.name])}
                  onChange={v=>{setProvinceCode(v);setCityCode('');setOfficeCities([]);setDetail('latitude','');setDetail('longitude','');}}/>
                <SelectField label="شهر محل فعالیت" value={cityCode} required disabled={!driverProvince || !officeCities.length}
                  options={officeCities.map(c=>[c.code,c.name])} onChange={v=>{setCityCode(v);setDetail('latitude','');setDetail('longitude','');}}/>
                {(geoError || cityError) && <div className="qualification-validation-hint wide">فهرست {geoError?'استان‌ها':'شهرها'} در دسترس نیست. <button type="button" onClick={()=>setReloadGeo(n=>n+1)}>تلاش دوباره</button></div>}
                <Field label="نشانی محل فعالیت" value={address} onChange={setAddress} wide/>
                <div className="qualification-map-field wide">
                  <div className="qualification-map-heading"><b>موقعیت محل فعالیت روی نقشه <i>*</i></b></div>
                  {driverCity && driverProvince ? <AddressMapPicker key={provinceCode+':'+cityCode} cityKey={provinceCode+':'+cityCode}
                    centerLatitude={driverCity.latitude} centerLongitude={driverCity.longitude} zoom={13} zoomAnimation={false}
                    fallbackLatitude={driverProvince.latitude} fallbackLongitude={driverProvince.longitude} location={driverLocation}
                    onChange={point=>{setDetail('latitude',point.coordinates[1].toFixed(6));setDetail('longitude',point.coordinates[0].toFixed(6));}}/>
                    : <small className="qualification-map-help">ابتدا استان و شهر را انتخاب کنید تا نقشه نمایش داده شود.</small>}
                </div>
              </>}
              {modalRole !== 'business_owner' && modalRole !== 'producer' && modalRole !== 'driver' && <>
                <Field label="کد استان" value={provinceCode} onChange={setProvinceCode}/>
                <Field label="کد شهر" value={cityCode} onChange={setCityCode}/>
                <Field label="نشانی محل فعالیت" value={address} onChange={setAddress} wide/>
              </>}
            </div>
            <div className="qualification-form-grid">{renderRoleFields()}</div>
            <div className="qualification-section-label">مدارک و مستندات قابل استناد</div>
            <p className="qualification-evidence-note"><ShieldCheck size={15}/> فایل‌ها به‌صورت خصوصی ذخیره می‌شوند. فرمت مجاز PDF، JPG، PNG و WEBP و حداکثر حجم هر فایل ۱۰ مگابایت است. مدارک باید خوانا، معتبر و متعلق به متقاضی یا مجموعه باشند.</p>
            <div className="qualification-doc-grid">
              {slots.map(slot => {
                const existing = documents.find(doc => doc.documentType === slot.type);
                const busyUpload = uploading.includes(slot.type);
                return <label className={'qualification-doc-slot ' + (existing ? 'has-file' : '')} key={slot.type}>
                  <span className="qualification-doc-icon">{busyUpload ? <LoaderCircle className="spin" size={18}/> : existing ? <CheckCircle2 size={18}/> : <UploadCloud size={18}/>}</span>
                  <span className="qualification-doc-copy"><b>{documentLabels[slot.type]}{slot.required && <i> *</i>}</b><small>{existing ? existing.fileName : slot.hint || 'انتخاب فایل برای بارگذاری'}</small>
                    {existing && <em>{existing.verificationStatus === 'verified' ? 'تأییدشده در نسخه قبلی' : 'بارگذاری‌شده؛ در انتظار بررسی'}</em>}
                  </span>
                  <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" disabled={busy || busyUpload} onChange={event => void uploadDocument(slot.type,event)}/>
                </label>;
              })}
            </div>
            {missingLocalRequired.length > 0 && <small className="qualification-validation-hint">مدارک ستاره‌دار الزامی هستند.</small>}
            {modalRole === 'producer' && !hasProducerLandProof && <small className="qualification-validation-hint">حداقل یکی از سند مالکیت، اجاره‌نامه یا مجوز بهره‌برداری باید بارگذاری شود.</small>}
            {modalRole === 'producer' && !producerLocationReady && <small className="qualification-validation-hint">استان و شهرستان را انتخاب کنید و نقطه دقیق محل تولید را روی نقشه مشخص کنید.</small>}
            {modalRole === 'business_owner' && details.organizationType !== 'sole_proprietor' && !businessDocsReady && <small className="qualification-validation-hint">برای شرکت یا تعاونی، آگهی ثبت یا مجوز فعالیت الزامی است.</small>}
            {(modalRole === 'producer' || modalRole === 'business_owner') && !categorySelectionReady && <small className="qualification-validation-hint">حداقل یک دسته‌بندی فعال از فهرست مرکزی انتخاب کنید.</small>}
            {modalRole === 'business_owner' && !businessCodeReady && <small className="qualification-validation-hint">اختصار کسب‌وکار باید دقیقاً چهار حرف انگلیسی باشد؛ مانند EAGL.</small>}
            {modalRole === 'business_owner' && !businessLocationReady && <small className="qualification-validation-hint">استان، شهر، نشانی و نقطه دقیق دفتر روی نقشه الزامی است.</small>}
            {modalRole === 'business_owner' && !businessWarehouseReady && <small className="qualification-validation-hint">برای انبار متفاوت، استان، شهر، نشانی و نقطه دقیق انبار روی نقشه را تکمیل کنید.</small>}
            <div className="qualification-form-grid">
              <TextAreaField label="شرح فعالیت و زمینه همکاری" value={activityDescription} required onChange={setActivityDescription} rows={4} hint="حداقل ۱۰ نویسه؛ توضیح دقیق فعالیت، ظرفیت و محدوده خدمات."/>
              <TextAreaField label="توضیحات تکمیلی برای مدیریت (اختیاری)" value={applicantNote} onChange={setApplicantNote} rows={2}/>
            </div>
            {!driverReady && <small className="qualification-validation-hint">استان، شهر، نقطه روی نقشه، تاریخ گواهینامه و بیمه و حداقل یک استان قابل حمل را مشخص کنید.</small>}
            {error && <div className="upgrade-alert error"><XCircle size={16}/>{error}</div>}
          </div>
          <footer className="qualification-modal-footer">
            <p><ShieldCheck size={15}/> {editingRequest ? 'نسخه تأییدشده قبلی تا تصمیم مدیریت معتبر می‌ماند.' : 'ثبت درخواست به معنی صدور مجوز نیست؛ دسترسی فقط پس از تأیید مدیریت فعال می‌شود.'}</p>
            <div><button type="button" className="qualification-cancel" onClick={closeForm} disabled={busy || uploading.length > 0}>انصراف</button>
              <button type="submit" className="qualification-submit" disabled={busy || uploading.length > 0 || missingLocalRequired.length > 0 || !driverReady || !roleSpecificReady || !producerLocationReady || !businessDocsReady || !categorySelectionReady || !businessCodeReady || !businessLocationReady || !businessWarehouseReady}>
                {busy ? <LoaderCircle className="spin" size={17}/> : <FileCheck2 size={17}/>}
                {busy ? 'در حال ثبت پرونده...' : editingRequest ? 'ثبت نسخه جدید برای تأیید' : 'ارسال پرونده برای بررسی'}
              </button>
            </div>
          </footer>
        </form>
      </section>
    </div>}
  </section>;
}
