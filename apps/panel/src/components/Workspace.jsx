import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, ClipboardList, LogOut, MapPin, Plus, RefreshCw, Save, ShieldAlert, ShieldCheck, Truck } from 'lucide-react';
import RoleDashboard from './RoleDashboard';
import ProducerWorkspace from './ProducerWorkspace';
import { api, coreApi } from '../lib/api';
import { startCoreMemberLogin } from '../lib/sso';
const emptyProfile = { displayName: '', providerKind: 'person', providerCategory: 'general', qualificationData: {}, credentials: [], organizationId: '', serviceTypes: '', skills: '', biography: '', provinceCode: '', cityCode: '', latitude: '', longitude: '', radiusKm: 50, capacity: 1 };
const profileStatusLabels = { draft: 'پیش‌نویس', pending_review: 'در انتظار بررسی', approved: 'تأییدشده', rejected: 'نیازمند اصلاح', suspended: 'تعلیق‌شده' };

function profileToForm(profile, fallbackCategory = 'general') {
  const qualificationData = profile?.qualificationData ?? {};
  return {
    displayName: profile?.displayName ?? '',
    providerKind: profile?.providerKind ?? 'person',
    providerCategory: profile?.providerCategory ?? fallbackCategory,
    qualificationData: {
      ...qualificationData,
      products: Array.isArray(qualificationData.products) ? qualificationData.products.join(', ') : (qualificationData.products ?? ''),
    },
    credentials: (profile?.credentials ?? []).map(item => ({
      ...item,
      expiresAt: item.expiresAt ? String(item.expiresAt).slice(0, 10) : '',
    })),
    organizationId: profile?.organizationId ?? '',
    serviceTypes: (profile?.serviceTypes ?? []).join(', '),
    skills: (profile?.skills ?? []).join(', '),
    biography: profile?.biography ?? '',
    provinceCode: profile?.serviceAreas?.[0]?.provinceCode ?? '',
    cityCode: profile?.serviceAreas?.[0]?.cityCode ?? '',
    latitude: profile?.serviceAreas?.[0]?.latitude ?? '',
    longitude: profile?.serviceAreas?.[0]?.longitude ?? '',
    radiusKm: profile?.serviceAreas?.[0]?.radiusKm ?? 50,
    capacity: profile?.capacity ?? 1,
  };
}

function profileValidationError(form) {
  const serviceTypes = String(form.serviceTypes ?? '').split(',').map(value => value.trim()).filter(Boolean);
  if (!serviceTypes.length) return 'حداقل یک نوع خدمت قابل ارائه ثبت کنید.';
  const hasArea = Boolean(String(form.provinceCode ?? '').trim() || String(form.cityCode ?? '').trim() ||
    (form.latitude !== '' && form.latitude != null && form.longitude !== '' && form.longitude != null));
  if (!hasArea) return 'برای پرونده، حداقل استان، شهر یا مختصات محدوده فعالیت را مشخص کنید.';
  const data = form.qualificationData ?? {};
  const privateKey = value => typeof value === 'string' && value.startsWith('provider-credentials/');
  if (form.providerCategory === 'transport') {
    if (!String(data.vehicleType ?? '').trim() || !Number.isInteger(Number(data.manufactureYear)) ||
      Number(data.manufactureYear) < 1950 || Number(data.manufactureYear) > new Date().getFullYear() + 1 ||
      !Number.isFinite(Number(data.capacityKg)) || Number(data.capacityKg) <= 0 ||
      !privateKey(data.vehicleCardStorageKey) || !privateKey(data.drivingLicenseStorageKey)) {
      return 'برای حمل‌ونقل، نوع خودرو، سال ساخت، ظرفیت و کلید خصوصی کارت خودرو و گواهینامه را تکمیل کنید.';
    }
  }
  if (form.providerCategory === 'producer') {
    const products = String(data.products ?? '').split(',').map(value => value.trim()).filter(Boolean);
    if (!products.length || !Number.isFinite(Number(data.farmAreaHectares)) || Number(data.farmAreaHectares) <= 0) {
      return 'برای تولیدکننده، حداقل یک محصول و مساحت مثبت مزرعه یا باغ لازم است.';
    }
  }
  if (form.providerCategory === 'inspector' && (!/^\d{10}$/.test(String(data.nationalId ?? '')) ||
    !form.credentials.some(item => privateKey(item.storageKey)))) {
    return 'برای بازرس، کد ملی ده‌رقمی و حداقل یک مدرک دارای کلید فایل خصوصی لازم است.';
  }
  if (form.providerCategory === 'specialist' && (!String(data.specialty ?? '').trim() ||
    !form.credentials.some(item => privateKey(item.storageKey)))) {
    return 'برای خدمات تخصصی، عنوان تخصص و حداقل یک مدرک دارای کلید فایل خصوصی لازم است.';
  }
  if (form.providerCategory === 'warehouse' && (!String(data.storageType ?? '').trim() ||
    !Number.isFinite(Number(data.capacityTons)) || Number(data.capacityTons) <= 0)) {
    return 'برای انبارداری، نوع فضای نگهداری و ظرفیت مثبت به تن لازم است.';
  }
  return '';
}

function buildQualificationData(category, source = {}) {
  const data = { ...source };
  const numeric = key => data[key] === '' || data[key] == null ? undefined : Number(data[key]);
  if (category === 'transport') {
    return { ...data, manufactureYear: numeric('manufactureYear'), capacityKg: numeric('capacityKg'), refrigerated: Boolean(data.refrigerated) };
  }
  if (category === 'producer') {
    return {
      ...data,
      products: String(data.products ?? '').split(',').map(value => value.trim()).filter(Boolean),
      farmAreaHectares: numeric('farmAreaHectares'),
    };
  }
  if (category === 'warehouse') return { ...data, capacityTons: numeric('capacityTons') };
  return data;
}

