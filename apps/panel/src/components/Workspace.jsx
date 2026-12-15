import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, ClipboardList, LogOut, Plus, RefreshCw, ShieldAlert, ShieldCheck, Truck } from 'lucide-react';
import RoleDashboard from './RoleDashboard';
import ProducerWorkspace from './ProducerWorkspace';
import { api, coreApi } from '../lib/api';
import { startCoreMemberLogin } from '../lib/sso';
const emptyProfile = { displayName: '', providerKind: 'person', providerCategory: 'general', qualificationData: '{}', credentials: '[]', organizationId: '', serviceTypes: '', skills: '', biography: '', provinceCode: '', cityCode: '', latitude: '', longitude: '', radiusKm: 50, capacity: 1 };

export default function Workspace({ token, onLogout }) {
  const [profiles, setProfiles] = useState([]);
  const [organizations, setOrganizations] = useState([]);
  const [producerOrganizations, setProducerOrganizations] = useState([]);
  const [producerWorkspaceOrganization, setProducerWorkspaceOrganization] = useState(null);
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

  const load = useCallback(async () => {
    setBusy(true); setError(''); setAccessDenied(false); setSessionExpired(false);
    let serviceAccessConfirmed = false;
    try {
      // Check workspace entitlement first; 403 means missing permission, not an SSO failure.
      const profileData = await api('/providers/me', { token });
      serviceAccessConfirmed = true;
      const [assignmentData, listingData, organizationData, accessData] = await Promise.all([
        api('/assignments', { token }),
        api('/providers/me/listings', { token }),
        coreApi('/identity/member/organizations', token),
        api('/providers/me/access', { token }),
      ]);
      const memberProfiles = Array.isArray(profileData) ? profileData : [];
      setProfiles(memberProfiles);
      setAssignments(Array.isArray(assignmentData) ? assignmentData : []);
      setListings(Array.isArray(listingData) ? listingData : []);
      setAccess(accessData);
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
      const first = memberProfiles[0] ?? null;
      if (first) {
        setSelectedProfile(first);
        setProfileForm({ displayName: first.displayName ?? '', providerKind: first.providerKind ?? 'person', providerCategory: first.providerCategory ?? 'general', qualificationData: JSON.stringify(first.qualificationData ?? {}, null, 2), credentials: JSON.stringify(first.credentials ?? [], null, 2), organizationId: first.organizationId ?? requestedOrganization?.id ?? '', serviceTypes: (first.serviceTypes ?? []).join(', '), skills: (first.skills ?? []).join(', '), biography: first.biography ?? '', provinceCode: first.serviceAreas?.[0]?.provinceCode ?? '', cityCode: first.serviceAreas?.[0]?.cityCode ?? '', capacity: first.capacity ?? 1 });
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
  const hasRoleWorkspace = Object.values(roleFlags).some(Boolean);

  useEffect(() => {
    if (!hasRoleWorkspace) return;
    const priority = ['producer', 'driver', 'inspector', 'warehouse', 'serviceProvider'];
    if (!activeRole || !roleFlags[activeRole]) setActiveRole(priority.find(role => roleFlags[role]) || '');
  }, [access, profiles]);

  async function saveProfile(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('');
    try {
      const result = await api('/providers/me', { token, method: 'PUT', body: {
        displayName: profileForm.displayName, providerKind: profileForm.providerKind,
        providerCategory: profileForm.providerCategory,
        qualificationData: JSON.parse(profileForm.qualificationData || '{}'),
        credentials: JSON.parse(profileForm.credentials || '[]'),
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
    setProducerWorkspaceOrganization(organization);
    setActiveRole('producer');
    setShowRoleDashboard(false);
    setError('');
    setMessage('');
  }

  function openProfileWorkspace() {
    const category = activeRole === 'driver' ? 'transport'
      : activeRole === 'inspector' ? 'inspector'
        : activeRole === 'warehouse' ? 'warehouse'
          : activeRole === 'producer' ? 'producer' : 'general';
    const target = profiles.find(item => item.providerCategory === category) || (activeRole === 'serviceProvider' ? profiles[0] : null);
    if (target) {
      setSelectedProfile(target);
      setProfileForm({
        displayName: target.displayName ?? '', providerKind: target.providerKind ?? 'person',
        providerCategory: target.providerCategory ?? category,
        qualificationData: JSON.stringify(target.qualificationData ?? {}, null, 2),
        credentials: JSON.stringify(target.credentials ?? [], null, 2), organizationId: target.organizationId ?? '',
        serviceTypes: (target.serviceTypes ?? []).join(', '), skills: (target.skills ?? []).join(', '),
        biography: target.biography ?? '', provinceCode: target.serviceAreas?.[0]?.provinceCode ?? '',
        cityCode: target.serviceAreas?.[0]?.cityCode ?? '', latitude: target.serviceAreas?.[0]?.latitude ?? '',
        longitude: target.serviceAreas?.[0]?.longitude ?? '', radiusKm: target.serviceAreas?.[0]?.radiusKm ?? 50,
        capacity: target.capacity ?? 1,
      });
    } else {
      setSelectedProfile(null);
      setProfileForm({ ...emptyProfile, providerCategory: category });
    }
    setShowRoleDashboard(false);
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

  if (producerWorkspaceOrganization) {
    return <ProducerWorkspace
      token={token}
      organization={producerWorkspaceOrganization}
      onBack={() => { setProducerWorkspaceOrganization(null); setShowRoleDashboard(true); }}
      onLogout={onLogout}
    />;
  }

  if (showRoleDashboard && hasRoleWorkspace) {
    return <RoleDashboard
      roles={roleFlags}
      profiles={profiles}
      assignments={assignments}
      listings={listings}
      producerOrganizations={producerOrganizations}
      activeRole={activeRole}
      onSelectRole={setActiveRole}
      onOpenProfile={openProfileWorkspace}
      onOpenProducerWorkspace={openProducerWorkspace}
      onRefresh={load}
      onLogout={onLogout}
      onRespond={respond}
      onSubmitQuote={submitQuote}
      onUpdateJob={updateJob}
      busy={busy}
    />;
  }

  const setupOnlyRole = ['driver', 'inspector', 'warehouse'].includes(activeRole);
  const roleProfileIds = new Set(profiles
    .filter(item => activeRole === 'driver' ? item.providerCategory === 'transport'
      : activeRole === 'inspector' ? item.providerCategory === 'inspector'
        : activeRole === 'warehouse' ? item.providerCategory === 'warehouse'
          : activeRole === 'serviceProvider' ? !['producer', 'transport', 'inspector', 'warehouse'].includes(item.providerCategory) : true)
    .map(item => String(item._id)));
  const visibleAssignments = assignments.filter(item => roleProfileIds.has(String(item.providerProfileId?._id ?? item.providerProfileId)));

  return <main className="workspace">
    <header className="topbar"><div className="brand"><span className="brand-icon"><LeafIcon/></span><div><strong>دهات</strong><small>سامانه ارائه‌دهندگان خدمات</small></div></div><div className="top-actions">{hasRoleWorkspace && <button className="portal-home" onClick={() => setShowRoleDashboard(true)}>محیط‌های کاری مجاز</button>}<a className="portal-home" href="/workspace">بازگشت به پنل دهات</a><span className="secure"><ShieldCheck size={16}/> ورود مرکزی</span><button className="ghost" onClick={load} title="بروزرسانی"><RefreshCw size={17}/></button><button className="ghost" onClick={onLogout} title="خروج"><LogOut size={17}/></button></div></header>
    <section className="welcome"><div><span className="eyebrow">SERVICE PROVIDER</span><h1>{activeRole === 'driver' ? 'تکمیل پرونده و عملیات راننده' : activeRole === 'inspector' ? 'تکمیل پرونده و عملیات ناظر' : 'مدیریت خدمات تخصصی'}</h1><p>{activeRole === 'driver' ? 'مشخصات خودرو و محدوده فعالیت را تکمیل کنید؛ سپس پیشنهادهای حمل را در محیط راننده پیگیری کنید.' : activeRole === 'inspector' ? 'اطلاعات صلاحیت و محدوده بازرسی را تکمیل کنید؛ سپس مأموریت‌های نظارت را دریافت کنید.' : 'پروفایل تخصصی، خدمات قابل ارائه و درخواست‌های تخصیص‌یافته را مدیریت کنید.'}</p></div><div className="welcome-mark"><Truck size={42}/></div></section>
    {message && <div className="notice">{message}</div>}{error && <div className="alert">{error}</div>}
    <section className="stats"><div className="stat"><BriefcaseBusiness/><span>پروفایل‌ها</span><strong>{profiles.length}</strong></div><div className="stat"><ClipboardList/><span>مأموریت‌ها</span><strong>{assignments.length}</strong></div><div className="stat"><ShieldCheck/><span>خدمات فعال</span><strong>{listings.length}</strong></div></section>
    <div className="content-grid">
      <section className="panel"><div className="section-title"><div><h2>پروفایل ارائه‌دهنده</h2><p>مشخصات، مهارت‌ها و محدوده فعالیت</p></div><span className={'status ' + (selectedProfile?.status || 'draft')}>{selectedProfile?.status || 'پیش‌نویس'}</span></div>
        {profiles.length>1&&<label className="profile-switch">انتخاب پروفایل<select value={selectedProfile?._id||''} onChange={event=>{const next=profiles.find(item=>item._id===event.target.value);if(next){setSelectedProfile(next);setProfileForm({displayName:next.displayName||'',providerKind:next.providerKind||'person',providerCategory:next.providerCategory||'general',qualificationData:JSON.stringify(next.qualificationData||{},null,2),credentials:JSON.stringify(next.credentials||[],null,2),organizationId:next.organizationId||'',serviceTypes:(next.serviceTypes||[]).join(', '),skills:(next.skills||[]).join(', '),biography:next.biography||'',provinceCode:next.serviceAreas?.[0]?.provinceCode||'',cityCode:next.serviceAreas?.[0]?.cityCode||'',latitude:next.serviceAreas?.[0]?.latitude??'',longitude:next.serviceAreas?.[0]?.longitude??'',radiusKm:next.serviceAreas?.[0]?.radiusKm??50,capacity:next.capacity||1});}}}>{profiles.map(item=><option key={item._id} value={item._id}>{item.displayName} · {item.status}</option>)}</select></label>}
        <form className="form-grid" onSubmit={saveProfile}>
          <label className="wide">نام نمایشی<input required minLength={2} value={profileForm.displayName} onChange={e=>setProfileForm({...profileForm,displayName:e.target.value})}/></label>
          <label>نوع ارائه‌دهنده<select value={profileForm.providerKind} onChange={e=>setProfileForm({...profileForm,providerKind:e.target.value})}><option value="person">شخص حقیقی</option><option value="organization">سازمان</option></select></label>
          <label>سازمان دارای عضویت فعال<select value={profileForm.organizationId} onChange={e=>setProfileForm({...profileForm,organizationId:e.target.value})}><option value="">پروفایل شخصی</option>{organizations.map(item=><option key={item.id} value={item.id}>{item.name} · {item.code}</option>)}</select></label>
          <label>دسته ارائه‌دهنده<select disabled={setupOnlyRole} value={profileForm.providerCategory} onChange={e=>setProfileForm({...profileForm,providerCategory:e.target.value})}><option value="general">عمومی</option><option value="transport">حمل‌ونقل</option><option value="producer">تولیدکننده</option><option value="inspector">بازرس و ناظر</option><option value="specialist">خدمات تخصصی</option><option value="warehouse">انبارداری و سردخانه</option></select></label>
          <label>ظرفیت هم‌زمان<input type="number" min="1" value={profileForm.capacity} onChange={e=>setProfileForm({...profileForm,capacity:e.target.value})}/></label>
          <label className="wide">کد خدمات (با کاما جدا کنید)<input required placeholder="transport, inspection, harvest" value={profileForm.serviceTypes} onChange={e=>setProfileForm({...profileForm,serviceTypes:e.target.value})}/></label>
          <label className="wide">مهارت‌ها<input placeholder="حمل محصول، کنترل کیفیت..." value={profileForm.skills} onChange={e=>setProfileForm({...profileForm,skills:e.target.value})}/></label>
          <label>کد استان<input value={profileForm.provinceCode} onChange={e=>setProfileForm({...profileForm,provinceCode:e.target.value})}/></label>
          <label>کد شهر<input value={profileForm.cityCode} onChange={e=>setProfileForm({...profileForm,cityCode:e.target.value})}/></label>
          <label>عرض جغرافیایی<input type="number" step="any" min="-90" max="90" value={profileForm.latitude} onChange={e=>setProfileForm({...profileForm,latitude:e.target.value})}/></label>
          <label>طول جغرافیایی<input type="number" step="any" min="-180" max="180" value={profileForm.longitude} onChange={e=>setProfileForm({...profileForm,longitude:e.target.value})}/></label>
          <label>شعاع پوشش (کیلومتر)<input type="number" min="1" max="1000" value={profileForm.radiusKm} onChange={e=>setProfileForm({...profileForm,radiusKm:e.target.value})}/></label>
          <label className="wide">مدارک و گواهینامه‌ها (JSON) <textarea rows="4" dir="ltr" value={profileForm.credentials} onChange={e=>setProfileForm({...profileForm,credentials:e.target.value})} placeholder={'[{"title":"گواهینامه","storageKey":"provider-credentials/member-id/document-id"}]'}/></label>
          <label className="wide">اطلاعات اختصاصی صلاحیت (JSON)<textarea rows="5" dir="ltr" value={profileForm.qualificationData} onChange={e=>setProfileForm({...profileForm,qualificationData:e.target.value})} placeholder={'{"vehicleType":"refrigerated-truck","capacityKg":12000}'}/></label>
          <label className="wide">معرفی و سوابق<textarea rows="3" value={profileForm.biography} onChange={e=>setProfileForm({...profileForm,biography:e.target.value})}/></label>
          <div className="form-actions wide"><button className="primary" disabled={busy}>ذخیره پیش‌نویس</button><button type="button" className="secondary" disabled={busy || !selectedProfile?._id || selectedProfile.status !== 'draft'} onClick={submitProfile}>ارسال برای بررسی</button></div>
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
        <div className="list">{listings.map(item=><div className="list-row" key={item._id}><div><strong>{item.title}</strong><small>{item.serviceCode} · {item.pricingModel}</small></div><span>{item.amountMinor ?? 'توافقی'} {item.amountMinor != null ? item.currencyCode : ''} {item.unitCode || ''}</span></div>)}{!listings.length && <p className="empty">هنوز خدمتی ثبت نشده است.</p>}</div>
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
    <footer>سامانه خدمات دهات · ارتباط با هسته مرکزی از طریق API امن</footer>
  </main>;
}
function LeafIcon() { return <ShieldCheck size={20}/>; }
