import { useState } from 'react';
import DriverLogistics from './DriverLogistics';
import {
  ArrowLeft, ArrowUpRight, BadgeCheck, Bell, Boxes, BriefcaseBusiness,
  CalendarDays, CheckCircle2, ChevronLeft, ClipboardCheck, ClipboardList,
  LayoutDashboard, LogOut, Menu, Package, RefreshCw, Search, ShieldCheck,
  Truck, UserRound, Wrench, X,
} from 'lucide-react';

const roleMeta = {
  producer: { title: 'تولید و عرضه محصولات', subtitle: 'محصولات، قیمت‌ها و موجودی سازمان را مدیریت کنید.', icon: Package },
  driver: { title: 'مرکز لجستیک دهات', subtitle: 'سفارش‌های قابل حمل، پذیرش و مدیریت سفرهای راننده.', icon: Truck },
  inspector: { title: 'نظارت و بازرسی', subtitle: 'صلاحیت حرفه‌ای و مأموریت‌های بازرسی را مدیریت کنید.', icon: ClipboardCheck },
  warehouse: { title: 'انبارداری و سردخانه', subtitle: 'ظرفیت نگهداری و مأموریت‌های انبار را مدیریت کنید.', icon: Boxes },
  serviceProvider: { title: 'خدمات تخصصی', subtitle: 'خدمات قابل ارائه، قیمت‌گذاری و مأموریت‌های تخصصی را مدیریت کنید.', icon: Wrench },
};

const statusLabels = {
  draft: 'پیش‌نویس',
  pending_review: 'در انتظار بررسی',
  approved: 'تأییدشده',
  rejected: 'نیازمند اصلاح',
  suspended: 'تعلیق‌شده',
  offered: 'پیشنهاد جدید',
  accepted: 'پذیرفته‌شده',
  quoted: 'قیمت ارسال‌شده',
  in_progress: 'در حال انجام',
  completed: 'تکمیل‌شده',
  declined: 'ردشده',
  cancelled: 'لغوشده',
};

const formatCount = value => Number(value ?? 0).toLocaleString('fa-IR');

function profilesForRole(profiles, role) {
  if (role === 'driver') return profiles.filter(profile => profile.providerCategory === 'transport');
  if (role === 'inspector') return profiles.filter(profile => profile.providerCategory === 'inspector');
  if (role === 'warehouse') return profiles.filter(profile => profile.providerCategory === 'warehouse');
  if (role === 'serviceProvider') return profiles.filter(profile => ['general', 'specialist'].includes(profile.providerCategory) || !['producer', 'transport', 'inspector', 'warehouse'].includes(profile.providerCategory));
  return [];
}

function assignmentsForProfiles(assignments, profileRows) {
  const ids = new Set(profileRows.map(profile => String(profile._id)));
  return assignments.filter(item => ids.has(String(item.providerProfileId?._id ?? item.providerProfileId)));
}

function roleForAssignment(item, profiles) {
  const profileId = String(item.providerProfileId?._id ?? item.providerProfileId ?? '');
  const profile = profiles.find(row => String(row._id) === profileId);
  if (profile?.providerCategory === 'transport') return 'driver';
  if (profile?.providerCategory === 'inspector') return 'inspector';
  if (profile?.providerCategory === 'warehouse') return 'warehouse';
  if (profile?.providerCategory === 'producer') return 'producer';
  return 'serviceProvider';
}

function profileStatusText(profileRows) {
  if (!profileRows.length) return 'نیازمند تکمیل پرونده';
  if (profileRows.some(item => item.status === 'approved')) return 'پرونده تأییدشده';
  if (profileRows.some(item => item.status === 'pending_review')) return 'در انتظار بررسی';
  if (profileRows.some(item => item.status === 'rejected')) return 'نیازمند اصلاح';
  return 'پیش‌نویس ذخیره‌شده';
}