export default function Workspace({ token, onLogout }) {
  const [profiles, setProfiles] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [producerOrganizations, setProducerOrganizations] = useState([]);
  const [producerOrganizationId, setProducerOrganizationId] = useState('');
  const [producerPermissionsOpen, setProducerPermissionsOpen] = useState(false);
  const [access, setAccess] = useState(null);
  const [activeRole, setActiveRole] = useState('');
  const [showRoleDashboard, setShowRoleDashboard] = useState(true);
  const [assignments, setAssignments] = useState([]);
  const [listings, setListings] = useState([]);
  const [profileForm, setProfileForm] = useState(emptyProfile);
  const [listingForm, setListingForm] = useState({ serviceCode: '', title: '', pricingModel: 'negotiable', amountMinor: '', minimumAmountMinor: '', unitCode: '', minimumQuantity: '', maximumQuantity: '', effectiveFrom: '', effectiveTo: '', currencyCode: 'IRR' });
  const [selectedProfile, setSelectedProfile] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [accessDenied, setAccessDenied] = useState(false);
  const [sessionExpired, setSessionExpired] = useState(false);
  const [quoteDrafts, setQuoteDrafts] = useState({});
  const profileSelection = useRef({ role: '', id: null, editing: false });
  profileSelection.current = { role: activeRole, id: selectedProfile?._id, editing: !showRoleDashboard };

  const load = useCallback(async () => {
    setBusy(true); setError(''); setAccessDenied(false); setSessionExpired(false);
    let serviceAccessConfirmed = false;
    try {
      // Check workspace entitlement first; 403 means missing permission, not an SSO failure.
      const profileData = await api('/providers/me', { token });
      serviceAccessConfirmed = true;
      // Resolve access independently of optional legacy job/listing data. Drivers do not
      // need listing-management capability to enter the logistics workspace.
      const memberProfiles = Array.isArray(profileData) ? profileData : [];
      const accessData = await api('/providers/me/access', { token });
      setProfiles(memberProfiles);
      setAccess(accessData);
      const [assignmentsResult, listingsResult, organizationsResult] = await Promise.allSettled([
        api('/assignments', { token }),
        api('/providers/me/listings', { token }),
        coreApi('/identity/member/organizations', token),
      ]);
      const failures=[assignmentsResult,listingsResult,organizationsResult].filter(result=>result.status==='rejected');
      const unauthorized=failures.find(result=>result.reason?.status===401);
      if(unauthorized) throw unauthorized.reason;
      const assignmentData=assignmentsResult.status==='fulfilled'?assignmentsResult.value:[];
      const listingData=listingsResult.status==='fulfilled'?listingsResult.value:[];
      const organizationData=organizationsResult.status==='fulfilled'?organizationsResult.value:[];
      setAssignments(Array.isArray(assignmentData) ? assignmentData : []);
      setListings(Array.isArray(listingData) ? listingData : []);
      const approvedOrganizations = Array.isArray(organizationData) ? organizationData.filter(item => item.status === 'approved') : [];
      setOrganizations(approvedOrganizations);
      const producerRows = accessData?.roles?.producer
        ? await Promise.all(approvedOrganizations.filter(item => item.type === 'producer').map(async organization => {
            try {
              const authorization = await api('/providers/me/producer-authorization/' + organization.id, { token });
              return { organization, authorization, error: null };
            } catch (reason) {
              return { organization, authorization: null, error: reason.message || 'خطا در بررسی مجوز تولیدکنندگی' };
            }
          }))
        : [];
      setProducerOrganizations(producerRows);
      const query = new URLSearchParams(window.location.search);
      const requestedOrganizationCode = query.get('organizationCode')?.trim().toLowerCase();
      const requestedProviderCategory = query.get('providerCategory')?.trim();
      const requestedOrganization = approvedOrganizations.find(item => String(item.code ?? '').toLowerCase() === requestedOrganizationCode);
      const selection = profileSelection.current;
      const matching = memberProfiles.filter(item => selection.role === 'driver' ? item.providerCategory === 'transport' : selection.role === 'inspector' ? item.providerCategory === 'inspector' : selection.role === 'warehouse' ? item.providerCategory === 'warehouse' : selection.role === 'producer' ? item.providerCategory === 'producer' : selection.role === 'serviceProvider' ? ['general', 'specialist'].includes(item.providerCategory) : true);
      const first = matching.find(item => item._id === selection.id) ?? matching[0] ?? null;
      if (first) {
        setSelectedProfile(first);
        setProfileForm({ ...profileToForm(first), organizationId: first.organizationId ?? requestedOrganization?.id ?? '' });
      } else if (selection.editing) {
        setSelectedProfile(null);
      } else if (requestedOrganization || requestedProviderCategory === 'producer') {
        setProfileForm(current => ({
          ...current,
          ...(requestedOrganization ? { organizationId: requestedOrganization.id } : {}),
          ...(requestedProviderCategory === 'producer' ? { providerCategory: 'producer' } : {}),
        }));
      }
    } catch (reason) {
      if (reason.status === 401) {
        setSessionExpired(true);
        setError('نشست ورود شما معتبر نیست یا منقضی شده است. برای ورود مجدد، دکمه زیر را انتخاب کنید.');
      } else if (reason.status === 403 && !serviceAccessConfirmed) {
        setAccessDenied(true);
        setError('حساب شما وارد شده است، اما مجوز ورود به فضای کاری سرویس‌دهندگان هنوز فعال نیست.');
      } else {
        setError(reason.message || 'دریافت اطلاعات فضای کاری ناموفق بود.');
      }
    } finally { setBusy(false); }
  }, [token]);
  useEffect(() => { load(); }, [load]);

  const roleFlags = {
    producer: Boolean(access?.roles?.producer || profiles.some(item => item.providerCategory === 'producer')),
    driver: Boolean(access?.roles?.driver || profiles.some(item => item.providerCategory === 'transport')),
    inspector: Boolean(access?.roles?.inspector || profiles.some(item => item.providerCategory === 'inspector')),
    warehouse: profiles.some(item => item.providerCategory === 'warehouse'),
    serviceProvider: Boolean(profiles.some(item => ['general', 'specialist'].includes(item.providerCategory)) ||
      (access?.roles?.serviceProvider && !profiles.some(item => item.providerCategory === 'warehouse'))),
  };
  const availableRoles = Object.keys(roleFlags).filter(key => roleFlags[key]);
  const hasRoleWorkspace = availableRoles.length > 0;
  const approvedProducerOrganizations = producerOrganizations.filter(({ authorization }) =>
    authorization?.approved === true && (authorization.productCategoryCodes ?? []).length > 0);
  const requestedOrganizationCode = new URLSearchParams(window.location.search).get('organizationCode')?.trim().toLowerCase();
  const producerWorkspaceOrganization = approvedProducerOrganizations.find(({ organization }) => organization.id === producerOrganizationId)?.organization
    || approvedProducerOrganizations.find(({ organization }) => String(organization.code ?? '').toLowerCase() === requestedOrganizationCode)?.organization
    || approvedProducerOrganizations[0]?.organization;

  useEffect(() => {
    if (!hasRoleWorkspace) return;
    if (!activeRole || (activeRole !== 'overview' && !roleFlags[activeRole])) {
      const requestedRole = new URLSearchParams(window.location.search).get('providerCategory') === 'producer' && roleFlags.producer ? 'producer' : '';
      setActiveRole(requestedRole || (availableRoles.length === 1 ? availableRoles[0] : 'overview'));
      setShowRoleDashboard(true);
    }
  }, [access, profiles, activeRole]);

  function selectRole(role) {
    if (role !== 'overview' && !roleFlags[role]) return;
    setActiveRole(role);
    setShowRoleDashboard(true);
    setProducerPermissionsOpen(false);
    setError('');
    setMessage('');
  }

  async function saveProfile(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const result = await api('/providers/me', { token, method: 'PUT', body: {
        displayName: profileForm.displayName, providerKind: profileForm.providerKind,
        providerCategory: profileForm.providerCategory,
        qualificationData: buildQualificationData(profileForm.providerCategory, profileForm.qualificationData),
        credentials: profileForm.credentials.filter(item => item.title?.trim()).map(item => ({
          title: item.title.trim(),
          ...(item.issuer?.trim() ? { issuer: item.issuer.trim() } : {}),
          ...(item.credentialNumber?.trim() ? { credentialNumber: item.credentialNumber.trim() } : {}),
          ...(item.expiresAt ? { expiresAt: new Date(item.expiresAt).toISOString() } : {}),
          ...(item.storageKey?.trim() ? { storageKey: item.storageKey.trim() } : {}),
        })),
        ...(profileForm.organizationId ? { organizationId: profileForm.organizationId } : {}),
        serviceTypes: profileForm.serviceTypes.split(',').map(value => value.trim()).filter(Boolean),
        skills: profileForm.skills.split(',').map(value => value.trim()).filter(Boolean),
        biography: profileForm.biography, capacity: Number(profileForm.capacity),
        serviceAreas: [{ provinceCode: profileForm.provinceCode || undefined, cityCode: profileForm.cityCode || undefined, ...(profileForm.latitude !== '' && profileForm.longitude !== '' ? { latitude: Number(profileForm.latitude), longitude: Number(profileForm.longitude), radiusKm: Number(profileForm.radiusKm) } : {}) }],
      }});
      setSelectedProfile(result); setProfiles(current => [result, ...current.filter(item => item._id !== result._id)]);
      setMessage('پیش‌نویس پروفایل ذخیره شد.');
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function submitProfile() {
    if (!selectedProfile?._id) return;
    const validationMessage = profileValidationError(profileForm);
    if (validationMessage) { setError(validationMessage); return; }
    setBusy(true); setError(''); setMessage('');
    try { const result = await api('/providers/me/' + selectedProfile._id + '/submit', { token, method: 'POST' }); setSelectedProfile(result); setMessage('پروفایل برای بررسی ارسال شد.'); await load(); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function createListing(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      await api('/providers/me/listings', { token, method: 'POST', body: { ...listingForm, profileId: selectedProfile?._id, ...(listingForm.amountMinor !== '' ? { amountMinor: Number(listingForm.amountMinor) } : {}), ...(listingForm.minimumAmountMinor !== '' ? { minimumAmountMinor: Number(listingForm.minimumAmountMinor) } : {}), ...(listingForm.minimumQuantity !== '' ? { minimumQuantity: Number(listingForm.minimumQuantity) } : {}), ...(listingForm.maximumQuantity !== '' ? { maximumQuantity: Number(listingForm.maximumQuantity) } : {}), ...(listingForm.effectiveFrom ? { effectiveFrom: new Date(listingForm.effectiveFrom).toISOString() } : {}), ...(listingForm.effectiveTo ? { effectiveTo: new Date(listingForm.effectiveTo).toISOString() } : {}) } });
      setMessage('خدمت جدید ثبت شد.'); setListingForm({ serviceCode: '', title: '', pricingModel: 'negotiable', amountMinor: '', minimumAmountMinor: '', unitCode: '', minimumQuantity: '', maximumQuantity: '', effectiveFrom: '', effectiveTo: '', currencyCode: 'IRR' }); await load();
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function submitQuote(id, draftOverride) {
    const draft = draftOverride || quoteDrafts[id] || {};
    if (!Number.isSafeInteger(Number(draft.amountMinor)) || Number(draft.amountMinor) <= 0) { setError('مبلغ پیشنهاد قیمت باید عدد صحیح مثبت باشد.'); return; }
    setBusy(true); setError(''); setMessage('');
    try {
      await api('/assignments/' + id + '/quote', { token, method: 'POST', body: { amountMinor: Number(draft.amountMinor), currencyCode: draft.currencyCode || 'IRR', unitCode: draft.unitCode || undefined, note: draft.note || undefined } });
      setMessage('پیشنهاد قیمت برای درخواست ثبت شد.'); await load();
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function respond(id, action) {
    setBusy(true); setError(''); setMessage('');
    try { await api('/assignments/' + id + '/' + action, { token, method: 'POST' }); setMessage(action === 'accept' ? 'مأموریت پذیرفته شد.' : 'پیشنهاد رد شد.'); await load(); }
    catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }
  async function updateJob(id, status) {
    setBusy(true); setError(''); setMessage('');
    try {
      const proofs = status === 'completed' ? [{ storageKey: window.prompt('کلید فایل مدرک انجام (service-proofs/شناسه-عضو/...)') || '' }] : [];
      await api('/assignments/' + id + '/status', { token, method: 'PATCH', body: { status, ...(proofs.length ? { proofs } : {}) } });
      setMessage('وضعیت مأموریت به‌روزرسانی شد.'); await load();
    } catch (reason) { setError(reason.message); }
    finally { setBusy(false); }
  }

  async function reauthenticate() {
    setError('');
    try { await startCoreMemberLogin(); }
    catch (reason) { setError(reason.message || 'شروع ورود مجدد ناموفق بود.'); }
  }

  function openProducerWorkspace(organization) {
    if (!approvedProducerOrganizations.some(row => row.organization.id === organization.id)) return;
    setProducerOrganizationId(organization.id);
    selectRole('producer');
  }

  function openProfileWorkspace(roleOverride) {
    const role = roleOverride || activeRole;
    const category = role === 'driver' ? 'transport'
      : role === 'inspector' ? 'inspector'
        : role === 'warehouse' ? 'warehouse'
          : role === 'producer' ? 'producer' : 'general';
    const target = profiles.find(item => item.providerCategory === category) || (role === 'serviceProvider' ? profiles.find(item => item.providerCategory === 'specialist') : null);
    setActiveRole(role);
    setError('');
    setMessage('');
    if (target) {
      setSelectedProfile(target);
      setProfileForm(profileToForm(target, category));
    } else {
      setSelectedProfile(null);
      setProfileForm({ ...emptyProfile, providerCategory: category });
    }
    setShowRoleDashboard(false);
    setProducerPermissionsOpen(false);
  }

  function updateQualification(key, value) {
    setProfileForm(current => ({
      ...current,
      qualificationData: { ...(current.qualificationData ?? {}), [key]: value },
    }));
  }

  function updateCredential(index, key, value) {
    setProfileForm(current => ({
      ...current,
      credentials: current.credentials.map((item, rowIndex) => rowIndex === index ? { ...item, [key]: value } : item),
    }));
  }

  if (accessDenied) {
    return <main className="login-page"><section className="login-card access-denied-card">
      <div className="brand"><span className="brand-icon"><ShieldAlert size={22}/></span><div><strong>دهات</strong><small>فضای کاری ارائه‌دهندگان خدمات</small></div></div>
      <span className="eyebrow">SERVICE ACCESS</span>
      <h1>دسترسی پنل سرویس‌دهندگان همگام نشده است</h1>
      <p className="muted">ورود به حساب مرکزی موفق بوده، اما هسته دهات هنوز مجوز مستقل ورود به پنل سرویس‌دهندگان را برای این نشست تأیید نکرده است.</p>
      <div className="login-hint"><ShieldCheck size={18}/><span>نقش «تولیدکننده» و مجوز ورود به پنل سرویس‌دهندگان دو مجوز جداگانه‌اند. اگر درخواست تولیدکنندگی شما تأیید شده و در حساب کاربری فعال است، درخواست جدید ثبت نکنید؛ دسترسی باید در هسته دهات با سازمان تأییدشده همگام شود. پس از اصلاح، «بررسی مجدد دسترسی» را انتخاب کنید.</span></div>
      <div className="access-denied-actions">
        <a className="primary full" href="/account">مشاهده وضعیت مجوزهای حساب <ArrowLeft size={17}/></a>
        <button className="secondary full" onClick={load}>بررسی مجدد دسترسی</button>
        <a className="secondary full" href="/workspace">بازگشت به فضای کاری دهات</a>
        <button className="ghost full" onClick={onLogout}><LogOut size={16}/> خروج از حساب</button>
      </div>
    </section></main>;
  }

  if (sessionExpired) {
    return <main className="login-page"><section className="login-card access-denied-card">
      <div className="brand"><span className="brand-icon"><ShieldAlert size={22}/></span><div><strong>دهات</strong><small>فضای کاری ارائه‌دهندگان خدمات</small></div></div>
      <span className="eyebrow">SESSION EXPIRED</span>
      <h1>نشست ورود نیاز به تمدید دارد</h1>
      <p className="muted">{error || 'نشست مرکزی معتبر نیست یا منقضی شده است.'}</p>
      <div className="access-denied-actions">
        <button className="primary full" onClick={reauthenticate}>ورود مجدد با حساب دهات <ArrowLeft size={17}/></button>
        <button className="ghost full" onClick={onLogout}><LogOut size={16}/> خروج از حساب</button>
      </div>
    </section></main>;
  }

  if (busy && access === null) {
    return <main className="workspace"><section className="panel role-empty"><ShieldCheck size={28}/><strong>در حال بررسی مجوزهای فعال حساب شما...</strong><p>محیط کاری متناسب با نقش‌های تأییدشده در حال آماده‌سازی است.</p></section></main>;
  }

  if (activeRole === 'producer' && roleFlags.producer && showRoleDashboard && !producerPermissionsOpen && producerWorkspaceOrganization) {
    return <ProducerWorkspace
      key={producerWorkspaceOrganization.id}
      token={token}
      organization={producerWorkspaceOrganization}
      organizations={approvedProducerOrganizations.map(row => row.organization)}
      onSelectOrganization={setProducerOrganizationId}
      roles={roleFlags}
      onSelectRole={selectRole}
      onOpenPermissions={() => setProducerPermissionsOpen(true)}
      onLogout={onLogout}
    />;
  }

  const setupOnlyRole = ['driver', 'inspector', 'warehouse'].includes(activeRole);
  const roleProfiles = profiles
    .filter(item => activeRole === 'driver' ? item.providerCategory === 'transport'
      : activeRole === 'inspector' ? item.providerCategory === 'inspector'
        : activeRole === 'warehouse' ? item.providerCategory === 'warehouse'
          : activeRole === 'serviceProvider' ? !['producer', 'transport', 'inspector', 'warehouse'].includes(item.providerCategory) : activeRole === 'producer' ? item.providerCategory === 'producer' : true);
  const roleProfileIds = new Set(roleProfiles.map(item => String(item._id)));
  const visibleListings = listings.filter(item => !hasRoleWorkspace || roleProfileIds.has(String(item.providerProfileId?._id ?? item.providerProfileId ?? item.profileId?._id ?? item.profileId)));
  const visibleAssignments = assignments.filter(item => roleProfileIds.has(String(item.providerProfileId?._id ?? item.providerProfileId)));
  const profileEditable = !selectedProfile || ['draft', 'rejected'].includes(selectedProfile.status);
  const qualificationData = profileForm.qualificationData ?? {};

  const profileContent = <>
    <section className="welcome"><div><h1>{activeRole === 'driver' ? 'پرونده حمل‌ونقل' : activeRole === 'inspector' ? 'پرونده نظارت و بازرسی' : activeRole === 'warehouse' ? 'پرونده انبارداری' : activeRole === 'producer' ? 'پرونده تولیدکننده' : 'مدیریت خدمات تخصصی'}</h1><p>مشخصات، صلاحیت و محدوده فعالیت را مدیریت کنید.</p></div><div className="welcome-mark"><ShieldCheck size={32}/></div></section>
    {message && <div className="notice">{message}</div>}{error && <div className="alert">{error}</div>}
    <section className="stats"><div className="stat"><BriefcaseBusiness/><span>پروفایل‌ها</span><strong>{roleProfiles.length}</strong></div><div className="stat"><ClipboardList/><span>مأموریت‌ها</span><strong>{visibleAssignments.length}</strong></div><div className="stat"><ShieldCheck/><span>خدمات فعال</span><strong>{visibleListings.length}</strong></div></section>
    <div className="content-grid">
      <section className="panel"><div className="section-title"><div><h2>پروفایل ارائه‌دهنده</h2><p>مشخصات، مهارت‌ها و محدوده فعالیت</p></div><span className={'status ' + (selectedProfile?.status || 'draft')}>{profileStatusLabels[selectedProfile?.status] || 'پیش‌نویس'}</span></div>
        {roleProfiles.length>1&&<label className="profile-switch">انتخاب پرونده
          <select value={selectedProfile?._id||''} onChange={event=>{const next=roleProfiles.find(item=>item._id===event.target.value);if(next){setSelectedProfile(next);setProfileForm(profileToForm(next));}}}>
            {roleProfiles.map(item=><option key={item._id} value={item._id}>{item.displayName} · {item.providerCategory} · {item.status}</option>)}
          </select>
        </label>}
        <form className="provider-profile-form" onSubmit={saveProfile}>
          <fieldset className="provider-fieldset" disabled={!profileEditable}>
            <div className="form-grid">
              <label className="wide">نام نمایشی ارائه‌دهنده
                <input required minLength="2" value={profileForm.displayName} onChange={e=>setProfileForm({...profileForm,displayName:e.target.value})} placeholder="مثلاً شرکت حمل‌ونقل دشت سبز"/>
              </label>
              <label>نوع ارائه‌دهنده
                <select value={profileForm.providerKind} onChange={e=>setProfileForm({...profileForm,providerKind:e.target.value})}>
                  <option value="person">شخص حقیقی</option><option value="organization">سازمان</option>
                </select>
              </label>
              <label>سازمان دارای عضویت فعال
                <select value={profileForm.organizationId} onChange={e=>setProfileForm({...profileForm,organizationId:e.target.value})}>
                  <option value="">پروفایل شخصی</option>{organizations.map(item=><option key={item.id} value={item.id}>{item.name} · {item.code}</option>)}
                </select>
              </label>
              <label>حوزه تخصصی
                <select disabled={hasRoleWorkspace && (activeRole !== 'serviceProvider')} value={profileForm.providerCategory} onChange={e=>setProfileForm({...profileForm,providerCategory:e.target.value,qualificationData:{}})}>
                  <option value="general">خدمات عمومی</option>{(!hasRoleWorkspace || activeRole === 'driver') && <option value="transport">حمل‌ونقل</option>}{(!hasRoleWorkspace || activeRole === 'producer') && <option value="producer">تولیدکننده</option>}{(!hasRoleWorkspace || activeRole === 'inspector') && <option value="inspector">بازرس و ناظر</option>}<option value="specialist">خدمات تخصصی</option>{(!hasRoleWorkspace || activeRole === 'warehouse') && <option value="warehouse">انبارداری و سردخانه</option>}
                </select>
              </label>
              <label>ظرفیت هم‌زمان مأموریت
                <input type="number" min="1" value={profileForm.capacity} onChange={e=>setProfileForm({...profileForm,capacity:e.target.value})}/>
              </label>
              <label className="wide">کد خدمات قابل ارائه
                <input required placeholder="مثلاً transport.local, transport.refrigerated" value={profileForm.serviceTypes} onChange={e=>setProfileForm({...profileForm,serviceTypes:e.target.value})}/>
                <small>کدهای خدمات را با ویرگول جدا کنید؛ هر کد برای تطبیق درخواست‌ها استفاده می‌شود.</small>
              </label>
              <label className="wide">مهارت‌ها و توانمندی‌ها
                <input placeholder="حمل محصولات کشاورزی، حمل سردخانه‌ای، بارگیری..." value={profileForm.skills} onChange={e=>setProfileForm({...profileForm,skills:e.target.value})}/>
              </label>
            </div>

            <section className="provider-subsection">
              <div className="provider-subsection-heading"><div><strong>محدوده جغرافیایی فعالیت</strong><small>استان، شهر و شعاعی که امکان ارائه خدمت دارید.</small></div><MapPin size={19}/></div>
              <div className="form-grid">
                <label>کد استان<input value={profileForm.provinceCode} onChange={e=>setProfileForm({...profileForm,provinceCode:e.target.value})}/></label>
                <label>کد شهر<input value={profileForm.cityCode} onChange={e=>setProfileForm({...profileForm,cityCode:e.target.value})}/></label>
                <label>عرض جغرافیایی<input type="number" step="any" min="-90" max="90" value={profileForm.latitude} onChange={e=>setProfileForm({...profileForm,latitude:e.target.value})}/></label>
                <label>طول جغرافیایی<input type="number" step="any" min="-180" max="180" value={profileForm.longitude} onChange={e=>setProfileForm({...profileForm,longitude:e.target.value})}/></label>
                <label>شعاع پوشش (کیلومتر)<input type="number" min="1" max="1000" value={profileForm.radiusKm} onChange={e=>setProfileForm({...profileForm,radiusKm:e.target.value})}/></label>
              </div>
            </section>

            <section className="provider-subsection">
              <div className="provider-subsection-heading"><div><strong>اطلاعات صلاحیت تخصصی</strong><small>فیلدهای زیر با توجه به حوزه فعالیت تغییر می‌کنند.</small></div><ShieldCheck size={19}/></div>
              {profileForm.providerCategory === 'transport' && <div className="form-grid">
                <label>نوع وسیله نقلیه
                  <select required value={qualificationData.vehicleType ?? ''} onChange={e=>updateQualification('vehicleType',e.target.value)}>
                    <option value="">انتخاب وسیله نقلیه</option><option value="motorcycle">موتورسیکلت</option><option value="sedan">سواری</option><option value="pickup">وانت</option><option value="van">ون</option><option value="truck">کامیون</option><option value="refrigerated-truck">کامیون یخچال‌دار</option><option value="other">سایر</option>
                  </select>
                </label>
                <label>سال ساخت<input required type="number" min="1950" max={new Date().getFullYear()+1} value={qualificationData.manufactureYear ?? ''} onChange={e=>updateQualification('manufactureYear',e.target.value)}/></label>
                <label>ظرفیت حمل (کیلوگرم)<input required type="number" min="1" value={qualificationData.capacityKg ?? ''} onChange={e=>updateQualification('capacityKg',e.target.value)}/></label>
                <label className="provider-check-field"><input type="checkbox" checked={Boolean(qualificationData.refrigerated)} onChange={e=>updateQualification('refrigerated',e.target.checked)}/><span>خودرو یخچال‌دار است</span></label>
                <label className="wide">کلید فایل کارت خودرو
                  <input required value={qualificationData.vehicleCardStorageKey ?? ''} onChange={e=>updateQualification('vehicleCardStorageKey',e.target.value)} placeholder="provider-credentials/..."/>
                </label>
                <label className="wide">کلید فایل گواهینامه رانندگی
                  <input required value={qualificationData.drivingLicenseStorageKey ?? ''} onChange={e=>updateQualification('drivingLicenseStorageKey',e.target.value)} placeholder="provider-credentials/..."/>
                </label>
              </div>}
              {profileForm.providerCategory === 'producer' && <div className="form-grid">
                <label className="wide">محصولات قابل عرضه<input required value={qualificationData.products ?? ''} onChange={e=>updateQualification('products',e.target.value)} placeholder="خیار، گوجه‌فرنگی، مرکبات"/></label>
                <label>مساحت مزرعه یا باغ (هکتار)<input required type="number" min="0.01" step="0.01" value={qualificationData.farmAreaHectares ?? ''} onChange={e=>updateQualification('farmAreaHectares',e.target.value)}/></label>
              </div>}
              {profileForm.providerCategory === 'inspector' && <div className="form-grid">
                <label>کد ملی بازرس<input required inputMode="numeric" maxLength="10" value={qualificationData.nationalId ?? ''} onChange={e=>updateQualification('nationalId',e.target.value)} placeholder="۱۰ رقم"/></label>
              </div>}
              {profileForm.providerCategory === 'specialist' && <div className="form-grid">
                <label className="wide">عنوان تخصص<input required value={qualificationData.specialty ?? ''} onChange={e=>updateQualification('specialty',e.target.value)} placeholder="مثلاً کارشناس آبیاری قطره‌ای"/></label>
              </div>}
              {profileForm.providerCategory === 'warehouse' && <div className="form-grid">
                <label>نوع فضای نگهداری<input required value={qualificationData.storageType ?? ''} onChange={e=>updateQualification('storageType',e.target.value)} placeholder="سردخانه، انبار خشک..."/></label>
                <label>ظرفیت (تن)<input required type="number" min="0.01" step="0.01" value={qualificationData.capacityTons ?? ''} onChange={e=>updateQualification('capacityTons',e.target.value)}/></label>
              </div>}
              {profileForm.providerCategory === 'general' && <p className="provider-helper">برای خدمات عمومی، مهارت‌ها و کد خدمات را تکمیل کنید. در صورت نیاز می‌توانید مدارک پشتیبان را در بخش بعد اضافه کنید.</p>}
            </section>

            <section className="provider-subsection">
              <div className="provider-subsection-heading">
                <div><strong>مدارک و گواهی‌ها</strong><small>مدارک صلاحیت را به پرونده پیوست کنید؛ فایل‌ها باید ابتدا در فضای ذخیره‌سازی خصوصی بارگذاری شده باشند.</small></div>
                <button type="button" className="secondary small" onClick={()=>setProfileForm(current=>({...current,credentials:[...current.credentials,{title:'',issuer:'',credentialNumber:'',expiresAt:'',storageKey:''}]}))}><Plus size={14}/> افزودن مدرک</button>
              </div>
              <div className="provider-credentials-list">
                {profileForm.credentials.map((credential,index)=><div className="provider-credential-row" key={index}>
                  <div className="form-grid">
                    <label>عنوان مدرک<input required value={credential.title ?? ''} onChange={e=>updateCredential(index,'title',e.target.value)} placeholder="گواهینامه پایه یک"/></label>
                    <label>مرجع صادرکننده<input value={credential.issuer ?? ''} onChange={e=>updateCredential(index,'issuer',e.target.value)}/></label>
                    <label>شماره مدرک<input value={credential.credentialNumber ?? ''} onChange={e=>updateCredential(index,'credentialNumber',e.target.value)}/></label>
                    <label>تاریخ انقضا<input type="date" value={credential.expiresAt ?? ''} onChange={e=>updateCredential(index,'expiresAt',e.target.value)}/></label>
                    <label className="wide">کلید فایل خصوصی<input required={['inspector','specialist'].includes(profileForm.providerCategory)} value={credential.storageKey ?? ''} onChange={e=>updateCredential(index,'storageKey',e.target.value)} placeholder="provider-credentials/member-id/document-id"/></label>
                  </div>
                  <button type="button" className="secondary small credential-remove" onClick={()=>setProfileForm(current=>({...current,credentials:current.credentials.filter((_,rowIndex)=>rowIndex!==index)}))}>حذف مدرک</button>
                </div>)}
                {!profileForm.credentials.length && <p className="provider-helper">هنوز مدرکی به این پرونده اضافه نشده است.</p>}
              </div>
            </section>

            <label className="provider-biography">معرفی و سوابق
              <textarea rows="3" value={profileForm.biography} onChange={e=>setProfileForm({...profileForm,biography:e.target.value})} placeholder="تجربه، سوابق کاری و توضیحات تکمیلی..."/>
            </label>
          </fieldset>

          {profileEditable && <div className="form-actions provider-form-actions">
            <button className="primary" disabled={busy}><Save size={15}/> ذخیره پیش‌نویس</button>
            <button type="button" className="secondary" disabled={busy || !selectedProfile?._id || selectedProfile.status !== 'draft'} onClick={submitProfile}><ShieldCheck size={15}/> ارسال برای بررسی</button>
          </div>}
          {!profileEditable && <div className="provider-locked-note"><ShieldCheck size={17}/> پرونده ارسال شده و تا پایان بررسی قابل ویرایش نیست. در صورت نیاز به اصلاح، نتیجه بررسی را از بخش وضعیت پرونده پیگیری کنید.</div>}
          {selectedProfile?.reviewNote && <p className="review-note">یادداشت بررسی: {selectedProfile.reviewNote}</p>}
        </form>
      </section>
      {!setupOnlyRole && <section className="panel"><div className="section-title"><div><h2>خدمات قابل ارائه</h2><p>پس از تأیید پروفایل قابل ثبت است.</p></div><Plus size={19}/></div>
        <form className="form-grid" onSubmit={createListing}>
          <label>کد خدمت<input required value={listingForm.serviceCode} onChange={e=>setListingForm({...listingForm,serviceCode:e.target.value.toLowerCase().replace(/[^a-z0-9._-]/g,'')})}/></label>
          <label>عنوان خدمت<input required value={listingForm.title} onChange={e=>setListingForm({...listingForm,title:e.target.value})}/></label>
          <label>مدل قیمت<select value={listingForm.pricingModel} onChange={e=>setListingForm({...listingForm,pricingModel:e.target.value})}><option value="negotiable">توافقی</option><option value="fixed">ثابت</option><option value="hourly">ساعتی</option><option value="daily">روزانه</option><option value="per_km">کیلومتری</option><option value="per_ton">به ازای تن</option><option value="per_volume">حجمی</option><option value="per_hectare">به ازای هکتار</option><option value="per_job">به ازای مأموریت</option></select></label>
          <label>مبلغ پایه به واحد خرد<input type="number" min="0" value={listingForm.amountMinor} onChange={e=>setListingForm({...listingForm,amountMinor:e.target.value})}/></label>
          <label>حداقل هزینه<input type="number" min="0" value={listingForm.minimumAmountMinor} onChange={e=>setListingForm({...listingForm,minimumAmountMinor:e.target.value})}/></label>
          <label>واحد قیمت<input maxLength="30" value={listingForm.unitCode} onChange={e=>setListingForm({...listingForm,unitCode:e.target.value.toLowerCase()})} placeholder="km / ton / hour"/></label>
          <label>حداقل مقدار<input type="number" min="0" step="0.000001" value={listingForm.minimumQuantity} onChange={e=>setListingForm({...listingForm,minimumQuantity:e.target.value})}/></label>
          <label>حداکثر مقدار<input type="number" min="0" step="0.000001" value={listingForm.maximumQuantity} onChange={e=>setListingForm({...listingForm,maximumQuantity:e.target.value})}/></label>
          <label>اعتبار از<input type="datetime-local" value={listingForm.effectiveFrom} onChange={e=>setListingForm({...listingForm,effectiveFrom:e.target.value})}/></label>
          <label>اعتبار تا<input type="datetime-local" value={listingForm.effectiveTo} onChange={e=>setListingForm({...listingForm,effectiveTo:e.target.value})}/></label>
          <label>ارز<input maxLength="3" value={listingForm.currencyCode} onChange={e=>setListingForm({...listingForm,currencyCode:e.target.value.toUpperCase()})}/></label>
          <div className="form-actions wide"><button className="primary" disabled={busy || selectedProfile?.status !== 'approved'}>ثبت خدمت</button></div>
        </form>
        <div className="list">{visibleListings.map(item=><div className="list-row" key={item._id}><div><strong>{item.title}</strong><small>{item.serviceCode} · {item.pricingModel}</small></div><span>{item.amountMinor ?? 'توافقی'} {item.amountMinor != null ? item.currencyCode : ''} {item.unitCode || ''}</span></div>)}{!visibleListings.length && <p className="empty">هنوز خدمتی ثبت نشده است.</p>}</div>
      </section>}
    </div>
    <section className="panel assignments"><div className="section-title"><div><h2>مأموریت‌ها و پیشنهادها</h2><p>پیشنهادهای مرتبط با مهارت و محدوده شما</p></div><ClipboardList size={20}/></div>
      <div className="assignment-list">{visibleAssignments.map(item=><article className="assignment" key={item._id}><div><strong>{item.requestId?.title || 'درخواست خدمت'}</strong><small>{item.requestId?.serviceCode || '—'} · {item.requestId?.location?.label || 'موقعیت مشخص نشده'}</small><span className="status">{item.status}</span></div><div className="assignment-actions">
        {item.status === 'offered' && <><button className="primary small" disabled={busy} onClick={()=>respond(item._id,'accept')}>پذیرش</button><button className="secondary small" disabled={busy} onClick={()=>respond(item._id,'decline')}>رد پیشنهاد</button></>}
        {item.status === 'accepted' && String(item.requestId?.selectedAssignmentId || '') === String(item._id) && <button className="primary small" disabled={busy} onClick={()=>updateJob(item._id,'in_progress')}>شروع مأموریت</button>}
        {item.status === 'accepted' && String(item.requestId?.selectedAssignmentId || '') !== String(item._id) && <div className="quote-editor"><input type="number" min="1" placeholder="مبلغ پیشنهادی" value={quoteDrafts[item._id]?.amountMinor || ''} onChange={e=>setQuoteDrafts(current=>({...current,[item._id]:{...current[item._id],amountMinor:e.target.value}}))}/><input maxLength="3" placeholder="IRR" value={quoteDrafts[item._id]?.currencyCode || 'IRR'} onChange={e=>setQuoteDrafts(current=>({...current,[item._id]:{...current[item._id],currencyCode:e.target.value.toUpperCase()}}))}/><input placeholder="واحد (اختیاری)" value={quoteDrafts[item._id]?.unitCode || ''} onChange={e=>setQuoteDrafts(current=>({...current,[item._id]:{...current[item._id],unitCode:e.target.value}}))}/><button className="primary small" disabled={busy} onClick={()=>submitQuote(item._id)}>ارسال قیمت</button></div>}
        {item.status === 'quoted' && <span className="quote-summary">پیشنهاد: {item.quotedAmountMinor?.toLocaleString('fa-IR')} {item.quoteCurrencyCode} {item.quoteUnitCode || ''}</span>}
        {item.status === 'in_progress' && <button className="primary small" disabled={busy} onClick={()=>updateJob(item._id,'completed')}>ثبت تکمیل</button>}
      </div></article>)}{!visibleAssignments.length && <p className="empty">در حال حاضر مأموریتی برای این نقش و پروفایل تخصیص داده نشده است.</p>}</div>
    </section>
  </>;

  if (hasRoleWorkspace) return <RoleDashboard
      token={token} roles={roleFlags} profiles={profiles} assignments={assignments} listings={listings}
      producerOrganizations={producerOrganizations} activeRole={activeRole}
      onSelectRole={selectRole} onOpenProfile={openProfileWorkspace} onOpenProducerWorkspace={openProducerWorkspace}
      onRefresh={load} onLogout={onLogout} onRespond={respond} onSubmitQuote={submitQuote} onUpdateJob={updateJob}
      busy={busy} message={message} error={error} profileContent={!showRoleDashboard ? profileContent : null}
    />;

  return <main className="workspace"><header className="topbar"><div className="brand"><span className="brand-icon"><LeafIcon/></span><div><strong>دهات</strong><small>سامانه ارائه‌دهندگان خدمات</small></div></div><div className="top-actions">{hasRoleWorkspace && <button className="portal-home" onClick={() => setShowRoleDashboard(true)}>محیط‌های کاری مجاز</button>}<a className="portal-home" href="/workspace">بازگشت به پنل دهات</a><span className="secure"><ShieldCheck size={16}/> ورود مرکزی</span><button className="ghost" onClick={load} title="بروزرسانی"><RefreshCw size={17}/></button><button className="ghost" onClick={onLogout} title="خروج"><LogOut size={17}/></button></div></header>
    {profileContent}<footer>سامانه خدمات دهات · ارتباط با هسته مرکزی از طریق API امن</footer>
  </main>;
}
function LeafIcon() { return <ShieldCheck size={20}/>; }
