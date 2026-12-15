import { useState } from 'react';
import {
  ArrowLeft, ArrowUpRight, BadgeCheck, Boxes, ClipboardCheck, ClipboardList,
  LayoutDashboard, Package, RefreshCw, ShieldCheck, Truck, Wrench, Warehouse,
} from 'lucide-react';

const roleMeta = {
  producer: { title: 'تولید و عرضه محصولات', subtitle: 'محصولات، قیمت‌ها و موجودی سازمان را مدیریت کنید.', icon: Package },
  driver: { title: 'حمل‌ونقل و رانندگی', subtitle: 'پرونده خودرو، ظرفیت حمل و مأموریت‌های ارسال را پیگیری کنید.', icon: Truck },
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
  onRespond, onSubmitQuote, onUpdateJob, busy,
}) {
  const [quoteDrafts, setQuoteDrafts] = useState({});
  const availableRoles = Object.keys(roleMeta).filter(key => roles?.[key]);
  const selectedRole = availableRoles.includes(activeRole) ? activeRole : 'overview';
  const openAssignments = assignments.filter(item => ['offered', 'accepted', 'quoted', 'in_progress'].includes(item.status));
  const activeAssignments = assignments.filter(item => ['accepted', 'quoted', 'in_progress'].includes(item.status));
  const approvedProducerOrganizations = producerOrganizations.filter(({ authorization }) =>
    authorization?.approved === true && (authorization.productCategoryCodes ?? []).length > 0,
  );
  const isMultiRole = availableRoles.includes('producer') && availableRoles.includes('driver');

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

  return (
    <main className="workspace role-dashboard">
      <header className="topbar">
        <div className="brand"><span className="brand-icon"><ShieldCheck size={20}/></span><div><strong>دهات</strong><small>فضای کاری یکپارچه سرویس‌دهندگان</small></div></div>
        <div className="top-actions">
          <a className="portal-home" href="/workspace">بازگشت به پنل دهات</a>
          <button className="ghost" onClick={onRefresh} title="بروزرسانی"><RefreshCw size={17}/></button>
          <button className="ghost" onClick={onLogout} title="خروج">خروج</button>
        </div>
      </header>

      <section className="welcome role-welcome">
        <div><span className="eyebrow">DEHAAT SERVICE WORKSPACE</span><h1>فضای کاری یکپارچه سرویس‌دهندگان</h1><p>همه فعالیت‌های مجاز شما در یک حساب؛ هر حوزه با اطلاعات، عملیات و گردش‌کار مستقل.</p></div>
        <div className="welcome-mark"><LayoutDashboard size={40}/></div>
      </section>

      {isMultiRole && <div className="multi-role-banner">
        <ShieldCheck size={20}/>
        <div><strong>چند فعالیت در یک حساب فعال است</strong><p>شما هم‌زمان به محیط تولید و حمل‌ونقل دسترسی دارید. برای مدیریت محصولات و موجودی وارد بخش تولید شوید و برای پرونده خودرو و مأموریت‌ها بخش حمل‌ونقل را انتخاب کنید؛ نیازی به ساخت حساب جداگانه نیست.</p></div>
      </div>}

      <section className="workspace-overview-stats">
        <article><span className="overview-stat-icon"><BadgeCheck size={18}/></span><div><small>فعالیت‌های مجاز</small><strong>{formatCount(availableRoles.length)}</strong></div></article>
        <article><span className="overview-stat-icon"><ClipboardList size={18}/></span><div><small>پیشنهادها و مأموریت‌های باز</small><strong>{formatCount(openAssignments.length)}</strong></div></article>
        <article><span className="overview-stat-icon"><Truck size={18}/></span><div><small>مأموریت‌های در جریان</small><strong>{formatCount(activeAssignments.length)}</strong></div></article>
        <article><span className="overview-stat-icon"><Package size={18}/></span><div><small>خدمات فعال</small><strong>{formatCount(listings.length)}</strong></div></article>
      </section>

      <div className="workspace-section-heading">
        <div><h2>محیط‌های کاری شما</h2><p>هر کارت، یک حوزه مستقل از فعالیت شما را باز می‌کند.</p></div>
        {selectedRole !== 'overview' && <button className="secondary small" onClick={() => onSelectRole('overview')}><LayoutDashboard size={15}/> نمایش همه فعالیت‌ها</button>}
      </div>

      <nav className="role-switcher" aria-label="محیط‌های کاری مجاز">
        <button className={'role-switch-card role-overview-card ' + (selectedRole === 'overview' ? 'active' : '')} onClick={() => onSelectRole('overview')}>
          <LayoutDashboard size={22}/><span><strong>نمای کلی</strong><small>خلاصه همه فعالیت‌ها و وضعیت آن‌ها</small></span><ArrowLeft size={16}/>
        </button>
        {availableRoles.map(key => {
          const Meta = roleMeta[key];
          const RoleIcon = Meta.icon;
          const roleProfiles = profilesForRole(profiles, key);
          const roleAssignments = assignmentsForProfiles(assignments, roleProfiles);
          const approvedOrganizations = key === 'producer' ? approvedProducerOrganizations.length : 0;
          const profileStatus = key === 'producer'
            ? (approvedOrganizations ? 'مجوز تولید فعال' : producerOrganizations.length ? 'در انتظار تأیید مجوز' : 'نیازمند اتصال سازمان')
            : profileStatusText(roleProfiles);
          const mainCount = key === 'producer' ? producerOrganizations.length : roleProfiles.length;
          const subCount = key === 'producer'
            ? approvedOrganizations
            : roleAssignments.filter(item => ['offered', 'accepted', 'quoted', 'in_progress'].includes(item.status)).length;
          return <button key={key} className={'role-switch-card ' + (selectedRole === key ? 'active' : '')} onClick={() => onSelectRole(key)}>
            <RoleIcon size={22}/>
            <span><strong>{Meta.title}</strong><small>{profileStatus}</small></span>
            <span className="role-card-counts"><b>{formatCount(mainCount)}</b><small>{key === 'producer' ? 'سازمان' : 'پرونده'}</small><b>{formatCount(subCount)}</b><small>{key === 'producer' ? 'مجوز فعال' : 'مأموریت باز'}</small></span>
            <ArrowLeft size={16}/>
          </button>;
        })}
      </nav>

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
                <button className="primary small" onClick={() => onSelectRole(key)}>مشاهده جزئیات <ArrowLeft size={14}/></button>
                {key === 'producer'
                  ? <button className="secondary small" disabled={!approvedOrg} onClick={() => approvedOrg && onOpenProducerWorkspace(approvedOrg.organization)}>ورود به مرکز عملیات</button>
                  : <button className="secondary small" onClick={() => onOpenProfile(key)}>مدیریت پرونده</button>}
              </div>
            </article>;
          })}
        </section>

        <section className="panel workflow-panel">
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

      {selectedRole === 'driver' && renderAssignments('driver', 'سفارش‌های حمل و مأموریت‌های جاری', 'پرونده خودرو، پیشنهادهای حمل، سفارش‌های پذیرفته‌شده و عملیات تحویل')}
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
    </main>
  );
}