export default function RoleDashboard({
  roles, profiles, assignments, listings, producerOrganizations, activeRole,
  onSelectRole, onOpenProfile, onOpenProducerWorkspace, onRefresh, onLogout,
  onRespond, onSubmitQuote, onUpdateJob, busy, token,
}) {
  const [quoteDrafts, setQuoteDrafts] = useState({});
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const availableRoles = Object.keys(roleMeta).filter(key => roles?.[key]);
  const selectedRole = availableRoles.includes(activeRole) ? activeRole : 'overview';
  const openAssignments = assignments.filter(item => ['offered', 'accepted', 'quoted', 'in_progress'].includes(item.status));
  const activeAssignments = assignments.filter(item => ['accepted', 'quoted', 'in_progress'].includes(item.status));
  const approvedProducerOrganizations = producerOrganizations.filter(({ authorization }) =>
    authorization?.approved === true && (authorization.productCategoryCodes ?? []).length > 0,
  );
  const isMultiRole = availableRoles.includes('producer') && availableRoles.includes('driver');
  const profileRole = selectedRole === 'overview' ? availableRoles[0] : selectedRole;
  const activeTitle = selectedRole === 'overview' ? 'نمای کلی' : (roleMeta[selectedRole]?.title || 'فضای کاری');
  const searchItems = [
    { key: 'overview', label: 'نمای کلی', description: 'خلاصه همه فعالیت‌ها و وضعیت آن‌ها', icon: LayoutDashboard },
    ...availableRoles.map(key => ({ key, label: roleMeta[key].title, description: roleMeta[key].subtitle, icon: roleMeta[key].icon })),
    { key: 'profile', label: 'پرونده و مدارک', description: 'تکمیل مشخصات، صلاحیت و محدوده فعالیت', icon: ClipboardCheck },
    ...(approvedProducerOrganizations.length ? [{ key: 'producerOperations', label: 'مرکز عملیات تولید', description: 'مدیریت سفارش، انبار، قیمت و حساب', icon: Package }] : []),
  ];
  const filteredSearchItems = searchItems.filter(item =>
    (item.label + ' ' + item.description).toLocaleLowerCase('fa').includes(searchQuery.trim().toLocaleLowerCase('fa')),
  );
  const todayLabel = new Intl.DateTimeFormat('fa-IR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  const openRoleCount = role => {
    const roleProfiles = profilesForRole(profiles, role);
    return assignmentsForProfiles(assignments, roleProfiles).filter(item =>
      ['offered', 'accepted', 'quoted', 'in_progress'].includes(item.status),
    ).length;
  };
  function selectNavigation(key) {
    setSidebarOpen(false);
    setSearchOpen(false);
    setSearchQuery('');
    setNotificationsOpen(false);
    if (key === 'profile') {
      onOpenProfile(profileRole || availableRoles[0] || 'serviceProvider');
      return;
    }
    if (key === 'producerOperations') {
      if (approvedProducerOrganizations[0]) onOpenProducerWorkspace(approvedProducerOrganizations[0].organization);
      return;
    }
    onSelectRole(key);
  }

  function renderAssignments(role, title, description) {
    const roleProfiles = profilesForRole(profiles, role);
    const roleAssignments = assignmentsForProfiles(assignments, roleProfiles);
    const offeredCount = roleAssignments.filter(item => item.status === 'offered').length;
    const activeCount = roleAssignments.filter(item => ['accepted', 'quoted', 'in_progress'].includes(item.status)).length;
    const completedCount = roleAssignments.filter(item => item.status === 'completed').length;
    return (
      <section className="panel role-tasks">
        <div className="section-title">
          <div><h2>{title}</h2><p>{description}</p></div>
          <button className="secondary small" onClick={() => onOpenProfile(role)}>{roleProfiles.length ? 'ویرایش پرونده' : 'تکمیل پرونده'}</button>
          <ClipboardList size={20}/>
        </div>
        <div className="role-task-stats">
          <div><strong>{formatCount(offeredCount)}</strong><span>پیشنهاد جدید</span></div>
          <div><strong>{formatCount(activeCount)}</strong><span>در جریان</span></div>
          <div><strong>{formatCount(completedCount)}</strong><span>تکمیل‌شده</span></div>
        </div>
        {!roleProfiles.length && (
          <div className="role-empty">
            <ShieldCheck size={26}/>
            <strong>پرونده تخصصی این فعالیت هنوز تکمیل نشده است.</strong>
            <p>اطلاعات صلاحیت و محدوده فعالیت را ثبت کنید تا پس از بررسی و تأیید، درخواست‌های مرتبط به شما تخصیص داده شوند.</p>
            <button className="primary" onClick={() => onOpenProfile(role)}>تکمیل پرونده {role === 'driver' ? 'حمل‌ونقل' : role === 'inspector' ? 'بازرسی' : role === 'warehouse' ? 'انبارداری' : 'خدمات'}</button>
          </div>
        )}
        {roleProfiles.length > 0 && roleAssignments.length === 0 && (
          <p className="empty">در حال حاضر مأموریتی برای این فعالیت ثبت نشده است.</p>
        )}
        <div className="assignment-list">
          {roleAssignments.map(item => (
            <article className="assignment" key={item._id}>
              <div>
                <strong>{item.requestId?.title || (role === 'driver' ? 'درخواست حمل' : role === 'warehouse' ? 'درخواست انبارداری' : role === 'inspector' ? 'مأموریت بازرسی' : 'درخواست خدمت')}</strong>
                <small>{item.requestId?.serviceCode || '—'} · {item.requestId?.location?.label || 'موقعیت مشخص نشده'}</small>
                <span className={'status ' + item.status}>{statusLabels[item.status] || item.status}</span>
                {item.requestId?.scheduledFrom && <small>زمان برنامه‌ریزی‌شده: {new Date(item.requestId.scheduledFrom).toLocaleString('fa-IR')}</small>}
              </div>
              <div className="assignment-actions">
                {item.status === 'offered' && <>
                  <button className="primary small" disabled={busy} onClick={() => onRespond(item._id, 'accept')}>پذیرش مأموریت</button>
                  <button className="secondary small" disabled={busy} onClick={() => onRespond(item._id, 'decline')}>رد پیشنهاد</button>
                </>}
                {item.status === 'accepted' && String(item.requestId?.selectedAssignmentId || '') === String(item._id) &&
                  <button className="primary small" disabled={busy} onClick={() => onUpdateJob(item._id, 'in_progress')}>شروع عملیات</button>}
                {item.status === 'accepted' && String(item.requestId?.selectedAssignmentId || '') !== String(item._id) &&
                  <div className="quote-editor">
                    <input type="number" min="1" placeholder="مبلغ پیشنهادی" value={quoteDrafts[item._id]?.amountMinor || ''} onChange={event => setQuoteDrafts(current => ({ ...current, [item._id]: { ...current[item._id], amountMinor: event.target.value } }))}/>
                    <input maxLength="3" placeholder="IRR" value={quoteDrafts[item._id]?.currencyCode || 'IRR'} onChange={event => setQuoteDrafts(current => ({ ...current, [item._id]: { ...current[item._id], currencyCode: event.target.value.toUpperCase() } }))}/>
                    <input placeholder="واحد (اختیاری)" value={quoteDrafts[item._id]?.unitCode || ''} onChange={event => setQuoteDrafts(current => ({ ...current, [item._id]: { ...current[item._id], unitCode: event.target.value } }))}/>
                    <button className="primary small" disabled={busy} onClick={() => onSubmitQuote(item._id, quoteDrafts[item._id] || {})}>ارسال پیشنهاد قیمت</button>
                  </div>}
                {item.status === 'quoted' && <span className="quote-summary">پیشنهاد: {Number(item.quotedAmountMinor ?? 0).toLocaleString('fa-IR')} {item.quoteCurrencyCode || 'IRR'}</span>}
                {item.status === 'in_progress' &&
                  <button className="primary small" disabled={busy} onClick={() => onUpdateJob(item._id, 'completed')}>ثبت اتمام عملیات</button>}
              </div>
            </article>
          ))}
        </div>
      </section>
    );
  }

  const ActiveRoleIcon = selectedRole === 'overview' ? LayoutDashboard : (roleMeta[selectedRole]?.icon || LayoutDashboard);

  return (
    <main className="workspace role-dashboard service-workspace-shell">
      {sidebarOpen && <button className="service-sidebar-backdrop" aria-label="بستن منوی کناری" onClick={() => setSidebarOpen(false)} />}
      <div className="service-workspace-frame">
        <aside className={'service-sidebar' + (sidebarOpen ? ' is-open' : '')} aria-label="منوی فضای کاری سرویس‌دهندگان">
          <div className="service-sidebar-brand">
            <span className="service-brand-mark"><ShieldCheck size={22}/></span>
            <div><strong>دهات</strong><small>فضای کاری سرویس‌دهندگان</small></div>
            <span className="service-brand-live"><i/> فعال</span>
            <button type="button" className="service-sidebar-close" onClick={() => setSidebarOpen(false)} aria-label="بستن منوی کناری"><X size={18}/></button>
          </div>

          <div className="service-sidebar-account">
            <span><BriefcaseBusiness size={18}/></span>
            <div><strong>حساب سرویس‌دهنده</strong><small>{formatCount(availableRoles.length)} حوزه فعالیت مجاز</small></div>
            <ChevronLeft size={15}/>
          </div>

          <nav className="service-sidebar-nav">
            <div className="service-sidebar-group">
              <small className="service-sidebar-label">داشبورد</small>
              <button type="button" className={'service-sidebar-link' + (selectedRole === 'overview' ? ' active' : '')} onClick={() => selectNavigation('overview')}>
                <span className="service-sidebar-link-icon"><LayoutDashboard size={18}/></span><span>نمای کلی</span><ChevronLeft size={15}/>
              </button>
              {roles?.driver && <button type="button" className={'service-sidebar-link'+(selectedRole==='driver'?' active':'')} onClick={()=>selectNavigation('driver')}><span className="service-sidebar-link-icon"><Truck size={18}/></span><span>مرکز لجستیک دهات</span><ChevronLeft size={15}/></button>}
            </div>

            <div className="service-sidebar-group">
              <small className="service-sidebar-label">حوزه‌های فعالیت</small>
              {availableRoles.filter(key=>key!=='driver').map(key => {
                const Meta = roleMeta[key];
                const Icon = Meta.icon;
                const count = key === 'producer' ? approvedProducerOrganizations.length : openRoleCount(key);
                return (
                  <button type="button" key={key} className={'service-sidebar-link' + (selectedRole === key ? ' active' : '')} onClick={() => selectNavigation(key)}>
                    <span className="service-sidebar-link-icon"><Icon size={18}/></span>
                    <span>{Meta.title}</span>
                    {count > 0 && <small className="service-sidebar-count">{formatCount(count)}</small>}
                  </button>
                );
              })}
            </div>

            <div className="service-sidebar-group">
              <small className="service-sidebar-label">مدیریت و عملیات</small>
              <button type="button" className="service-sidebar-link" onClick={() => selectNavigation('profile')}>
                <span className="service-sidebar-link-icon"><ClipboardCheck size={18}/></span><span>پرونده و مدارک</span><ChevronLeft size={15}/>
              </button>
              {approvedProducerOrganizations.length > 0 && (
                <button type="button" className="service-sidebar-link" onClick={() => selectNavigation('producerOperations')}>
                  <span className="service-sidebar-link-icon"><Package size={18}/></span><span>مرکز عملیات تولید</span><ChevronLeft size={15}/>
                </button>
              )}
              <button type="button" className="service-sidebar-link" onClick={() => {
                setSidebarOpen(false);
                onSelectRole('overview');
                window.setTimeout(() => document.getElementById('service-workflow')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100);
              }}>
                <span className="service-sidebar-link-icon"><ClipboardList size={18}/></span><span>راهنمای گردش‌کار</span><ChevronLeft size={15}/>
              </button>
            </div>
          </nav>

          <div className="service-sidebar-bottom">
            <a className="service-sidebar-portal" href="/workspace"><ArrowLeft size={16}/> بازگشت به فضای کاری دهات</a>
            <div className="service-sidebar-security"><span><ShieldCheck size={17}/></span><div><strong>اتصال امن به هسته دهات</strong><small>مجوزها در حساب مرکزی کنترل می‌شوند.</small></div><i/></div>
          </div>
        </aside>

        <div className="service-main">
          <header className="service-topbar">
            <button type="button" className="service-mobile-menu" onClick={() => setSidebarOpen(true)} aria-label="باز کردن منوی کناری" aria-expanded={sidebarOpen}><Menu size={20}/></button>
            <div className="service-topbar-context">
              <small>DEHAAT SERVICE WORKSPACE</small>
              <strong>{activeTitle}</strong>
            </div>

            <div className="service-topbar-search-wrap" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setSearchOpen(false); }}>
              <div className="service-topbar-search">
                <Search size={17}/>
                <input
                  value={searchQuery}
                  onChange={event => { setSearchQuery(event.target.value); setSearchOpen(true); }}
                  onFocus={() => setSearchOpen(true)}
                  onKeyDown={event => {
                    if (event.key === 'Escape') setSearchOpen(false);
                    if (event.key === 'Enter' && filteredSearchItems[0]) selectNavigation(filteredSearchItems[0].key);
                  }}
                  placeholder="جستجو در بخش‌ها و فعالیت‌ها..."
                  aria-label="جستجو در بخش‌های فضای کاری"
                  aria-expanded={searchOpen}
                  aria-controls="service-search-results"
                />
                <kbd>جستجو</kbd>
              </div>
              {searchOpen && (
                <div className="service-search-results" id="service-search-results">
                  <small>{searchQuery.trim() ? 'نتایج جستجو' : 'دسترسی سریع'}</small>
                  {filteredSearchItems.length ? filteredSearchItems.map(item => {
                    const Icon = item.icon;
                    return <button type="button" key={item.key} onClick={() => selectNavigation(item.key)}>
                      <span><Icon size={17}/></span><div><strong>{item.label}</strong><small>{item.description}</small></div><ChevronLeft size={15}/>
                    </button>;
                  }) : <p>بخشی با این عنوان پیدا نشد.</p>}
                </div>
              )}
            </div>

            <div className="service-topbar-actions">
              <button type="button" className="service-topbar-icon" onClick={onRefresh} disabled={busy} title="بروزرسانی اطلاعات" aria-label="بروزرسانی اطلاعات"><RefreshCw size={17}/></button>
              <div className="service-notification-wrap" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setNotificationsOpen(false); }}>
                <button type="button" className={'service-topbar-icon' + (notificationsOpen ? ' active' : '')} onClick={() => setNotificationsOpen(value => !value)} title="درخواست‌ها و مأموریت‌های باز" aria-label="اعلان‌های مأموریت" aria-expanded={notificationsOpen} aria-controls="service-notification-panel">
                  <Bell size={18}/>{openAssignments.length > 0 && <i>{formatCount(openAssignments.length)}</i>}
                </button>
                {notificationsOpen && (
                  <div className="service-notification-panel" id="service-notification-panel">
                    <header><div><strong>درخواست‌ها و مأموریت‌ها</strong><small>{formatCount(openAssignments.length)} مورد نیازمند پیگیری</small></div><button type="button" onClick={() => setNotificationsOpen(false)} aria-label="بستن اعلان‌ها"><X size={15}/></button></header>
                    {openAssignments.length ? (
                      <div className="service-notification-list">
                        {openAssignments.slice(0, 5).map(item => (
                          <button type="button" key={item._id} onClick={() => { onSelectRole(roleForAssignment(item, profiles)); setNotificationsOpen(false); }}>
                            <span><ClipboardList size={16}/></span>
                            <div><strong>{item.requestId?.title || 'درخواست خدمت'}</strong><small>{item.requestId?.location?.label || item.requestId?.serviceCode || 'درخواست ثبت‌شده'}</small></div>
                            <em>{statusLabels[item.status] || item.status}</em>
                          </button>
                        ))}
                      </div>
                    ) : <div className="service-notification-empty"><CheckCircle2 size={22}/><strong>در حال حاضر مأموریت خدماتی باز برای پیگیری ندارید.</strong><small>سفارش‌های حمل در مرکز لجستیک نمایش داده می‌شوند.</small>{roles?.driver&&<button className="secondary small" onClick={()=>selectNavigation('driver')}>ورود به مرکز لجستیک</button>}</div>}
                    {openAssignments.length > 5 && <button className="service-notification-more" type="button" onClick={() => { onSelectRole(roleForAssignment(openAssignments[0], profiles)); setNotificationsOpen(false); }}>مشاهده درخواست‌ها <ArrowLeft size={14}/></button>}
                  </div>
                )}
              </div>
              <a className="service-topbar-portal" href="/workspace">فضای کاری دهات <ArrowLeft size={14}/></a>
              <div className="service-topbar-account"><span><UserRound size={17}/></span><div><strong>حساب مرکزی</strong><small>نشست فعال</small></div></div>
              <button type="button" className="service-topbar-icon service-logout" onClick={onLogout} title="خروج از حساب" aria-label="خروج از حساب"><LogOut size={17}/></button>
            </div>
          </header>

          <div className="service-main-content">
      {selectedRole==='driver' && <DriverLogistics token={token} onOpenProfile={()=>onOpenProfile('driver')}/>}
      {selectedRole!=='driver' && <section className="welcome role-welcome service-page-hero">
        <div>
          <span className="eyebrow">DEHAAT SERVICE WORKSPACE</span>
          <h1>{selectedRole === 'overview' ? 'فضای کاری یکپارچه سرویس‌دهندگان' : activeTitle}</h1>
          <p>{selectedRole === 'overview' ? 'همه فعالیت‌های مجاز شما در یک حساب؛ هر حوزه با اطلاعات، عملیات و گردش‌کار مستقل.' : roleMeta[selectedRole]?.subtitle}</p>
          <div className="service-hero-meta"><span><ShieldCheck size={14}/> دسترسی بر اساس مجوزهای تأییدشده</span><span><CalendarDays size={14}/>{todayLabel}</span></div>
        </div>
        <div className="service-hero-side">
          {selectedRole !== 'overview' && <button type="button" className="service-hero-back" onClick={() => onSelectRole('overview')}><ArrowLeft size={15}/> بازگشت به نمای کلی</button>}
          <div className="welcome-mark"><ActiveRoleIcon size={36}/></div>
        </div>
      </section>}

      {selectedRole!=='driver' && isMultiRole && <div className="multi-role-banner">
        <ShieldCheck size={20}/>
        <div><strong>چند فعالیت در یک حساب فعال است</strong><p>شما هم‌زمان به محیط تولید و حمل‌ونقل دسترسی دارید. برای مدیریت محصولات و موجودی وارد بخش تولید شوید و برای پرونده خودرو و مأموریت‌ها بخش حمل‌ونقل را انتخاب کنید؛ نیازی به ساخت حساب جداگانه نیست.</p></div>
      </div>}

      {selectedRole!=='driver' && <section className="workspace-overview-stats">
        <article><span className="overview-stat-icon"><BadgeCheck size={18}/></span><div><small>فعالیت‌های مجاز</small><strong>{formatCount(availableRoles.length)}</strong></div></article>
        <article><span className="overview-stat-icon"><ClipboardList size={18}/></span><div><small>پیشنهادها و مأموریت‌های باز</small><strong>{formatCount(openAssignments.length)}</strong></div></article>
        <article><span className="overview-stat-icon"><Truck size={18}/></span><div><small>مأموریت‌های در جریان</small><strong>{formatCount(activeAssignments.length)}</strong></div></article>
        <article><span className="overview-stat-icon"><Package size={18}/></span><div><small>خدمات فعال</small><strong>{formatCount(listings.length)}</strong></div></article>
      </section>}

      {selectedRole === 'overview' && <div className="workspace-section-heading">
        <div><h2>حوزه‌های فعالیت شما</h2><p>هر کارت، یک حوزه مستقل از فعالیت شما را باز می‌کند.</p></div>
      </div>}

      {selectedRole === 'overview' && <>
        <section className="workspace-overview-grid">
          {availableRoles.map(key => {
            const Meta = roleMeta[key];
            const RoleIcon = Meta.icon;
            const roleProfiles = profilesForRole(profiles, key);
            const roleAssignments = assignmentsForProfiles(assignments, roleProfiles);
            const roleOpenCount = roleAssignments.filter(item => ['offered', 'accepted', 'quoted', 'in_progress'].includes(item.status)).length;
            const approvedOrg = key === 'producer' ? approvedProducerOrganizations[0] : null;
            const statusText = key === 'producer'
              ? (approvedProducerOrganizations.length ? 'آماده مدیریت عرضه' : producerOrganizations.length ? 'در انتظار تأیید دسته‌بندی' : 'نیازمند بررسی دسترسی سازمان')
              : profileStatusText(roleProfiles);
            return <article className={'capability-card capability-' + key} key={key}>
              <div className="capability-card-top"><span className="capability-icon"><RoleIcon size={23}/></span><span className="capability-status">{statusText}</span></div>
              <h3>{Meta.title}</h3>
              <p>{Meta.subtitle}</p>
              <div className="capability-card-metrics">
                <div><strong>{formatCount(key === 'producer' ? producerOrganizations.length : roleProfiles.length)}</strong><span>{key === 'producer' ? 'سازمان مرتبط' : 'پرونده تخصصی'}</span></div>
                <div><strong>{formatCount(key === 'producer' ? approvedProducerOrganizations.length : roleOpenCount)}</strong><span>{key === 'producer' ? 'مجوز فعال عرضه' : 'مأموریت باز'}</span></div>
              </div>
              <div className="capability-card-actions">
                <button className="primary small" onClick={() => onSelectRole(key)}>{key==='driver'?'مدیریت سفارش‌های حمل':'مشاهده جزئیات'} <ArrowLeft size={14}/></button>
                {key === 'producer'
                  ? <button className="secondary small" disabled={!approvedOrg} onClick={() => approvedOrg && onOpenProducerWorkspace(approvedOrg.organization)}>ورود به مرکز عملیات</button>
                  : <button className="secondary small" onClick={() => onOpenProfile(key)}>مدیریت پرونده</button>}
              </div>
            </article>;
          })}
        </section>

        <section className="panel workflow-panel" id="service-workflow">
          <div className="workflow-heading"><div><h2>مسیر فعالیت در دهات</h2><p>از ثبت اطلاعات تا ارائه خدمت و تکمیل مأموریت، مراحل هر حوزه قابل پیگیری است.</p></div><ShieldCheck size={20}/></div>
          <div className="workflow-steps">
            <div><i>۱</i><strong>تکمیل پرونده</strong><small>مشخصات و صلاحیت</small></div>
            <span className="workflow-connector"/>
            <div><i>۲</i><strong>بررسی و تأیید</strong><small>کنترل مدارک</small></div>
            <span className="workflow-connector"/>
            <div><i>۳</i><strong>فعال‌سازی فعالیت</strong><small>عرضه یا آمادگی حمل</small></div>
            <span className="workflow-connector"/>
            <div><i>۴</i><strong>دریافت درخواست</strong><small>پیشنهاد و تخصیص</small></div>
            <span className="workflow-connector"/>
            <div><i>۵</i><strong>انجام و تحویل</strong><small>ثبت نتیجه مأموریت</small></div>
          </div>
        </section>
      </>}

      {selectedRole === 'producer' && <section className="producer-organizations">
        {producerOrganizations.length === 0 && (
          <div className="panel role-empty">
            <Package size={28}/>
            <strong>دسترسی تولیدکنندگی فعال است؛ سازمان یا دسته‌بندی مجاز دریافت نشد.</strong>
            <p>عضویت سازمان تولیدکننده و مجوز دسته‌بندی‌ها را در هسته مرکزی بررسی کنید. پس از تأیید، امکان مدیریت عرضه در همین بخش نمایش داده می‌شود.</p>
            <a className="secondary" href="/account">مشاهده وضعیت مجوزها <ArrowUpRight size={16}/></a>
          </div>
        )}
        {producerOrganizations.map(({ organization, authorization, error }) => {
          const approved = authorization?.approved === true && (authorization.productCategoryCodes ?? []).length > 0;
          const requestStatus = authorization?.requestStatus ?? null;
          const qualificationPending = ['submitted', 'under_review'].includes(requestStatus);
          const qualificationNeedsChanges = ['changes_requested', 'rejected'].includes(requestStatus);
          const statusLabel = approved ? 'مجوز تولید فعال'
            : error ? 'خطا در بررسی مجوز'
              : qualificationPending ? 'در انتظار تأیید مجوز'
                : qualificationNeedsChanges ? 'نیازمند اصلاح درخواست'
                  : 'مجوز تولیدکنندگی پیدا نشد';
          const statusDescription = error || (qualificationPending
            ? 'درخواست اولیه صلاحیت تولیدکنندگی ثبت شده و در انتظار بررسی مدیریت است.'
            : qualificationNeedsChanges
              ? 'درخواست اولیه صلاحیت تولیدکنندگی نیازمند اصلاح و ارسال مجدد است.'
              : 'درخواست تأییدشده تولیدکنندگی یا دسته‌بندی مجاز برای این سازمان در هسته مرکزی پیدا نشد.');
          return <article className="panel producer-org-card" key={organization.id}>
            <div className="producer-org-heading">
              <div className="producer-org-icon"><Package size={25}/></div>
              <div><strong>{organization.name}</strong><small>کد کسب‌وکار: {organization.code || '—'}</small></div>
              <span className={'status ' + (approved ? 'approved' : error ? 'rejected' : 'pending_review')}>{statusLabel}</span>
            </div>
            <div className="approved-categories">
              <strong>دسته‌بندی‌های مجاز برای عرضه</strong>
              {approved
                ? <div className="category-chips">{(authorization.productCategories?.length ? authorization.productCategories : authorization.productCategoryCodes.map(code => ({ code, name: code }))).map(category => <span key={category.code}>{category.name}</span>)}</div>
                : <p>{statusDescription}</p>}
            </div>
            <div className="producer-actions">
              <button className={approved ? 'primary' : 'secondary disabled-link'} type="button" disabled={!approved} onClick={() => onOpenProducerWorkspace?.(organization)}>
                ورود به مرکز عملیات: سفارش، انبار، قیمت و حساب <ArrowUpRight size={17}/>
              </button>
            </div>
          </article>;
        })}
        <div className="producer-workflow-note">
          <BadgeCheck size={18}/>
          <span>ثبت محصول فقط در دسته‌بندی‌های تأییدشده انجام می‌شود. مدیریت سفارش‌ها، انبار، قیمت‌گذاری و امور مالی در مرکز عملیات تولیدکننده انجام می‌شود و از گردش‌کار حمل‌ونقل مستقل است.</span>
        </div>
      </section>}

      {selectedRole === 'inspector' && renderAssignments('inspector', 'مأموریت‌های نظارت و بازرسی', 'بازرسی‌های تخصیص‌یافته و وضعیت انجام گزارش‌ها')}
      {selectedRole === 'warehouse' && renderAssignments('warehouse', 'مأموریت‌های انبارداری و سردخانه', 'درخواست‌های نگهداری، آماده‌سازی و تحویل کالا')}
      {selectedRole === 'serviceProvider' && <>
        <section className="panel service-entry">
          <div className="service-entry-icon"><Wrench size={28}/></div>
          <div><h2>مدیریت خدمات تخصصی</h2><p>{formatCount(listings.length)} خدمت فعال · {formatCount(assignments.length)} مأموریت ثبت‌شده</p></div>
          <button className="primary" onClick={() => onOpenProfile('serviceProvider')}>مدیریت خدمات <ArrowLeft size={17}/></button>
        </section>
        {renderAssignments('serviceProvider', 'درخواست‌ها و مأموریت‌های خدمات تخصصی', 'پیشنهادهای مرتبط با مهارت و محدوده فعالیت شما')}
      </>}

      <footer>سامانه خدمات دهات · نمایش فعالیت‌ها بر اساس مجوزهای فعال حساب مرکزی</footer>
          </div>
        </div>
      </div>
    </main>
  );
}